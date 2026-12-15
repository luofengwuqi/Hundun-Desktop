const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron')
const path = require('path')
const fs = require('fs')
const { PluginManager } = require('./plugin-manager')
const { MirrorManager } = require('./mirror-manager')
const { pickZipFile, installFromZip, uninstallPlugin } = require('./plugin-installer')
const { registerSoundSettingsIPC } = require('./sound-settings')
const gitService = require('./git-service')
const updateService = require('./update-service')
const updateInstaller = require('./update-installer')
const { pickFileFromArgv, createDialogAdapter, createOpenWithService } = require('./open-with')
const { clearPersistedZoom, resetWebContentsZoom } = require('./zoom-guard')

// ========== 应用数据目录 (决策47: 安装位置自适应 / 决策63: Windows 固定落 %APPDATA%) ==========
// 开发态/显式便携 (--portable): exe (或项目根) 旁 user-data;
// 其他打包态 (Windows 全部 / AppImage / /opt 等不可写安装位置): Electron 默认 userData
//   (Linux ~/.config/<name>, Windows %APPDATA%\<name>)
// 决策63 原因: 数据放安装目录内会被 NSIS 卸载 (RMDir /r $INSTDIR) 与覆盖安装一并清空。
const { resolveUserDataDir, isPackagedPortableMode, migrateLegacyUserData } = require('./paths')
const userDataDir = resolveUserDataDir()

// 覆盖 Electron 的默认 userData 路径
app.setPath('userData', userDataDir)

// 启动早期清空 Chromium 持久化的页面缩放 (见 zoom-guard.js):
// 用户误触 Ctrl+- 会把 FastTXT 缩到 -12.5 并写进 Preferences, 重启/更新后自动恢复。
// 必须建窗前清空, 才能零闪烁 (页面加载后 reset 会先小一下再跳回)。
clearPersistedZoom(path.join(userDataDir, 'Preferences'), { log: (msg) => console.log(msg) })

// 决策63: 旧版 Windows 数据在 <安装目录>/user-data, 首次启动补齐到新的 userData 目录
if (app.isPackaged && !isPackagedPortableMode()) {
  try {
    migrateLegacyUserData(userDataDir, { log: (msg) => console.log(msg) })
  } catch (error) {
    console.warn('[Main] 旧数据迁移出错 (已忽略):', error.message)
  }
}

const gpuCacheDir = path.join(userDataDir, 'gpu-cache')
if (!fs.existsSync(gpuCacheDir)) {
  try {
    fs.mkdirSync(gpuCacheDir, { recursive: true })
  } catch (error) {
    console.warn('[Main] Failed to create gpu-cache dir:', error.message)
  }
}
app.commandLine.appendSwitch('disk-cache-dir', gpuCacheDir)
app.commandLine.appendSwitch('gpu-cache-dir', gpuCacheDir)

if (app.isPackaged && !isPackagedPortableMode()) {
  console.log(`[Main] Non-portable install detected, userData fallback to: ${userDataDir}`)
}

// ========== 应用设置持久化 (决策66) ==========
// 主题/语言/音效/插件排序 从 localStorage 迁到 <userData>/settings.json
// (与子程序数据 hundundesktop-data/<id>.json 同级同风格)。必须在 setPath 之后创建。
const { getSettingsStore } = require('./settings-store')
const settingsStore = getSettingsStore()

/** 设置变更 → 广播给全部窗口 (主窗口 + 镜像窗口), 各窗口刷新本地快照 */
const broadcastSettings = (snapshot) => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('settings:changed', snapshot)
    }
  }
}
settingsStore.onChange = broadcastSettings

// Windows 圆角窗口
if (process.platform === 'win32') {
  // transparent: true + CSS border-radius 实现圆角窗口
}

// 单实例锁
const gotTheLock = app.requestSingleInstanceLock()

if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', (event, argv, workingDirectory) => {
    // 决策77: 这次启动带着文件 (文件管理器里「用 HundunDesktop 打开」) → 先走打开方式,
    // 不再只是聚焦已有窗口, 否则用户点了两次会看不到任何反馈
    const secondFile = pickFileFromArgv(argv, { isPackaged: app.isPackaged, cwd: workingDirectory })
    if (secondFile) {
      console.log(`[Main] second-instance with file: ${secondFile}`)
      openFileFromSystem(secondFile)
      return
    }
    // 再次启动应用时的聚焦策略 (会话内互斥, 决策45):
    //   优先主会话: 有可见子程序窗口 → 聚焦子程序 (绝不能把隐藏的母程序带出来)
    //   否则 → 恢复并聚焦主会话母窗口 (兼作"子程序已关闭但母程序仍隐藏"的兜底恢复)
    if (pluginManager) {
      const session = pluginManager.primarySession ||
        (pluginManager.sessions.size ? [...pluginManager.sessions.values()][0] : null)
      if (session) {
        const visible = pluginManager.getVisiblePluginWindows(session)
        if (visible.length) {
          visible[visible.length - 1].focus()
          return
        }
        const main = session.main
        if (main && !main.isDestroyed()) {
          if (main.isMinimized()) main.restore()
          if (!main.isVisible()) main.show()
          main.focus()
        }
        return
      }
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      if (!mainWindow.isVisible()) mainWindow.show()
      mainWindow.focus()
    }
  })
}

// ========== 系统「打开方式」(决策77, 决策80 重构为文件模式) ==========
// 用户在系统里双击 .txt / .md (默认应用是本程序) 时, 文件路径出现在启动参数里。
// 三个入口:
//   ① 冷启动 → process.argv (下面先抓一次, 等 whenReady 后处理)
//   ② 已在运行再开一次 → second-instance 的 argv
//   ③ macOS Finder → open-file 事件 (必须在 ready 之前注册)
// 冷启动带文件 = **文件模式**: 不建母窗口, 只跑子程序, 文件原位读写,
// 子程序关闭 → 进程退出 (见 quitIfFileMode)。已在运行时则交给现有会话打开。
let openWithService = null
let openWithReady = false
let pendingOpenFiles = []
let openWithChain = Promise.resolve()
// 文件模式标记: 仅冷启动带文件时为 true, 不影响普通启动 / 镜像 / 二次启动聚焦逻辑
let fileMode = false

/** 冷启动参数里的文件 (开发态 argv[1] 是应用路径, 由 pickFileFromArgv 跳过) */
const startupOpenFile = pickFileFromArgv(process.argv, { isPackaged: app.isPackaged })

if (startupOpenFile) {
  fileMode = true
  console.log(`[Main] launched with file: ${startupOpenFile} (file mode)`)
}

/**
 * 文件模式收尾: 子程序关闭后结束整个进程, 不弹母程序。
 * 普通模式下这里是空操作。
 */
function quitIfFileMode () {
  if (!fileMode) return false
  console.log('[Main] file mode finished, quitting')
  app.quit()
  return true
}

/**
 * 处理一个「用本程序打开」的文件。
 * 串行执行: 连续两次「打开方式」不会弹出两个互相抢焦点的对话框。
 * @returns {Promise<Object>} open-with 的结论文档 (失败也不 reject)
 */
function openFileFromSystem (filePath) {
  if (!filePath) return Promise.resolve({ ok: false, reason: 'bad-path' })
  if (!openWithReady || !openWithService) {
    // 还没 ready (macOS 上 open-file 可能早于 whenReady) → 先排队
    if (pendingOpenFiles.length < 8 && !pendingOpenFiles.includes(filePath)) {
      pendingOpenFiles.push(filePath)
    }
    return Promise.resolve({ ok: false, reason: 'not-ready' })
  }
  openWithChain = openWithChain
    .catch(() => {})
    .then(() => openWithService.open(filePath))
    .then((result) => {
      console.log(`[Main] open-with done: ${JSON.stringify(result)}`)
      // 文件模式下打开失败 (文件不存在 / 不支持 / 用户取消) 时没有母窗口兜底,
      // 必须结束进程, 否则会留下一个无窗口的僵尸进程
      if (!result.ok) quitIfFileMode()
      return result
    })
    .catch((error) => {
      console.error('[Main] open-with failed:', error && error.message ? error.message : error)
      quitIfFileMode()
      return { ok: false, reason: 'error' }
    })
  return openWithChain
}

app.on('open-file', (event, filePath) => {
  event.preventDefault()
  console.log(`[Main] open-file event: ${filePath}`)
  openFileFromSystem(filePath)
})

let mainWindow      // 主窗口 (原进程 A; A 关闭后镜像 B 升格接管)
let mirrorManager = null // 镜像窗口管理器 (whenReady 中创建)

// preload 脚本路径:
//   electron-vite 统一输出到 out/preload/preload.js (开发与打包一致);
//   旧布局 out/main/preload.js 作为回退候选 (存在才用)。
//   历史 Bug: 开发分支曾硬编码 out/main/preload.js —— 该文件不存在,
//   preload 静默加载失败, window.electronAPI 长期不可用。
function resolvePreloadPath () {
  const candidates = [
    path.join(__dirname, '../preload/preload.js'),
    path.join(__dirname, 'preload.js')
  ]
  for (const p of candidates) {
    if (fs.existsSync(p)) return p
  }
  return candidates[0]
}

function createWindow (label = 'main') {
  // 创建浏览器窗口（比 console 大一圈，透明背景露出桌面）
  // label 传给渲染进程 (preload 解析 --hundun-window → window.nodeInfo.windowRole):
  //   'main' = 主窗口(完整权限) | 'mirror' = 镜像窗口(仅允许运行子程序)
  const win = new BrowserWindow({
    width: 820,
    height: 580,
    minWidth: 820,
    minHeight: 580,
    maxWidth: 820,
    maxHeight: 580,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000', // 显式全透明背景: 避免部分平台 (Windows) 透明窗口残留灰底 (决策51)
    resizable: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      preload: resolvePreloadPath(),
      autoplayPolicy: 'no-user-gesture-required',
      additionalArguments: [`--hundun-window=${label}`]
    },
    icon: path.join(__dirname, '../renderer/icon.png'), // 决策47: vite publicDir 拷贝自 src/renderer/public/icon.png
    show: false // 先隐藏，等加载完成后再显示
  })

  // 开发模式加载 Vite 开发服务器，生产模式加载打包文件
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    win.loadURL('http://localhost:5173')
    // 注意：透明窗口下不要自动打开 DevTools，会导致透明失效
    // 需要调试时按 F12 或 Ctrl+Shift+I 手动打开
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  // 注册会话 (幂等; 主窗口在 PluginManager 构造时也会注册)
  if (pluginManager) {
    pluginManager.addSession(win, label)
  }

  // 窗口关闭事件 → 会话注销 / 镜像升格 (镜像管理器统一处理)
  win.on('closed', () => {
    if (mirrorManager) {
      mirrorManager.handleWindowClosed(win)
    }
    if (win === mainWindow) mainWindow = null
  })

  // 窗口准备就绪后显示
  win.once('ready-to-show', () => {
    maybeShowMainWindow('ready-to-show', win)
  })

  // 页面加载完成后再显示（防止白屏闪烁）
  // 注意: 页面重载 (dev 下 Vite HMR 全量刷新、生产下任何 reload) 都会再次触发本事件,
  // 若此时本会话子程序窗口可见, 直接 show() 会造成"母程序和子程序同时运行"
  win.webContents.on('did-finish-load', () => {
    // 第二道防线: 运行时若有其它途径改过 zoom, 归零并顺带清掉该 host 的持久化记录
    resetWebContentsZoom(win.webContents)
    if (win && !win.isVisible()) {
      maybeShowMainWindow('did-finish-load', win)
    }
  })

  return win
}

// 显示母程序窗口的唯一入口: 本会话有可见子程序窗口时跳过显示 (会话内互斥不变式)
function maybeShowMainWindow (reason, win = mainWindow) {
  if (!win || win.isDestroyed()) return
  if (pluginManager) {
    const session = pluginManager.sessions.get(win)
    if (session && pluginManager.hasVisiblePluginWindow(session)) {
      console.log(`[Main] skip main window show (${reason}): session plugin window visible`)
      return
    }
  }
  win.show()
}

// ========== 插件管理器实例 ==========
let pluginManager = null

// 向所有母窗口广播镜像开合状态 (镜像按钮高亮等)
function broadcastMirrorState () {
  if (!mirrorManager) return
  const open = mirrorManager.hasMirror()
  const wins = [mirrorManager.getPrimary(), mirrorManager.getMirror()].filter(w => w && !w.isDestroyed())
  for (const w of wins) {
    w.webContents.send('mirror:state-changed', { open })
  }
}

// 向所有会话母窗口广播任意 channel (插件生命周期 / 配置变更, 决策45/46)
function broadcastToSessionMains (channel, payload) {
  if (!pluginManager) return
  for (const session of pluginManager.sessions.values()) {
    if (session.main && !session.main.isDestroyed()) {
      session.main.webContents.send(channel, payload)
    }
  }
}

// 禁用整窗缩放快捷键: Electron 默认菜单的 Zoom In/Out/Actual Size 绑定 Ctrl+=/Ctrl+-/Ctrl+0,
// 会放大/缩小整个 webContents, 子程序比例会崩 (字号缩放已由 FastTXT 渲染层自行实现, 见
// plugins/fast-txt/js/keyboard.js 的 Ctrl+= / Ctrl+- 拦截)。这里重建应用菜单, 只去掉 zoom
// 三项, 复制粘贴/DevTools/刷新等其余默认 accelerator 全部保留。
const disableWindowZoomShortcuts = () => {
  try {
    const menu = Menu.getApplicationMenu()
    if (!menu) return
    const viewItem = menu.items.find((item) => item.role === 'viewmenu')
    if (!viewItem || !viewItem.submenu) return
    const zoomRoles = ['zoomin', 'zoomout', 'resetzoom']
    if (!viewItem.submenu.items.some((item) => zoomRoles.includes(item.role))) return
    const template = viewItem.submenu.items
      .filter((item) => !zoomRoles.includes(item.role))
      .map((item) => ({ role: item.role, type: item.type }))
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { role: 'fileMenu' },
      { role: 'editMenu' },
      { role: 'viewMenu', submenu: template },
      { role: 'windowMenu' },
      { role: 'help' }
    ]))
    console.log('[Main] 已禁用 Ctrl+=/Ctrl+-/Ctrl+0 整窗缩放')
  } catch (e) {
    console.warn('[Main] 禁用整窗缩放快捷键失败 (不影响启动):', e.message)
  }
}

// 应用准备就绪
app.whenReady().then(() => {
  // 单实例锁失败的那一个进程只负责把参数交给第一个进程 (触发 second-instance),
  // 自己不能继续建窗口 —— 否则两个进程共用同一份 userData, 会出现双窗口/插件占用冲突。
  // 决策77 起「打开方式」经常以第二次启动的形态到来, 这条防线必须有。
  if (!gotTheLock) return

  disableWindowZoomShortcuts()

  if (!fileMode) {
    mainWindow = createWindow('main')
  }

  // 初始化插件管理器（使用主窗口引用；构造时注册主会话）
  pluginManager = new PluginManager(null)
  if (!fileMode && mainWindow && !mainWindow.isDestroyed()) {
    pluginManager.setPrimarySession(pluginManager.addSession(mainWindow, 'main'))
  }

  // 镜像窗口管理器 (创建/单例/升格/会话注销)
  mirrorManager = new MirrorManager({
    pluginManager,
    createWindow: (label) => createWindow(label),
    onPromoted: (win) => {
      // 留下的镜像窗口变成主窗口: 更新指针 + 会话角色 + 通知渲染进程恢复完整权限
      mainWindow = win
      const session = pluginManager.sessions.get(win)
      if (session) pluginManager.setPrimarySession(session)
      if (!win.isDestroyed()) {
        win.webContents.send('window-role-changed', 'main')
      }
      console.log('[Main] mirror promoted, primary window updated')
    },
    onStateChanged: () => broadcastMirrorState()
  })
  mirrorManager.setPrimary(mainWindow)
  
  // 注册插件管理器 IPC 处理器
  registerPluginManagerIPC()

  // 插件生命周期事件 → 转发给所有母窗口 (设置页实时状态, 决策46; 复活 preload 的 onPluginStarted/onPluginClosed)
  pluginManager.on('plugin-started', (data) => broadcastToSessionMains('plugin-started', data && data.pluginId))
  pluginManager.on('plugin-closed', (data) => broadcastToSessionMains('plugin-closed', data && data.pluginId))
  
  // 注册 FastTXT 文件系统 IPC 处理器
  registerFastTXTIPC(pluginManager)

  // 注册 Music 插件 IPC 处理器 (文件选择 / 导入 / 目录扫描)
  registerMusicIPC(pluginManager)

  // 注册通用文件导入 IPC (FastTXT / FastCmd 外部文件拖入, 与 Music 同一套导入规范)
  registerImportIPC(pluginManager)

  // 注册音效设置 IPC (主进程镜像 + 跨窗口广播, 供插件直放音效读取)
  registerSoundSettingsIPC()

  // 系统「打开方式」服务 (决策77 / 80): 清单来自实时扫描
  openWithService = createOpenWithService({
    getManifests: () => (pluginManager ? pluginManager.scanPlugins() : Promise.resolve([])),
    platform: process.platform,
    launch: async (pluginId, absolutePath) => {
      if (!pluginManager) throw new Error('插件管理器未就绪')
      const session = (mainWindow && pluginManager.sessions.get(mainWindow)) || pluginManager.primarySession
      if (!session) throw new Error('没有可用会话')
      if (fileMode) {
        // 文件模式: 直接创建子程序窗口 (无过渡动画 —— 没有母窗口可对齐, 也不需要蒙版)
        const win = await pluginManager.startPlugin(pluginId, { openFilePath: absolutePath }, session)
        if (!win) throw new Error('启动子程序失败')
        win.show()
        win.focus()
        return
      }
      const result = await pluginManager.launchPluginWithTransition(pluginId, { openFilePath: absolutePath }, session)
      if (result && result.success === false) throw new Error(result.error || '启动子程序失败')
    },
    dialog: createDialogAdapter({
      dialog,
      getParent: () => (mainWindow && !mainWindow.isDestroyed() ? mainWindow : null),
      getLocale: () => settingsStore.get('locale', 'zh')
    })
  })
  openWithReady = true

  if (fileMode) {
    // 文件模式: 不建母窗口, 只开子程序; 子程序关闭 (plugin-closed) → 进程退出
    const session = pluginManager.addSession(null, 'file')
    if (session) pluginManager.setPrimarySession(session)
    pluginManager.on('plugin-closed', () => quitIfFileMode())
    openFileFromSystem(startupOpenFile)
    return
  }

  // 冷启动带来的文件 + ready 前排队的事件, 按到达顺序依次处理
  const queuedOpenFiles = [
    ...(startupOpenFile ? [startupOpenFile] : []),
    ...pendingOpenFiles
  ]
  pendingOpenFiles = []
  for (const filePath of queuedOpenFiles) openFileFromSystem(filePath)

  console.log('[Main] Plugin manager initialized')

  // macOS 点击 dock 图标时重新创建窗口
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      const win = createWindow('main')
      mainWindow = win
      const session = pluginManager.addSession(win, 'main')
      if (!pluginManager.primarySession) pluginManager.setPrimarySession(session)
      if (mirrorManager) mirrorManager.setPrimary(win)
    }
  })
})

// 所有窗口关闭时退出应用 (Windows/Linux)
app.on('window-all-closed', async () => {
  // 清理插件管理器
  if (pluginManager) {
    await pluginManager.cleanup()
  }
  
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// ========== IPC 通信处理 ==========

// 由 IPC 发送方反查母窗口 (镜像模式: 窗口控制必须作用于发起窗口, 而非固定 mainWindow)
function mainWinOfSender (sender) {
  try {
    const w = BrowserWindow.fromWebContents(sender)
    return w && !w.isDestroyed() ? w : null
  } catch (_) {
    return null
  }
}

// 窗口控制
ipcMain.on('window-minimize', (event) => {
  const w = mainWinOfSender(event.sender)
  if (w) w.minimize()
})

ipcMain.on('window-maximize', (event) => {
  const w = mainWinOfSender(event.sender)
  if (w) {
    if (w.isMaximized()) {
      w.unmaximize()
    } else {
      w.maximize()
    }
  }
})

ipcMain.on('window-close', (event) => {
  const w = mainWinOfSender(event.sender)
  if (w) w.close()
})

// 退出流程专用: CRT 关机动画播完后先隐藏窗口 (进程仍在, 退出音效继续播),
// 等音效播完再由 window-close 真正销毁。普通界面没有这个入口。
ipcMain.on('window-hide', (event) => {
  const w = mainWinOfSender(event.sender)
  if (w) w.hide()
})

ipcMain.on('window-pin', (event, pinned) => {
  const w = mainWinOfSender(event.sender)
  if (w) {
    w.setAlwaysOnTop(pinned, 'screen-saver')
    const session = pluginManager ? pluginManager.sessions.get(w) : null
    if (session) session.pinnedMain = pinned
    event.sender.send('window-pin-response', pinned)
  }
})

ipcMain.handle('plugin:setAlwaysOnTop', async (event, pluginId, flag) => {
  return pluginManager.setAlwaysOnTop(pluginId, flag)
})

// 自定义协议注册 (用于加载本地资源) 已移除 (V9):
// 旧 local-file 协议为废弃 API 且全工程无使用，纯死代码

// 窗口尺寸调整（子程序切换用）- 带过渡动画
// 防重入 token 按窗口隔离 (V7): 旧实现是全局单 token，
// A 窗口动画进行中 B 窗口 resize 会静默取消 A 的动画且尺寸锁不再落地 (窗口停在中间态)
const resizeAnimTokens = new Map() // BrowserWindow -> 最新 token
ipcMain.on('window-resize', (event, { width, height }) => {
  const w = mainWinOfSender(event.sender)
  if (!w) return
  const session = pluginManager ? pluginManager.sessions.get(w) : null
  const token = (resizeAnimTokens.get(w) || 0) + 1
  resizeAnimTokens.set(w, token) // 旧动画的 token 不再匹配，会被取消

  const targetW = width + 20
  const targetH = height + 20

  // 先解除尺寸限制
  w.setResizable(true)
  w.setMinimumSize(100, 100)
  w.setMaximumSize(9999, 9999)

  // 获取当前窗口大小和位置
  const [currentW, currentH] = w.getSize()
  const [currentX, currentY] = w.getPosition()
  // 计算窗口中心点（缩放过程中保持不变）
  const centerX = currentX + currentW / 2
  const centerY = currentY + currentH / 2

  // 动画参数：时间戳驱动，总时长恒定、节奏均匀
  const duration = 400 // 总时长约 400ms
  const frameInterval = 16 // 60fps
  const startTime = Date.now()

  // easeInOut 缓动函数
  const easeInOut = (t) => t < 0.5
    ? 2 * t * t
    : 1 - Math.pow(-2 * t + 2, 2) / 2

  const animate = () => {
    // 本窗口新动画已启动，或窗口已销毁 → 取消本次动画
    if (w.isDestroyed()) {
      resizeAnimTokens.delete(w)
      return
    }
    if (resizeAnimTokens.get(w) !== token) return

    const elapsed = Date.now() - startTime
    const progress = Math.min(elapsed / duration, 1)
    const eased = easeInOut(progress)

    const newW = Math.round(currentW + (targetW - currentW) * eased)
    const newH = Math.round(currentH + (targetH - currentH) * eased)
    // 以窗口中心为基准计算新位置，使中心点保持不变
    const newX = Math.round(centerX - newW / 2)
    const newY = Math.round(centerY - newH / 2)

    w.setBounds({ x: newX, y: newY, width: newW, height: newH })

    if (progress < 1) {
      setTimeout(animate, frameInterval)
    } else {
      // 动画结束，锁定尺寸（中心点已保持不变，无需再居中）
      resizeAnimTokens.delete(w)
      w.setMinimumSize(targetW, targetH)
      w.setMaximumSize(targetW, targetH)
      // 重新应用置顶状态（setBounds 会重置 always-on-top）
      if (session && session.pinnedMain) {
        w.setAlwaysOnTop(true, 'screen-saver')
      }
    }
  }

  animate()
})

// ========== 插件管理器 IPC 处理器 ==========
function registerPluginManagerIPC() {
  // 插件生命周期
  ipcMain.handle('plugin-manager:load', async (event, pluginId) => {
    try {
      const plugin = await pluginManager.loadPlugin(pluginId)
      return { success: true, plugin: { id: plugin.id, manifest: plugin.manifest } }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:start', async (event, pluginId, options) => {
    try {
      const session = pluginManager.sessionForSender(event.sender)
      await pluginManager.startPlugin(pluginId, options, session)
      return { success: true }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:launch', async (event, pluginId, options) => {
    try {
      // 会话归属: 发起 launch 的母窗口属于哪个会话, 插件就归属哪个会话 (镜像互斥, 决策45)
      const session = pluginManager.sessionForSender(event.sender)
      const result = await pluginManager.launchPluginWithTransition(pluginId, options, session)
      return result || { success: true }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:stop', async (event, pluginId) => {
    try {
      await pluginManager.closePlugin(pluginId)
      return { success: true }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:suspend', async (event, pluginId) => {
    try {
      pluginManager.suspendPlugin(pluginId)
      return { success: true }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:resume', async (event, pluginId) => {
    try {
      pluginManager.resumePlugin(pluginId)
      return { success: true }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:unload', async (event, pluginId) => {
    try {
      await pluginManager.unloadPlugin(pluginId)
      return { success: true }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:scan', async () => {
    try {
      const plugins = await pluginManager.scanPlugins()
      return { success: true, plugins }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:scanAll', async () => {
    try {
      const plugins = await pluginManager.getAllScannedPlugins()
      return { success: true, plugins }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:getInstalled', async () => {
    try {
      const plugins = pluginManager.getInstalledPlugins()
      return { success: true, plugins }
    } catch (error) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('plugin-manager:isRunning', async (event, pluginId) => {
    return pluginManager.isPluginRunning(pluginId)
  })

  ipcMain.handle('plugin-manager:getRunning', async () => {
    return pluginManager.getRunningPlugins()
  })

  // 相对发送方会话"在别处运行"的插件 (徽章 + 冲突拦截用, 决策45)
  ipcMain.handle('plugin-manager:getForeign', async (event) => {
    return pluginManager.getForeignPlugins(pluginManager.sessionForSender(event.sender))
  })

  // 全局被占用的插件 (存在插件窗口 = 运行中, 设置页状态用, 决策46)
  ipcMain.handle('plugin-manager:getOccupied', async () => {
    return pluginManager.getOccupiedPlugins()
  })

  ipcMain.handle('plugin-manager:getActive', async (event) => {
    return pluginManager.getActivePluginId(pluginManager.sessionForSender(event.sender))
  })

  ipcMain.handle('plugin-manager:returnToParent', async (event) => {
    const session = pluginManager.sessionForSender(event.sender)
    const pluginId = session ? session.activePluginId : null
    if (pluginId) {
      try {
        await pluginManager.returnToParent(pluginId)
        return { success: true }
      } catch (error) {
        return { success: false, error: error.message }
      }
    }
    return { success: false, error: 'No active plugin' }
  })

  // 插件窗口控制 IPC (plugin:close / plugin:minimize / plugin:maximize) 由 PluginManager 注册

  // ========== 镜像模式 (决策45) ==========
  // 打开镜像窗口; 已存在则聚焦 (全局至多一个镜像)
  ipcMain.handle('mirror:open', async () => {
    try {
      return mirrorManager.open()
    } catch (error) {
      console.error('[Main] mirror:open failed:', error)
      return { success: false, error: error.message }
    }
  })

  // 查询镜像开合状态 (渲染进程挂载时初始化)
  ipcMain.handle('mirror:state', async () => {
    return { open: mirrorManager ? mirrorManager.hasMirror() : false }
  })
}

// ========== FastTXT 文件系统 IPC ==========
let fasttxtPluginManager = null

function registerFastTXTIPC(pm) {
  fasttxtPluginManager = pm

  // 安全 (V3): 插件身份一律由主进程从 event.sender 反查，绝不信任渲染进程传参
  // —— 否则任意插件窗口可传别的 pluginId 读写其他插件数据
  const senderPluginId = (event) => {
    try {
      return pm && pm._getWindowPluginId(event.sender)
    } catch (_) {
      return null
    }
  }

  // 安全 (V3): 相对路径解析后必须仍落在 base 内（防绝对路径 / `..` 穿越逃出插件数据目录）
  const safeJoin = (base, rel) => {
    const target = path.resolve(base, String(rel == null ? '' : rel))
    if (target !== base && !target.startsWith(base + path.sep)) {
      throw new Error('非法路径 (越界): ' + rel)
    }
    return target
  }

  // 获取插件数据目录
  ipcMain.handle('fasttxt:getBasePath', (event, pluginId) => {
    const pid = senderPluginId(event)
    if (!pid) return null
    return getFastTXTBasePath(pid)
  })

  // 列出目录
  ipcMain.handle('fasttxt:readDir', (event, pluginId, dirPath) => {
    const pid = senderPluginId(event)
    if (!pid) return []
    const target = safeJoin(getFastTXTBasePath(pid), dirPath || '')
    try {
      if (!fs.existsSync(target)) return []
      const entries = fs.readdirSync(target, { withFileTypes: true })
      return entries
        .filter(e => !e.name.startsWith('.'))
        .map(e => {
          const fullPath = path.join(target, e.name)
          let stat = null
          try { stat = fs.statSync(fullPath) } catch (_) {}
          return {
            name: e.name,
            isDirectory: e.isDirectory(),
            mtime: stat ? stat.mtime.getTime() : Date.now(),
            size: stat ? stat.size : 0
          }
        })
        .sort((a, b) => {
          // 目录优先，然后按名称
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
          return a.name.localeCompare(b.name)
        })
    } catch (err) {
      console.error('[FastTXT] readDir error:', err)
      return []
    }
  })

  // 读取文件
  ipcMain.handle('fasttxt:readFile', (event, pluginId, filePath) => {
    const pid = senderPluginId(event)
    if (!pid) return null
    const target = safeJoin(getFastTXTBasePath(pid), filePath)
    try {
      if (!fs.existsSync(target)) return null
      return fs.readFileSync(target, 'utf-8')
    } catch (err) {
      console.error('[FastTXT] readFile error:', err)
      return null
    }
  })

  // 写入文件
  ipcMain.handle('fasttxt:writeFile', (event, pluginId, filePath, content) => {
    const pid = senderPluginId(event)
    if (!pid) return false
    const target = safeJoin(getFastTXTBasePath(pid), filePath)
    try {
      const dir = path.dirname(target)
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
      }
      // 原子写入
      const tmp = target + '.tmp'
      fs.writeFileSync(tmp, content, 'utf-8')
      fs.renameSync(tmp, target)
      return true
    } catch (err) {
      console.error('[FastTXT] writeFile error:', err)
      return false
    }
  })

  // 删除文件
  ipcMain.handle('fasttxt:deleteFile', (event, pluginId, filePath) => {
    const pid = senderPluginId(event)
    if (!pid) return false
    const target = safeJoin(getFastTXTBasePath(pid), filePath)
    try {
      if (!fs.existsSync(target)) return true
      const stat = fs.statSync(target)
      if (stat.isDirectory()) {
        fs.rmSync(target, { recursive: true, force: true })
      } else {
        fs.unlinkSync(target)
      }
      return true
    } catch (err) {
      console.error('[FastTXT] deleteFile error:', err)
      return false
    }
  })

  // 创建目录
  ipcMain.handle('fasttxt:mkdir', (event, pluginId, dirPath) => {
    const pid = senderPluginId(event)
    if (!pid) return false
    const target = safeJoin(getFastTXTBasePath(pid), dirPath)
    try {
      fs.mkdirSync(target, { recursive: true })
      return true
    } catch (err) {
      console.error('[FastTXT] mkdir error:', err)
      return false
    }
  })

  // 重命名
  ipcMain.handle('fasttxt:rename', (event, pluginId, oldPath, newPath) => {
    const pid = senderPluginId(event)
    if (!pid) return false
    const basePath = getFastTXTBasePath(pid)
    const oldTarget = safeJoin(basePath, oldPath)
    const newTarget = safeJoin(basePath, newPath)
    try {
      const dir = path.dirname(newTarget)
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
      }
      fs.renameSync(oldTarget, newTarget)
      return true
    } catch (err) {
      console.error('[FastTXT] rename error:', err)
      return false
    }
  })

  // 检查是否存在
  ipcMain.handle('fasttxt:exists', (event, pluginId, filePath) => {
    const pid = senderPluginId(event)
    if (!pid) return false
    try {
      return fs.existsSync(safeJoin(getFastTXTBasePath(pid), filePath))
    } catch (err) {
      return false
    }
  })

  // 获取文件信息
  ipcMain.handle('fasttxt:stat', (event, pluginId, filePath) => {
    const pid = senderPluginId(event)
    if (!pid) return null
    try {
      const target = safeJoin(getFastTXTBasePath(pid), filePath)
      if (!fs.existsSync(target)) return null
      const stat = fs.statSync(target)
      return {
        size: stat.size,
        mtime: stat.mtime.getTime(),
        isDirectory: stat.isDirectory()
      }
    } catch (err) {
      return null
    }
  })

  // 用系统文件管理器打开目录
  ipcMain.handle('fasttxt:openInExplorer', (event, pluginId) => {
    const pid = senderPluginId(event)
    if (!pid) return false
    shell.openPath(getFastTXTBasePath(pid))
    return true
  })

  // 同步写入文件（beforeunload 时使用，确保窗口关闭前数据落盘）
  ipcMain.on('fasttxt:writeFileSync', (event, pluginId, filePath, content) => {
    const pid = senderPluginId(event)
    if (!pid) return
    const target = safeJoin(getFastTXTBasePath(pid), filePath)
    try {
      const dir = path.dirname(target)
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
      }
      fs.writeFileSync(target, content, 'utf-8')
    } catch (err) {
      console.error('[FastTXT] writeFileSync error:', err)
    }
  })
}

// 辅助：获取 FastTXT 数据目录（存储在 userData 下，不写 asar）
function getFastTXTBasePath(pluginId) {
  const dataPath = path.join(app.getPath('userData'), 'plugins', pluginId || 'fast-txt', 'file')
  if (!fs.existsSync(dataPath)) {
    fs.mkdirSync(dataPath, { recursive: true })
  }
  return dataPath
}


// ========== Music 插件 IPC (2026-11-09) ==========
// 能力: 系统文件选择对话框 / 音频导入 (移动语义: 复制到插件数据目录后删除源文件) / 递归目录扫描
// 安全: 与 fasttxt:* 一致 —— 插件身份由主进程从 event.sender 反查, 数据只落插件自己的 user-data 目录
const MUSIC_AUDIO_EXTS = ['.mp3', '.mp4', '.m4a', '.m4v', '.aac', '.flac', '.wav', '.ogg', '.oga', '.opus', '.webm']

function isMusicAudioFileName (name) {
  const n = String(name || '').toLowerCase()
  return MUSIC_AUDIO_EXTS.some(ext => n.endsWith(ext))
}

function registerMusicIPC (pm) {
  const senderPluginId = (event) => {
    try {
      return pm && pm._getWindowPluginId(event.sender)
    } catch (_) {
      return null
    }
  }

  // 选择音频文件 (多选)
  ipcMain.handle('music:pickAudio', async (event) => {
    try {
      const parent = BrowserWindow.fromWebContents(event.sender)
      const options = {
        title: '选择音频文件',
        buttonLabel: '导入',
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: '音频', extensions: MUSIC_AUDIO_EXTS.map(e => e.replace('.', '')) }]
      }
      const result = parent && !parent.isDestroyed()
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options)
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) return null
      return result.filePaths
    } catch (err) {
      console.error('[Music] pickAudio failed:', err)
      return null
    }
  })

  // 选择文件夹 (导入整个文件夹中的音频)
  ipcMain.handle('music:pickFolder', async (event) => {
    try {
      const parent = BrowserWindow.fromWebContents(event.sender)
      const options = {
        title: '选择音乐文件夹',
        buttonLabel: '导入',
        properties: ['openDirectory']
      }
      const result = parent && !parent.isDestroyed()
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options)
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) return null
      return result.filePaths[0]
    } catch (err) {
      console.error('[Music] pickFolder failed:', err)
      return null
    }
  })

  // 递归扫描文件夹中的音频文件 (深度限制 4 层, 忽略隐藏目录)
  ipcMain.handle('music:scanFolder', (event, folderPath) => {
    const out = []
    const walk = (dir, depth) => {
      if (depth > 4 || out.length > 2000) return
      let entries
      try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch (_) { return }
      for (const e of entries) {
        if (e.name.startsWith('.')) continue
        const full = path.join(dir, e.name)
        if (e.isDirectory()) walk(full, depth + 1)
        else if (e.isFile() && isMusicAudioFileName(e.name)) out.push(full)
      }
    }
    try {
      if (typeof folderPath === 'string' && folderPath.length > 0 &&
        fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory()) {
        walk(folderPath, 0)
      }
    } catch (_) { /* 返回空 */ }
    return out
  })

  // 导入单个音频文件: 校验扩展名 → 复制到插件数据目录 (重名自动加序号) → 删除源文件 (移动语义, 跨盘安全)
  ipcMain.handle('music:importFile', (event, srcPath) => {
    const pid = senderPluginId(event)
    if (!pid) return { ok: false, error: 'no-permission' }
    if (typeof srcPath !== 'string' || srcPath.length === 0) return { ok: false, error: 'bad-path' }
    try {
      const stat = fs.statSync(srcPath)
      if (!stat.isFile()) return { ok: false, error: 'not-file' }
      // basename 已不含路径分隔, 再防御 Windows 保留字符与控制字符
      let base = path.basename(srcPath).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim()
      if (!base) base = 'imported'
      if (!isMusicAudioFileName(base)) return { ok: false, error: 'not-audio' }
      const destDir = getFastTXTBasePath(pid)
      let dest = path.join(destDir, base)
      let counter = 2
      while (fs.existsSync(dest)) {
        const ext = path.extname(base)
        const stem = base.slice(0, base.length - ext.length)
        dest = path.join(destDir, `${stem} (${counter})${ext}`)
        counter++
      }
      fs.copyFileSync(srcPath, dest)
      fs.unlinkSync(srcPath)
      return { ok: true, name: path.basename(dest) }
    } catch (err) {
      console.error('[Music] importFile failed:', err)
      return { ok: false, error: err.message }
    }
  })
}

// ========== 通用文件导入 IPC (决策58) ==========
// 规范来源: music:scanFolder / music:importFile。FastTXT / FastCmd 的外部文件拖入
// 全部收敛到主进程, 与 Music 保持同一套语义:
//   1) 扩展名白名单由主进程按 pluginId + 平台决定 (渲染层只做展示预过滤)
//   2) 插件身份从 event.sender 反查, 数据只落该插件自己的 user-data 目录
//   3) 移动语义: 复制原始字节 → 成功后删源文件 (跨盘安全, 保留 BOM / 原编码)
//   4) 重名自动加 " (2)", 绝不覆盖已有文件
// 旧实现用 FileReader 读文本再写盘 + 渲染层直接 unlinkSync: 丢 BOM/编码、覆盖重名、
// 写失败仍删源文件、无批量反馈 —— 全部由这里替代。
//
// 决策77 提醒: 这里的白名单和 manifest.fileTypes 是两个入口的两份声明
// (拖入导入 vs 系统「打开方式」), 新增扩展名时两处都要加。
const IMPORT_EXTS = {
  'fast-txt': ['.txt', '.md'],
  // FastCmdPlatform 允许用 FASTCMD_PLATFORM 覆盖平台做回归测试, 主进程读同一个 env 保持一致
  'fast-cmd': (() => {
    const platform = process.env.FASTCMD_PLATFORM || process.platform
    if (platform === 'linux') return ['.sh']
    if (platform === 'win32') return ['.bat', '.cmd', '.ps1']
    return []
  })()
}
const IMPORT_ALLOWED_PLUGINS = new Set(['fast-txt', 'fast-cmd'])

function importExtsFor (pluginId) {
  return IMPORT_ALLOWED_PLUGINS.has(pluginId) ? (IMPORT_EXTS[pluginId] || []) : []
}

function isImportableFileName (pluginId, name) {
  const n = String(name || '').toLowerCase()
  return importExtsFor(pluginId).some(ext => n.endsWith(ext))
}

function registerImportIPC (pm) {
  const senderId = (event) => {
    try {
      return pm && pm._getWindowPluginId(event.sender)
    } catch (_) {
      return null
    }
  }

  // 与 registerFastTXTIPC 的 safeJoin 同规则: 相对路径解析后必须仍落在 base 内
  const resolveInside = (base, rel) => {
    const target = path.resolve(base, String(rel == null ? '' : rel))
    if (target !== base && !target.startsWith(base + path.sep)) {
      throw new Error('非法路径 (越界): ' + rel)
    }
    return target
  }

  // 递归扫描文件夹 (深度 4 / 上限 2000 / 忽略隐藏), 过滤逻辑与导入单文件同源
  ipcMain.handle('files:scanFolder', (event, folderPath) => {
    const pid = senderId(event)
    if (!IMPORT_ALLOWED_PLUGINS.has(pid)) return []
    const out = []
    const walk = (dir, depth) => {
      if (depth > 4 || out.length > 2000) return
      let entries
      try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch (_) { return }
      for (const e of entries) {
        if (e.name.startsWith('.')) continue
        const full = path.join(dir, e.name)
        if (e.isDirectory()) walk(full, depth + 1)
        else if (e.isFile() && isImportableFileName(pid, e.name)) out.push(full)
      }
    }
    try {
      if (typeof folderPath === 'string' && folderPath &&
        fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory()) {
        walk(folderPath, 0)
      }
    } catch (_) { /* 返回空 */ }
    return out
  })

  // 导入单个文件: 白名单 → 复制到插件数据目录(重名加序号) → 删除源文件
  ipcMain.handle('files:importFile', (event, srcPath, targetDir) => {
    const pid = senderId(event)
    if (!IMPORT_ALLOWED_PLUGINS.has(pid)) return { ok: false, error: 'no-permission' }
    if (typeof srcPath !== 'string' || srcPath.length === 0) return { ok: false, error: 'bad-path' }
    try {
      const src = path.resolve(srcPath)
      const stat = fs.statSync(src)
      if (!stat.isFile()) return { ok: false, error: 'not-file' }
      // basename 已不含路径分隔, 再防御 Windows 保留字符与控制字符
      const base = path.basename(src).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim()
      if (!base || !isImportableFileName(pid, base)) return { ok: false, error: 'not-allowed' }

      const dataDir = getFastTXTBasePath(pid)
      // targetDir 是相对插件数据目录的子路径 (FastTXT 文件夹视图), 必须仍落在目录内
      let destDir
      try { destDir = resolveInside(dataDir, targetDir || '') } catch (_) { return { ok: false, error: 'bad-target' } }
      // 源文件已在库内: 复制后再删源会破坏原文件, 直接拒绝
      if (src === destDir || src.startsWith(destDir + path.sep)) {
        return { ok: false, error: 'already-in-library' }
      }
      if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true })

      let dest = path.join(destDir, base)
      let counter = 2
      while (fs.existsSync(dest)) {
        const ext = path.extname(base)
        const stem = base.slice(0, base.length - ext.length)
        dest = path.join(destDir, `${stem} (${counter})${ext}`)
        counter++
      }
      fs.copyFileSync(src, dest)
      fs.unlinkSync(src)
      return {
        ok: true,
        name: path.basename(dest),
        relPath: path.relative(dataDir, dest).split(path.sep).join('/')
      }
    } catch (err) {
      console.error('[Import] importFile failed:', err)
      return { ok: false, error: err.message }
    }
  })
}

// ========== 插件本地安装 IPC ==========
// ADD 按钮 → 本地安装(.zip): 打开文件资源管理器选择插件包
ipcMain.handle('plugin-install:pick', async (event) => {
  try {
    const parent = mainWinOfSender(event.sender) || mainWindow
    return await pickZipFile(parent)
  } catch (error) {
    console.error('[PluginInstaller] pick failed:', error)
    return null
  }
})

// 校验并安装选中的插件包，成功后渲染进程重新扫描同步
ipcMain.handle('plugin-install:install', async (event, zipPath) => {
  try {
    return await installFromZip(zipPath)
  } catch (error) {
    console.error('[PluginInstaller] install failed:', error)
    return { success: false, error: error.message || String(error) }
  }
})

// 卸载插件 (设置页删除, 决策46): 安装的删目录+记录, 内置只隐藏; 可选删 userdata
ipcMain.handle('plugin-install:uninstall', async (event, pluginId, options) => {
  try {
    return uninstallPlugin(pluginId, options || {})
  } catch (error) {
    console.error('[PluginInstaller] uninstall failed:', error)
    return { success: false, error: error.message || String(error) }
  }
})

// 插件配置变更 (排序/移除/恢复/安装) → 广播给**其他**母窗口各自刷新
// (localStorage 同源共享, 但各窗口内存中的 store 需要 reload, 决策46)
ipcMain.handle('plugins:notify-changed', async (event) => {
  const senderWin = (() => {
    try { const w = BrowserWindow.fromWebContents(event.sender); return w && !w.isDestroyed() ? w : null } catch (_) { return null }
  })()
  if (!pluginManager) return { success: false }
  for (const session of pluginManager.sessions.values()) {
    const main = session.main
    if (!main || main.isDestroyed() || main === senderWin) continue
    main.webContents.send('plugins:config-changed')
  }
  return { success: true }
})

// 打开外部链接 (逛逛社区 → 系统默认浏览器)
ipcMain.handle('app:openExternal', async (event, url) => {
  try {
    const target = String(url || '')
    if (!/^https?:\/\//i.test(target)) return false
    await shell.openExternal(target)
    return true
  } catch (error) {
    console.error('[Main] openExternal failed:', error)
    return false
  }
})

// ========== 主题系统 IPC ==========
// 追踪主题请求来源
let themeRequestSender = null

// 子程序请求当前主题 → 转发给**归属会话**的母程序 (镜像模式: A/B 各自应答自己的插件)
ipcMain.on('theme:get-request', (event) => {
  // 记录是哪个窗口请求的
  themeRequestSender = event.sender
  if (!pluginManager) return
  const session = pluginManager.sessionForSender(event.sender)
  if (session && session.main && !session.main.isDestroyed()) {
    session.main.webContents.send('theme:get-request')
  }
})

// 母程序回复主题状态 → 任一母窗口的回复都受理, 转发给请求的子程序
ipcMain.on('theme:get-response', (event, theme) => {
  const fromMain = pluginManager
    ? [...pluginManager.sessions.keys()].some(win => !win.isDestroyed() && win.webContents === event.sender)
    : event.sender === mainWindow?.webContents
  if (fromMain && themeRequestSender) {
    themeRequestSender.send('theme:get-response', theme)
    themeRequestSender = null
  }
})

// 获取应用版本
ipcMain.handle('get-app-version', () => {
  return app.getVersion()
})

// 检查更新 (决策62): 渲染层经由 preload 的 checkForUpdate() 调用,
// 主进程侧用真实 process.platform 选安装包资产。
// 决策74: 顺带回报 targetKind (deb/appimage/exe/dmg), 界面据此决定「立即更新」是否可点
ipcMain.handle('update:check', async () => {
  const res = await updateService.checkForUpdate(app.getVersion(), process.platform)
  return { ...res, targetKind: updateInstaller.getTargetKind() }
})

// 下载并安装更新 (决策74): 不再开浏览器 ——
// update:download 把安装包下到 <userData>/updates 并逐块回报进度,
// update:install 按平台装好 (deb 走 sudo/pkexec, AppImage 原地替换, NSIS /S 静默),
// update:relaunch 由界面在「安装完成」提示后调用。
ipcMain.handle('update:download', async (event, version) => {
  const kind = updateInstaller.getTargetKind()
  const sender = event.sender
  return updateInstaller.downloadUpdate(version, kind, (progress) => {
    if (sender && !sender.isDestroyed()) sender.send('update:progress', progress)
  })
})

ipcMain.handle('update:install', async (event, filePath) => {
  return updateInstaller.installUpdate(filePath, updateInstaller.getTargetKind())
})

ipcMain.handle('update:relaunch', async () => {
  return updateInstaller.relaunch(updateInstaller.getTargetKind())
})

// 获取应用信息
ipcMain.handle('get-app-info', () => {
  return {
    version: app.getVersion(),
    name: app.getName(),
    isPackaged: app.isPackaged,
    platform: process.platform,
    arch: process.arch
  }
})

// ========== 应用设置持久化 (决策66) ==========
// 读: 走 sendSync —— 渲染层 store 在模块初始化时同步取值 (主题/语言首帧不闪),
//     一次性拿整份快照, 之后 get() 全在内存。
// 写: 走 invoke (异步, 主进程校验 + 原子写 + 广播)。
ipcMain.on('settings:get-sync', (event) => {
  event.returnValue = settingsStore.snapshot()
})

ipcMain.handle('settings:get', (event, dotted, fallback = null) => {
  return settingsStore.get(dotted, fallback)
})

ipcMain.handle('settings:set', (event, dotted, value) => {
  const result = settingsStore.set(dotted, value)
  if (!result.ok) {
    console.warn(`[Main] settings:set 拒绝 ${dotted}: ${result.reason}`)
  }
  return result
})

ipcMain.handle('settings:set-many', (event, patch) => {
  const result = settingsStore.setMany(patch)
  if (!result.ok) {
    console.warn(`[Main] settings:set-many 拒绝: ${result.reason}`)
  } else if (result.rejected && result.rejected.length) {
    console.warn(`[Main] settings:set-many 跳过非法键: ${result.rejected.join(', ')}`)
  }
  return result
})

// 设置文件位置 (设置页展示 + 用户备份用)
ipcMain.handle('settings:file-path', () => settingsStore.filePath)

// 删除某个设置项 (让"没设置过"与"设成空"可区分)
ipcMain.handle('settings:remove', (event, dotted) => settingsStore.remove(dotted))

// ========== 用户数据仓库同步 (决策67) ==========
// 只服务母程序窗口 (插件窗口无权触碰用户数据仓库)。
// 渲染进程只能调语义化动作, 传不进 git 参数; 令牌永不回传 (只回 hasToken 布尔)。
const { getSyncService } = require('./sync-service')
const syncService = getSyncService()

const isMainWindowSender = (event) => {
  if (!pluginManager) return event.sender === mainWindow?.webContents
  for (const win of pluginManager.sessions.keys()) {
    if (win && !win.isDestroyed() && win.webContents === event.sender) return true
  }
  return false
}

const syncForbidden = () => ({ ok: false, code: 'FORBIDDEN', message: '当前窗口无权访问仓库同步' })

const syncErrorPayload = (err) => {
  const isGitError = err && err.name === 'GitError'
  // 令牌可能出现在 git 的鉴权 URL 报错里 → 统一抹掉
  const mask = { token: (() => { try { return syncService.readToken() } catch (_) { return '' } })() }
  return {
    ok: false,
    code: isGitError ? err.code : 'SYNC_FAILED',
    message: gitService.sanitize(err && err.message ? err.message : String(err), mask),
    detail: gitService.sanitize(err && err.detail ? String(err.detail) : '', mask).slice(0, 3000)
  }
}

// 状态: 配置(不含令牌) + git 可用性 + 可同步插件清单 + 待同步数
ipcMain.handle('sync:status', async (event) => {
  if (!isMainWindowSender(event)) return syncForbidden()
  try {
    return await syncService.status()
  } catch (err) {
    console.error('[Sync] status failed:', err && err.message)
    return syncErrorPayload(err)
  }
})

ipcMain.handle('sync:detect', async (event, refresh) => {
  if (!isMainWindowSender(event)) return syncForbidden()
  try {
    return await syncService.detectGit(!!refresh)
  } catch (err) {
    return syncErrorPayload(err)
  }
})

// 同步前预检: 这次会上传哪些文件、跳过哪些大文件 (不落盘 commit)
ipcMain.handle('sync:preview', async (event) => {
  if (!isMainWindowSender(event)) return syncForbidden()
  try {
    return await syncService.preview()
  } catch (err) {
    return syncErrorPayload(err)
  }
})

ipcMain.handle('sync:update-config', async (event, patch) => {
  if (!isMainWindowSender(event)) return syncForbidden()
  try {
    return await syncService.updateConfig(patch && typeof patch === 'object' ? patch : {})
  } catch (err) {
    return syncErrorPayload(err)
  }
})

// 关联已有仓库
ipcMain.handle('sync:link', async (event, payload) => {
  if (!isMainWindowSender(event)) return syncForbidden()
  const p = payload && typeof payload === 'object' ? payload : {}
  try {
    return await syncService.linkRemote({
      remoteUrl: p.remoteUrl,
      username: p.username,
      token: p.token,
      branch: p.branch,
      provider: p.provider
    })
  } catch (err) {
    console.error('[Sync] link failed:', err && err.message)
    return syncErrorPayload(err)
  }
})

// 用令牌在 Gitee 代建仓库 (默认私有), 成功后自动关联
ipcMain.handle('sync:gitee-create', async (event, payload) => {
  if (!isMainWindowSender(event)) return syncForbidden()
  const p = payload && typeof payload === 'object' ? payload : {}
  try {
    return await syncService.createGiteeRepo({ token: p.token, name: p.name, private: p.private !== false })
  } catch (err) {
    console.error('[Sync] gitee create failed:', err && err.message)
    return syncErrorPayload(err)
  }
})

// ========== 四个显式动作 ==========
// 拉取 / 推送 是非破坏的; 两个「覆盖」破坏性, 必须带 confirm:true 才会执行
// (渲染层要点两次, IPC 层再校验一次, 防误调)。

const runAction = async (event, fn) => {
  if (!isMainWindowSender(event)) return syncForbidden()
  try {
    return await fn()
  } catch (err) {
    console.error('[Sync] action failed:', err && err.message)
    return syncErrorPayload(err)
  }
}

const needsConfirm = () => ({
  ok: false,
  code: 'NEED_CONFIRM',
  message: '这是破坏性操作，需要二次确认'
})

// 断开云端仓库绑定 (保留令牌与本地数据, 只退回"未关联"状态)
ipcMain.handle('sync:unlink', (event, payload) => {
  const p = payload && typeof payload === 'object' ? payload : {}
  if (p.confirm !== true) return needsConfirm()
  return runAction(event, () => syncService.unlinkRemote())
})

// 从云端拉取到本地: fetch + merge (不推送)
ipcMain.handle('sync:pull', (event) => runAction(event, () => syncService.pull()))

// 从本地推送到云端: commit + push (不拉取不合并)
ipcMain.handle('sync:push', (event) => runAction(event, () => syncService.push()))

// 从云端覆盖到本地 (破坏性): 先打备份 tag 再 reset --hard
ipcMain.handle('sync:overwrite-local', (event, payload) => {
  const p = payload && typeof payload === 'object' ? payload : {}
  if (p.confirm !== true) return needsConfirm()
  return runAction(event, () => syncService.overwriteLocal())
})

// 从本地覆盖到云端 (破坏性): 先打备份 tag 再 push --force
ipcMain.handle('sync:overwrite-remote', (event, payload) => {
  const p = payload && typeof payload === 'object' ? payload : {}
  if (p.confirm !== true) return needsConfirm()
  return runAction(event, () => syncService.overwriteRemote())
})

// 冲突解决: local (保留本地) / cloud (采用云端)。只按文件取值, 不做整体 reset。
ipcMain.handle('sync:resolve', async (event, strategy) => {
  if (!isMainWindowSender(event)) return syncForbidden()
  try {
    return await syncService.resolveConflicts(strategy)
  } catch (err) {
    console.error('[Sync] resolve failed:', err && err.message)
    return syncErrorPayload(err)
  }
})
