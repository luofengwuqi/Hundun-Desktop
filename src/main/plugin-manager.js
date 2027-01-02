/**
 * HundunDesktop - 插件管理器 v2.0
 * 
 * 核心职责：
 * 1. 扫描和注册插件 (自动发现 plugins/ 目录)
 * 2. 管理插件生命周期（加载、启动、暂停、恢复、卸载）
 * 3. 创建和管理插件 BrowserWindow 沙箱
 * 4. 插件间通信路由
 * 5. 权限控制
 * 6. 过渡动画协调（跨窗口切换）
 */

const { app, BrowserWindow, ipcMain, screen } = require('electron')
const path = require('path')
const fs = require('fs')
const { getDatabase } = require('./database')
const { resolvePluginsDirs } = require('./paths')
const { checkPlatformSupport } = require('./platform-support')
// 决策77: 系统「打开方式」要求的待打开文件, 以启动参数形式交给 plugin-preload
const { OPEN_FILE_ARG_PREFIX } = require('./open-with')
const { resetWebContentsZoom } = require('./zoom-guard')
const { diagnosticCode, recordDiagnostic } = require('./diagnostics')
const PluginLoader = require(fs.existsSync(path.join(__dirname, 'plugin-loader.js'))
  ? './plugin-loader'
  : '../shared/plugin-loader')

// 插件状态枚举
const PluginState = {
  UNLOADED: 'unloaded',     // 未加载
  LOADED: 'loaded',         // 已加载（manifest 已解析）
  RUNNING: 'running',       // 运行中（BrowserWindow 已创建）
  SUSPENDED: 'suspended',   // 已暂停（窗口隐藏）
  ERROR: 'error'            // 错误状态
}

class PluginManager {
  constructor(mainWindow) {
    this.mainWindow = mainWindow // 主会话母窗口引用 (镜像升格后随 setPrimarySession 更新)
    this.plugins = new Map()     // pluginId -> PluginInstance
    this.windows = new Map()     // pluginId -> BrowserWindow
    // ========== 会话 (2026-10-14 决策45: 镜像模式) ==========
    // 一个会话 = 一个母窗口 + 它启动的子程序窗口; 互斥不变式按会话判定
    // (会话内母子互斥, 跨会话可同屏并行)
    this.sessions = new Map()    // 母窗口(BrowserWindow) -> { label, main, activePluginId, pinnedMain }
    this.primarySession = null   // 主会话 (原进程 A; A 关闭后镜像 B 升格接管)
    this.pluginOwner = new Map() // pluginId -> 归属会话 (镜像互斥: 同一插件同时只属于一个会话)
    this.database = getDatabase()
    // 扫描内置插件目录 + 用户安装插件目录（本地安装的 .zip 插件落盘于后者）
    this.pluginDirs = resolvePluginsDirs()
    this.loader = new PluginLoader(this.pluginDirs)
    
    // 事件监听器
    this.listeners = new Map()
    
    // 过渡动画窗口
    this.transitionWindow = null
    
    // 追踪每个插件窗口的置顶状态（show() 会重置 always-on-top，需要独立追踪）
    this.pluginPinStates = new Map() // pluginId -> boolean

    // 追踪被最小化的插件 (决策52)
    // Electron 的 isVisible() 状态更新有延迟 (minimize() 之后仍可能短暂返回 true),
    // 因此用独立标记做会话可见性判定, 保证「最小化 → 母程序顶上」不被时序打断
    this.pluginMinimized = new Map() // pluginId -> true

    // 追踪「停放」的插件: 用户点了返回母程序 (或被 suspend), 实例 hide 后留在 windows 里备用
    // 只有停放的实例不算占用 —— 不能用窗口可见性反推 (决策65 修订):
    // 过渡动画期间窗口已创建但还没 show、最小化/恢复的可见性抖动, 都会让可见性口径出现
    // 「看起来没人用」的空档, 于是两个会话能各自开出一份同一个插件的窗口
    this.parkedPlugins = new Set() // Set<pluginId>
    // 插件主动上报“当前有文档在编辑/未保存” (同步前需要先保存并回首页)
    this.editingPlugins = new Set()
    this.syncInProgress = false

    // 外部文件授权 (决策80): 插件窗口 → 该窗口被允许原位读写的文件绝对路径
    this.openFileAuth = new Map() // BrowserWindow -> Set<absolutePath>
    // 系统「打开方式」的独立文档窗口: 不占用普通插件槽位, 与主会话/镜像并行
    this.standaloneFileWindows = new Map() // BrowserWindow -> { pluginId, filePath }

    // 默认会话 = 主会话 (兼容 test-window-lifecycle 等直接 new PluginManager(mainWin) 的用法)
    if (mainWindow && !mainWindow.isDestroyed()) {
      this.setPrimarySession(this.addSession(mainWindow, 'main'))
    }
    
    // 插件窗口默认配置
    this.defaultWindowConfig = {
      width: 400,
      height: 400,
      minWidth: 300,
      minHeight: 300,
      show: false, // 先隐藏，加载完成后显示
      frame: false, // 无边框
      transparent: false,
      resizable: true,
      webPreferences: {
        nodeIntegration: true, // 插件可以使用 Node.js
        contextIsolation: false,
        sandbox: false, // 不使用沙箱（需要 Node.js 能力）
        preload: path.join(__dirname, 'plugin-preload.js')
      }
    }
    
    // 注册 IPC 处理器
    this._registerIPC()
  }

  // ========== 会话管理 (决策45: 镜像模式) ==========

  /**
   * 注册一个母窗口会话 (创建母窗口/镜像窗口时调用, 幂等)
   * @param {BrowserWindow} mainWin - 母窗口
   * @param {string} label - 'main' | 'mirror'
   * @returns {Object|null} 会话对象
   */
  addSession(mainWin, label = 'main') {
    // mainWin 为 null: 文件模式的会话 (决策80) —— 没有母窗口, 只承载一个子程序;
    // 用 label 作为 Map 键, 保证 sessions 迭代 / 广播时与普通会话同构 (各处已对 main 空值保护)
    const key = mainWin || { fileModeSession: label }
    if (mainWin && mainWin.isDestroyed()) return null
    const existing = this.sessions.get(key)
    if (existing) return existing

    const session = { label, main: mainWin || null, activePluginId: null, pinnedMain: false }
    this.sessions.set(key, session)

    // ========== 会话内母子可见性互斥 (2026-10-03, 2026-10-14 会话化) ==========
    // 任何路径把该会话母窗口 show() 出来时, 只要该会话有可见插件窗口, 立即重新隐藏 ——
    // 跨会话不受影响 (镜像窗口/其子程序可与本会话同屏并行)
    if (!mainWin) return session
    mainWin.on('show', () => {
      if (this.hasVisiblePluginWindow(session)) {
        console.log(`[PluginManager] Main window show() blocked (${label}): session plugin visible, re-hiding`)
        mainWin.hide()
      }
    })

    console.log(`[PluginManager] Session added: ${label}`)
    return session
  }

  /**
   * 设定主会话 (原进程 A; A 关闭后镜像 B 升格时调用)
   */
  setPrimarySession(session) {
    this.primarySession = session || null
    this.mainWindow = session ? session.main : null
  }

  /**
   * 会话注销: 关闭该会话名下全部插件窗口并移除注册
   * (母窗口关闭时调用 — 镜像 B 关闭时其子程序一并关闭)
   * @returns {Object|null} 被注销的会话
   */
  removeSession(mainWin) {
    const session = this.sessions.get(mainWin)
    if (!session) return null

    for (const [pluginId, owner] of [...this.pluginOwner]) {
      if (owner !== session) continue
      this.pluginOwner.delete(pluginId)
      const win = this.windows.get(pluginId)
      this.windows.delete(pluginId)
      this.pluginMinimized.delete(pluginId)
      this.parkedPlugins.delete(pluginId)
      const plugin = this.plugins.get(pluginId)
      if (plugin) plugin.state = PluginState.UNLOADED
      if (win && !win.isDestroyed()) win.close()
      this._emit('plugin-closed', { pluginId })
    }

    session.activePluginId = null
    this.sessions.delete(mainWin)
    if (this.primarySession === session) this.primarySession = null
    this._broadcastPluginState()
    console.log(`[PluginManager] Session removed: ${session.label}`)
    return session
  }

  /**
   * 由 IPC 发送方反查会话: 母窗口 → 该会话; 插件窗口 → 归属会话; 兜底主会话
   */
  sessionForSender(webContents) {
    for (const [win, session] of this.sessions) {
      if (!win.isDestroyed() && win.webContents === webContents) return session
    }
    const pluginId = this._getWindowPluginId(webContents)
    if (pluginId) {
      const owner = this.pluginOwner.get(pluginId)
      if (owner) return owner
    }
    return this.primarySession
  }

  /**
   * 获取某插件的归属会话
   */
  getPluginOwner(pluginId) {
    return this.pluginOwner.get(pluginId) || null
  }

  /**
   * 插件是否"真的在跑"（应当占用 / 锁住其他会话）
   * 口径: 窗口存在且**不是停放状态**。
   * 停放 = 用户点了返回母程序 (returnToParent) 或 suspend, 实例被 hide 但保留供快速切回;
   * 其余一切状态 (可见 / 最小化 / 过渡动画中尚未 show) 都算在跑。
   * 不能用 isVisible() 反推 —— 动画期间窗口就是不可见的, 那样会出现一段「谁都能抢」的空档,
   * 两个会话会各自建出一份同一个插件的窗口 (决策65 修订)
   * @param {string} pluginId
   * @returns {boolean}
   */
  isPluginHeld(pluginId) {
    const win = this.windows.get(pluginId)
    if (!win || win.isDestroyed()) return false
    return !this.parkedPlugins.has(pluginId)
  }

  /**
   * 当前真正被占用的插件 (存在可见/最小化的插件窗口)
   * @returns {string[]}
   */
  getOccupiedPlugins() {
    const occupied = []
    for (const pluginId of this.windows.keys()) {
      if (this.isPluginHeld(pluginId)) occupied.push(pluginId)
    }
    return occupied
  }

  getEditingPlugins() {
    return [...this.editingPlugins].filter(pluginId => {
      const win = this.windows.get(pluginId)
      return win && !win.isDestroyed() && win.__hundunPageLoaded
    })
  }

  async preparePluginsForSync(timeout = 8000) {
    const editing = this.getEditingPlugins()
    if (!editing.length) return { ok: true, prepared: [] }
    const prepared = []
    for (const pluginId of editing) {
      const win = this.windows.get(pluginId)
      if (!win || win.isDestroyed()) continue
      const requestId = `sync-${Date.now()}-${Math.random().toString(16).slice(2)}`
      const response = await new Promise((resolve) => {
        let settled = false
        const finish = (value) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          ipcMain.removeListener('plugin:sync-prepare-result', handler)
          resolve(value)
        }
        const handler = (event, id, result) => {
          if (event.sender !== win.webContents || id !== requestId) return
          finish(result && typeof result === 'object' ? result : { ok: false })
        }
        const timer = setTimeout(() => finish({ ok: false, message: '保存并退出编辑超时' }), Math.max(1000, timeout))
        ipcMain.on('plugin:sync-prepare-result', handler)
        try {
          win.webContents.send('plugin:sync-prepare', requestId)
        } catch (error) {
          finish({ ok: false, message: error.message })
        }
      })
      if (!response.ok) {
        return { ok: false, code: 'PLUGIN_BUSY', pluginId, message: response.message || `${pluginId} 仍在编辑文档` }
      }
      this.editingPlugins.delete(pluginId)
      prepared.push(pluginId)
    }
    return { ok: true, prepared }
  }

  refreshSyncedLibraries() {
    for (const pluginId of ['fast-txt', 'fast-image']) {
      const contents = this.windows.get(pluginId)?.webContents
      if (contents && !contents.isDestroyed()) contents.send('plugin:sync-refresh')
    }
  }

  /**
   * 相对某会话而言"在别处运行"的插件列表 (镜像窗口用于徽章与冲突拦截)
   */
  getForeignPlugins(session = null) {
    const target = session || this.primarySession
    return this.getOccupiedPlugins().filter(id => this.pluginOwner.get(id) !== target)
  }

  getForeignPluginState(session) {
    const parked = []
    for (const owner of this.sessions.values()) {
      const pluginId = owner.activePluginId
      const win = this.windows.get(pluginId)
      if (owner !== session && this.pluginOwner.get(pluginId) === owner &&
          win && !win.isDestroyed() && this.parkedPlugins.has(pluginId)) {
        parked.push(pluginId)
      }
    }
    return { running: this.getForeignPlugins(session), parked }
  }

  releaseParkedSlot(session, pluginId) {
    if (!session || session.activePluginId !== pluginId ||
        this.pluginOwner.get(pluginId) !== session || !this.parkedPlugins.has(pluginId)) return
    session.activePluginId = null
    this._broadcastPluginState()
  }

  /**
   * 向每个母窗口推送其他会话的运行与挂起状态。
   */
  _broadcastPluginState() {
    for (const session of this.sessions.values()) {
      if (!session.main || session.main.isDestroyed()) continue
      session.main.webContents.send('plugin-state-changed', this.getForeignPluginState(session))
    }
  }

  /**
   * 注册 IPC 处理器
   */
  _registerIPC() {
    // 插件 -> 主进程：数据存取
    // 安全 (V5): 发送方是插件窗口时，pluginId 一律以服务端反查为准 ——
    // 插件只能读写自己的数据，传参伪造其他插件 id 无效
    const _trustedPluginId = (event, pluginId) => {
      return this._getWindowPluginId(event.sender) || pluginId
    }

    // 插件 -> 主进程：获取插件数据
    ipcMain.handle('plugin:getData', (event, pluginId, key, defaultValue) => {
      return this.database.get(_trustedPluginId(event, pluginId), key, defaultValue)
    })

    // 插件 -> 主进程：设置插件数据
    ipcMain.handle('plugin:setData', (event, pluginId, key, value) => {
      this.database.set(_trustedPluginId(event, pluginId), key, value)
      return true
    })

    // 插件 -> 主进程：删除插件数据
    ipcMain.handle('plugin:removeData', (event, pluginId, key) => {
      this.database.remove(_trustedPluginId(event, pluginId), key)
      return true
    })

    // 插件 -> 主进程：获取所有插件数据
    ipcMain.handle('plugin:getAllData', (event, pluginId) => {
      return this.database.getAll(_trustedPluginId(event, pluginId))
    })

    // 插件 -> 主进程：发送消息到其他插件
    ipcMain.handle('plugin:sendMessage', (event, targetPluginId, message) => {
      return this.sendMessageToPlugin(targetPluginId, message)
    })

    // 插件 -> 主进程：广播消息给所有插件
    ipcMain.handle('plugin:broadcast', (event, message) => {
      return this.broadcastMessage(message)
    })

    // 插件 -> 主进程：获取插件信息 (身份服务端反查, V5)
    ipcMain.handle('plugin:getInfo', (event, pluginId) => {
      const plugin = this.plugins.get(_trustedPluginId(event, pluginId))
      if (!plugin) return null
      return {
        id: plugin.id,
        manifest: plugin.manifest,
        state: plugin.state
      }
    })

    ipcMain.handle('plugin:setEditing', (event, active) => {
      const senderWindow = BrowserWindow.fromWebContents(event.sender)
      if (this.standaloneFileWindows.has(senderWindow)) return true
      const pluginId = this._getWindowPluginId(event.sender)
      if (!pluginId) return false
      if (active && this.syncInProgress) return false
      if (active) this.editingPlugins.add(pluginId)
      else this.editingPlugins.delete(pluginId)
      return true
    })

    ipcMain.handle('plugin-manager:getForeignState', event => {
      return this.getForeignPluginState(this.sessionForSender(event.sender))
    })

    ipcMain.on('plugin-manager:releaseParkedSlot', (event, pluginId) => {
      const win = BrowserWindow.fromWebContents(event.sender)
      this.releaseParkedSlot(this.sessions.get(win), pluginId)
    })

    // 插件 -> 主进程：获取所有已安装插件
    ipcMain.handle('plugin:getInstalled', (event) => {
      return this.getInstalledPlugins()
    })

    // 插件 -> 主进程：请求权限 (身份服务端反查, V5)
    ipcMain.handle('plugin:requestPermission', (event, pluginId, permission) => {
      return this.checkPermission(_trustedPluginId(event, pluginId), permission)
    })

    // 主程序 -> 插件：执行命令
    ipcMain.on('plugin:execute', (event, pluginId, command, ...args) => {
      this.executePluginCommand(pluginId, command, ...args)
    })

    // 插件 -> 主进程：关闭窗口 (返回母程序, 带过渡动画)
    ipcMain.handle('plugin:close', async (event, pluginId) => {
      try {
        const senderWindow = BrowserWindow.fromWebContents(event.sender)
        if (this.standaloneFileWindows.has(senderWindow)) {
          senderWindow.close()
          return { success: true }
        }
        await this.closePlugin(pluginId)
        return { success: true }
      } catch (error) {
        return { success: false, error: error.message }
      }
    })

    // 插件 -> 主进程：最小化窗口 (决策52)
    // 最小化后该会话将没有可见窗口 → 由 minimizePlugin 负责恢复母程序
    ipcMain.handle('plugin:minimize', async (event, pluginId) => {
      try {
        const senderWindow = BrowserWindow.fromWebContents(event.sender)
        if (this.standaloneFileWindows.has(senderWindow)) {
          senderWindow.minimize()
          return { success: true }
        }
        const ok = this.minimizePlugin(pluginId)
        return { success: !!ok }
      } catch (error) {
        return { success: false, error: error.message }
      }
    })

    // 插件 -> 主进程：最大化/还原窗口
    ipcMain.handle('plugin:maximize', async (event, pluginId) => {
      try {
        const senderWindow = BrowserWindow.fromWebContents(event.sender)
        if (this.standaloneFileWindows.has(senderWindow)) {
          if (senderWindow.isMaximized()) senderWindow.unmaximize()
          else senderWindow.maximize()
          return { success: true }
        }
        this.maximizePlugin(pluginId)
        return { success: true }
      } catch (error) {
        return { success: false, error: error.message }
      }
    })

    // 插件 -> 主进程：返回母程序 (带过渡动画)
    ipcMain.handle('plugin:returnToParent', async (event) => {
      const senderWindow = BrowserWindow.fromWebContents(event.sender)
      if (this.standaloneFileWindows.has(senderWindow)) {
        senderWindow.close()
        return true
      }
      const pluginId = this._getWindowPluginId(event.sender)
      if (pluginId) {
        await this.returnToParent(pluginId)
        return true
      }
      return false
    })

    // ========== 外部文件原位读写 (决策80: 文件模式) ==========
    // 只允许访问宿主通过「打开方式」交给**本窗口**的路径; 插件不能借这条通道读写任意文件。
    const authorizedOpenFile = (event) => {
      const win = BrowserWindow.fromWebContents(event.sender)
      const set = win && !win.isDestroyed() ? this.openFileAuth.get(win) : null
      return set && set.size ? [...set] : []
    }
    const isAuthorizedOpenFile = (event, filePath) => {
      if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) return false
      return authorizedOpenFile(event).some((p) => path.resolve(p) === path.resolve(filePath))
    }

    ipcMain.handle('plugin:openFile.read', async (event, filePath) => {
      if (!isAuthorizedOpenFile(event, filePath)) return null
      try {
        return await fs.promises.readFile(filePath, 'utf-8')
      } catch (error) {
        console.warn('[PluginManager] openFile.read failed:', error.message)
        return null
      }
    })

    ipcMain.handle('plugin:openFile.write', async (event, filePath, content) => {
      if (!isAuthorizedOpenFile(event, filePath)) return false
      if (typeof content !== 'string') return false
      try {
        const tmp = filePath + '.hundun-tmp'
        await fs.promises.writeFile(tmp, content, 'utf-8')
        await fs.promises.rename(tmp, filePath)
        return true
      } catch (error) {
        console.warn('[PluginManager] openFile.write failed:', error.message)
        return false
      }
    })

    ipcMain.handle('plugin:openFile.exit', async (event) => {
      const senderWindow = BrowserWindow.fromWebContents(event.sender)
      if (this.standaloneFileWindows.has(senderWindow)) {
        senderWindow.close()
        return true
      }
      const pluginId = this._getWindowPluginId(event.sender)
      if (!pluginId) return false
      await this.closePlugin(pluginId)
      return true
    })

    // 插件 -> 主进程：播放音效 (转发给归属会话的母窗口)
    ipcMain.handle('plugin:playSound', (event, soundName) => {
      const session = this.sessionForSender(event.sender) || this.primarySession
      if (session && session.main && !session.main.isDestroyed()) {
        session.main.webContents.send('play-sound', soundName)
      }
    })

    // 插件 -> 主进程：获取当前主题 (向归属会话的母程序查询)
    ipcMain.handle('plugin:getTheme', (event) => {
      const session = this.sessionForSender(event.sender) || this.primarySession
      if (session && session.main && !session.main.isDestroyed()) {
        // 从母程序获取主题状态
        return new Promise((resolve) => {
          ipcMain.once('theme:get-response', (event, theme) => {
            resolve(theme)
          })
          session.main.webContents.send('theme:get-request')
        })
      }
      return 'dark'
    })
  }

  /**
   * 获取窗口对应的插件ID
   */
  _getWindowPluginId(webContents) {
    for (const [pluginId, win] of this.windows) {
      if (win.webContents === webContents) {
        return pluginId
      }
    }
    for (const [win, meta] of this.standaloneFileWindows) {
      if (win && !win.isDestroyed() && win.webContents === webContents) {
        return meta.pluginId
      }
    }
    return null
  }

  /**
   * 登记一个窗口可原位读写的外部文件 (决策80)
   * @param {BrowserWindow} win
   * @param {string} filePath
   */
  authorizeOpenFile(win, filePath) {
    if (!win || win.isDestroyed() || typeof filePath !== 'string' || !filePath) return
    let set = this.openFileAuth.get(win)
    if (!set) {
      set = new Set()
      this.openFileAuth.set(win, set)
      win.once('closed', () => this.openFileAuth.delete(win))
    }
    set.add(path.resolve(filePath))
  }

  /**
   * 把「要打开的文件」推给已经在运行的插件窗口 (决策77)
   *
   * 新建窗口走启动参数, 复用窗口只能走事件 —— 两条路都指向
   * plugin-preload 的 window.hundun.openFile, 插件侧只需处理一次。
   * 同时把该路径登记到窗口的授权列表 (openFile:read/write 只允许访问这里登记过的路径)。
   * @param {BrowserWindow} win
   * @param {string} filePath 待打开文件的绝对路径
   */
  _sendOpenFile(win, filePath) {
    if (!win || win.isDestroyed() || !filePath) return
    this.authorizeOpenFile(win, filePath)
    const send = () => {
      if (win.isDestroyed()) return
      try {
        win.webContents.send('plugin:open-file', { filePath })
      } catch (error) {
        console.warn('[PluginManager] send plugin:open-file failed:', error.message)
      }
    }
    // 页面还没加载完 (刚创建/刚 reload) 时直接 send 会被丢掉 → 等 did-finish-load
    if (win.webContents.isLoading()) {
      win.webContents.once('did-finish-load', send)
    } else {
      send()
    }
  }

  /**
   * 规范化插件可继承的主题基底 (只下发官方黑/黄基底, 见决策55)
   * @param {*} theme
   * @returns {'dark'|'light'|null}
   */
  _normalizeTheme(theme) {
    return theme === 'light' || theme === 'dark' ? theme : null
  }

  /**
   * 母程序 → 子程序主动传递当前主题 (切换/复用时调用, 不依赖插件自己再查询)
   * @param {BrowserWindow|null} win
   * @param {*} theme
   */
  _sendPluginTheme(win, theme) {
    const next = this._normalizeTheme(theme)
    if (!next || !win || win.isDestroyed()) return
    try {
      if (win.webContents && !win.webContents.isDestroyed()) {
        win.webContents.send('theme-changed', next)
      }
    } catch (error) {
      console.warn('[PluginManager] send theme-changed failed:', error.message)
    }
  }

  /**
   * 清除插件窗口可能残留的 CRT 退场态 (直接复用隐藏窗口时用, 不经过过渡动画)
   * 否则窗口会带着 .hundun-crt-off 的 forwards 透明度 0 被 show, 内容看不见。
   * @param {BrowserWindow|null} win
   * @returns {Promise<void>}
   */
  _resetPluginCrtState(win) {
    if (!win || win.isDestroyed()) return Promise.resolve()
    try { win.setOpacity(1) } catch (_) {}
    try {
      if (!win.webContents || win.webContents.isDestroyed()) return Promise.resolve()
      return win.webContents.executeJavaScript(`
        (function () {
          window.__hundunTransitionClosing = false
          clearTimeout(window.__hundunCrtOnTimer)
          document.documentElement.classList.remove('hundun-crt-squashed')
          var root = document.querySelector('.fasttxt-app, .task-app, .music-app, .fastimage-app, .app')
          if (!root) root = document.body
          if (root) {
            root.classList.remove('hundun-crt-preparing', 'hundun-crt-on', 'hundun-crt-off')
          }
          return 0
        })()
      `).then(() => {}, () => {})
    } catch (_) {
      return Promise.resolve()
    }
  }

  /**
   * 扫描所有可用插件
   * @returns {Array} 插件列表
   */
  async scanPlugins() {
    return await this.loader.scanPlugins()
  }

  /**
   * 获取已安装插件列表（包含状态信息）
   * @returns {Array}
   */
  getInstalledPlugins() {
    const result = []
    for (const [pluginId, plugin] of this.plugins) {
      result.push({
        id: pluginId,
        manifest: plugin.manifest,
        state: plugin.state,
        path: plugin.path
      })
    }
    return result
  }

  /**
   * 获取所有已扫描的插件 (包括未加载的)
   * @returns {Array}
   */
  async getAllScannedPlugins() {
    const scanned = await this.loader.scanPlugins()
    return scanned.map(p => {
      const loaded = this.plugins.get(p.id)
      return {
        id: p.id,
        name: p.name,
        description: p.description || '',
        icon: p.icon || '📦',
        iconSvg: p.iconSvg || '',
        version: p.version || '1.0.0',
        author: p.author || 'Unknown',
        color: p.color || '#00ff88',
        iconColor: p.iconColor || '',
        windowSize: p.windowSize || { width: 400, height: 400 },
        entry: p.entry || 'index.html',
        path: p.path,
        state: loaded ? loaded.state : 'unloaded',
        loaded: !!loaded
      }
    })
  }

  /**
   * 加载插件（解析 manifest，但不启动窗口）
   * @param {string} pluginId - 插件ID
   * @returns {Object} 插件实例
   */
  async loadPlugin(pluginId) {
    // 检查是否已加载
    if (this.plugins.has(pluginId)) {
      const existing = this.plugins.get(pluginId)
      if (existing.state !== PluginState.ERROR) {
        return existing
      }
    }

    try {
      // 使用 PluginLoader 加载
      const pluginInstance = await this.loader.loadPlugin(pluginId)
      
      // 创建内部插件实例
      const plugin = {
        id: pluginId,
        manifest: pluginInstance.manifest,
        path: pluginInstance.path,
        module: pluginInstance.module,
        state: PluginState.LOADED,
        loadedAt: new Date().toISOString(),
        data: {} // 插件运行时数据
      }
      
      this.plugins.set(pluginId, plugin)
      
      // 触发事件
      this._emit('plugin-loaded', { pluginId, manifest: plugin.manifest })
      
      console.log(`[PluginManager] Plugin loaded: ${pluginId}`)
      return plugin
    } catch (error) {
      console.error(`[PluginManager] Failed to load plugin ${pluginId}:`, error)
      
      // 记录错误状态
      this.plugins.set(pluginId, {
        id: pluginId,
        manifest: null,
        path: null,
        module: null,
        state: PluginState.ERROR,
        error: error.message
      })
      
      throw error
    }
  }

  /**
   * 启动插件（创建 BrowserWindow）
   * @param {string} pluginId - 插件ID
   * @param {Object} options - 启动选项
   * @param {Object|null} session - 目标会话 (缺省 = 主会话; 由 IPC 发送方反查)
   * @returns {BrowserWindow} 插件窗口
   */
  async startPlugin(pluginId, options = {}, session = null) {
    const standaloneFile = Boolean(options && options.standaloneFile)
    const targetSession = standaloneFile ? null : (session || this.primarySession)
    // 决策77/80: 系统「打开方式」带来的文件 (绝对路径, 原位打开)。
    // 新建窗口 → 走 additionalArguments (插件在自己的 init 里同步读到, 不存在事件时序竞争);
    // 复用已在运行的窗口 → 走 'plugin:open-file' 事件 (它早就过了启动期)。
    const openFilePath = options && typeof options.openFilePath === 'string' ? options.openFilePath : ''
    const theme = this._normalizeTheme(options && options.theme)
    const deferShow = Boolean(options && options.deferShow)

    // ========== 镜像互斥归属校验 (决策45 / 65) ==========
    // 该插件已被其他会话「真正占用」(可见或最小化) → 拒绝启动, 错误回到渲染进程弹提示
    // 若对方只是返回母程序后留下的隐藏实例 → 回收它, 本次启动照常进行
    if (!standaloneFile) {
      const owner = this.pluginOwner.get(pluginId)
      if (owner && owner !== targetSession && this.windows.has(pluginId)) {
        if (this.isPluginHeld(pluginId)) {
          const msg = `插件 "${pluginId}" 正在另一个窗口中运行`
          console.warn(`[PluginManager] ${msg} (owner=${owner.label}, request=${targetSession ? targetSession.label : 'none'})`)
          this._emit('plugin-error', { pluginId, error: msg })
          throw new Error(msg)
        }
        console.log(`[PluginManager] Reclaiming hidden instance: ${pluginId} (owner=${owner.label})`)
        this._discardHiddenInstance(pluginId, owner)
        this._broadcastPluginState()
      }
    }

    // 同会话内的隐藏实例无需回收: 下面「已在运行」分支会直接 show 回来
    // 确保插件已加载
    let plugin = this.plugins.get(pluginId)
    if (!plugin || plugin.state === PluginState.UNLOADED) {
      plugin = await this.loadPlugin(pluginId)
    }

    // 决策42: 打开前主动检查系统状态 — manifest.platforms 不含当前系统则拒绝创建窗口
    // (错误经 launchPluginWithTransition/startPlugin 的 catch 回到渲染进程, 母程序弹提示)
    const platformError = checkPlatformSupport(plugin.manifest, process.platform)
    if (platformError) {
      console.warn(`[PluginManager] ${platformError}`)
      this._emit('plugin-error', { pluginId, error: platformError })
      throw new Error(platformError)
    }

      // 如果已经在运行，返回现有窗口
      if (!standaloneFile && plugin.state === PluginState.RUNNING && this.windows.has(pluginId)) {
        const existingWindow = this.windows.get(pluginId)
        // 切换回已停放的插件窗口时也主动下发母程序当前主题 (避免显示上一轮的旧主题)
        this._sendPluginTheme(existingWindow, theme)
        if (!deferShow) {
          this._hideMainForPlugin(targetSession)
          if (existingWindow.isMinimized()) existingWindow.restore()
          await this._resetPluginCrtState(existingWindow)
          existingWindow.show()
          // 重新应用置顶状态（show() 会重置 always-on-top）
          if (this.pluginPinStates.get(pluginId)) {
            existingWindow.setAlwaysOnTop(true, 'screen-saver')
          }
          existingWindow.focus()
        }
        // 重新出场: 解除停放 (决策65)
        this.parkedPlugins.delete(pluginId)
        if (!deferShow && targetSession) targetSession.activePluginId = pluginId
        // 从隐藏/最小化恢复 → 重新算作占用, 同步给其他母窗口 (决策65)
        this._broadcastPluginState()
        // 决策77/80: 复用已有窗口时, 只能靠事件把要打开的文件送进去
        if (openFilePath) {
          this._sendOpenFile(existingWindow, openFilePath)
        }
        return existingWindow
      }

    // 如果已暂停，恢复
    if (!standaloneFile && plugin.state === PluginState.SUSPENDED && this.windows.has(pluginId)) {
      const suspendedWindow = this.windows.get(pluginId)
      this._sendPluginTheme(suspendedWindow, theme)
      this.resumePlugin(pluginId, { show: !deferShow })
      if (openFilePath && suspendedWindow) {
        this._sendOpenFile(suspendedWindow, openFilePath)
      }
      return suspendedWindow
    }

    try {
      // 获取插件窗口配置
      const windowConfig = {
        ...this.defaultWindowConfig,
        width: plugin.manifest.windowSize?.width || this.defaultWindowConfig.width,
        height: plugin.manifest.windowSize?.height || this.defaultWindowConfig.height,
        minWidth: pluginId === 'fast-image' ? 420 : this.defaultWindowConfig.minWidth,
        // 页面首帧渲染前 Electron 默认底色是白色 → 闪白 (决策80 补充)。
        // CRT 开机动画期间页面被压成一条亮线, 窗口其余部分会露出这个底色 ——
        // 必须是**纯黑**而不是深灰: 深灰 (#141414) 在屏幕上是一大块灰, 像子程序先「灰屏」
        // 再开机; 纯黑 + 中央亮线才是「屏幕刚点亮」的观感, 与母程序关机时的黑一致。
        // 不用透明窗口: Electron 的 transparent 窗口在部分平台不可调整大小且有性能损耗。
        backgroundColor: plugin.manifest.windowBackgroundColor || '#000000'
      }

      // 决策77/80: 待打开文件 (绝对路径) 与母程序当前主题以启动参数注入,
      // 插件在首帧渲染前就能同步读到 (避免先显示旧主题再闪一下)
      const extraArguments = []
      if (openFilePath) {
        extraArguments.push(OPEN_FILE_ARG_PREFIX + encodeURIComponent(openFilePath))
      }
      if (theme) {
        extraArguments.push(`--hundun-theme=${theme}`)
      }
      if (extraArguments.length) {
        windowConfig.webPreferences = {
          ...windowConfig.webPreferences,
          additionalArguments: extraArguments
        }
      }
      console.log(`[PluginManager] Creating window for ${pluginId}:`, {
        width: windowConfig.width,
        height: windowConfig.height,
        pluginPath: plugin.path,
        entry: plugin.manifest.entry
      })

      // 创建插件窗口
      const pluginWindow = new BrowserWindow(windowConfig)
      pluginWindow.__hundunStandaloneFile = standaloneFile
      if (standaloneFile) {
        this.standaloneFileWindows.set(pluginWindow, { pluginId, filePath: openFilePath || null })
      }
      if (openFilePath) {
        this.authorizeOpenFile(pluginWindow, openFilePath)
      }
      
      // 设置窗口标题
      pluginWindow.setTitle(plugin.manifest.name || pluginId)

      // 防线: 把外部文件拖进窗口时, Chromium 默认会导航到 file:// 并替换页面
      // (渲染层的 preventDefault 一旦失效, 用户看到的就是"拖入无反应/页面变样")
      pluginWindow.webContents.on('will-navigate', (event, url) => {
        const current = pluginWindow.webContents.getURL()
        if (url !== current) {
          console.warn(`[PluginManager] 拦截插件窗口导航: ${pluginId} → ${url}`)
          event.preventDefault()
        }
      })
      
      // 存储插件ID到窗口
      pluginWindow.pluginId = pluginId
      
      // 加载插件入口文件
      const entryFile = path.join(plugin.path, plugin.manifest.entry || 'index.html')
      
      console.log(`[PluginManager] Loading entry file: ${entryFile}, exists: ${fs.existsSync(entryFile)}`)
      
      if (fs.existsSync(entryFile)) {
        // 使用 file:// 协议加载本地文件
        pluginWindow.loadFile(entryFile)
      } else {
        // 如果入口文件不存在，加载错误页面
        console.error(`[PluginManager] Entry file not found: ${entryFile}`)
        pluginWindow.loadURL('data:text/html,<html><body style="background:#1a1b26;color:#c0caf5;font-family:monospace;padding:40px;"><h1>❌ 插件入口文件不存在</h1><p>路径: ' + entryFile + '</p></body></html>')
      }

      // 窗口加载完成后显示
      pluginWindow.once('ready-to-show', () => {
        console.log(`[PluginManager] Plugin window ready-to-show: ${pluginId}`)
        // 不立即显示，等过渡动画就绪
      })

      // 子程序重新可见 (任务栏恢复 / show / focus) → 隐藏本会话母程序, 维持会话内互斥
      // (最小化本身不再弹母程序, 见 minimizePlugin 的 2026-12-09 修订)
      const onPluginWindowVisible = () => {
        if (pluginWindow.isDestroyed() || standaloneFile) return
        // 最小化状态下的 focus/show 抖动一律忽略 (部分窗口管理器在 minimize 前后补发 focus),
        // 否则会误清最小化标记, 把母程序又藏回去 / 误判可见性
        if (pluginWindow.isMinimized()) return
        this.pluginMinimized.delete(pluginId)
        const ownerSession = this.pluginOwner.get(pluginId)
        if (ownerSession) {
          this._hideMainForPlugin(ownerSession)
        }
      }
      if (!standaloneFile) {
        pluginWindow.on('restore', onPluginWindowVisible)
        pluginWindow.on('show', onPluginWindowVisible)
        // focus 兜底: 个别窗口管理器从最小化恢复时只发 focus (事件时序不保证)
        pluginWindow.on('focus', onPluginWindowVisible)
      }

      // 窗口关闭事件
      pluginWindow.on('closed', () => {
        if (standaloneFile) {
          this.standaloneFileWindows.delete(pluginWindow)
          this.openFileAuth.delete(pluginWindow)
          this._emit('standalone-file-closed', { pluginId, filePath: openFilePath || null })
          console.log(`[PluginManager] Standalone file window closed: ${pluginId}`)
          return
        }
        // 本窗口已被回收/被别的会话接管 (windows 里换成了另一个实例) → 不再清理共享状态,
        // 否则会把接手者的新窗口记录一并删掉 (决策65)
        if (this.windows.get(pluginId) && this.windows.get(pluginId) !== pluginWindow) {
          console.log(`[PluginManager] Stale window closed, skip cleanup: ${pluginId}`)
          return
        }
        // 先捕获归属会话 (removeSession 注销时会提前清掉 owner, 此时不再恢复已销毁的母窗口)
        const ownerSession = this.pluginOwner.get(pluginId)
        this.windows.delete(pluginId)
        this.pluginMinimized.delete(pluginId)
        this.parkedPlugins.delete(pluginId)
        this.editingPlugins.delete(pluginId)
        if (plugin) {
          plugin.state = PluginState.UNLOADED
        }
        if (ownerSession) {
          if (ownerSession.activePluginId === pluginId) {
            ownerSession.activePluginId = null
          }
          this.pluginOwner.delete(pluginId)
        }
        this._emit('plugin-closed', { pluginId })
        console.log(`[PluginManager] Plugin window closed: ${pluginId}`)
        // 互斥的另一半: 插件窗口消失后恢复本会话母程序 (否则该会话无可见窗口)
        this._recoverMainWindowIfIdle(ownerSession)
        this._broadcastPluginState()
      })

      // 窗口错误处理
      pluginWindow.webContents.on('crashed', (event, code) => {
        console.error(`[PluginManager] Plugin window crashed: ${pluginId}, code: ${code}`)
        plugin.state = PluginState.ERROR
        this._emit('plugin-error', { pluginId, error: `Window crashed with code ${code}` })
      })

      // 注入插件预加载脚本
      pluginWindow.webContents.on('did-finish-load', () => {
        // 决策80 补充: 显式记录「页面已加载」。
        // webContents.isLoading() 在 did-finish-load 之后还会滞后数百毫秒才变 false,
        // 若淡入逻辑用 isLoading() 判断「是否需要等事件」, 就会等一个早已触发的事件 → 窗口永不显示。
        pluginWindow.__hundunPageLoaded = true
        console.log(`[PluginManager] Plugin page loaded: ${pluginId}`)
        // 页面缩放归零兜底: 防运行时其它途径改过 zoom (持久化脏值已在启动早期清除)
        resetWebContentsZoom(pluginWindow.webContents)
        // 焦点描边兜底 (宿主侧): 干掉 UA 默认描边。
        // Chromium 的 :focus 描边色取系统 GTK 主题高亮色，部分主题下会冒出
        // 一圈与本界面毫无关系的黄/橙色框；内置插件各自 base.css 里也有同款规则，
        // 这里是为了兜住用户自己安装的第三方插件（.zip）。
        pluginWindow.webContents.insertCSS(':focus, :focus-visible { outline: none; }')
        // 决策80 补充: 子程序退场「CRT 关机」过渡 (宿主注入, 插件无需实现)。
        // 收到 plugin:transition-enter 时把页面垂直收束成一条亮线再淡出 ——
        // 用户的注意力被关机动画牵引, 母程序在原位置出现时的位置跳变就不明显了
        // (Wayland 下 Electron 无法移动已显示的顶层窗口, 位置跳变只能靠视觉衔接掩盖)。
        pluginWindow.webContents.insertCSS(`
          /* 开机前的压扁态: 页面根元素被压成一条亮线时, html/body 的背景必须透明,
             否则窗口露出的是插件自己的深灰底 (#141414), 用户看到的就是「一大块灰」。
             窗口的 BrowserWindow backgroundColor 是纯黑, 透明后露出的就是黑 + 中央亮线。 */
          html.hundun-crt-squashed, html.hundun-crt-squashed body {
            background: transparent !important;
          }
          html.hundun-crt-squashed body {
            overflow: hidden !important;
          }
          /* 进入时的 CRT 开机 (与退出对称): 页面从一条亮线纵向展开 */
          .hundun-crt-on { animation: hundun-crt-on 260ms cubic-bezier(0.2, 0, 0.4, 1) forwards !important; }
          .hundun-crt-preparing { animation: hundun-crt-on 260ms cubic-bezier(0.2, 0, 0.4, 1) 150ms backwards !important; }
          .hundun-crt-preparing, .hundun-crt-on, .hundun-crt-off { transform-origin: center center; }
          @keyframes hundun-crt-on {
            0%   { transform: scaleY(0.006) scaleX(0.4); filter: brightness(5) saturate(0.4); }
            45%  { transform: scaleY(0.03) scaleX(1); filter: brightness(2.4) saturate(0.8); }
            100% { transform: scaleY(1) scaleX(1); filter: brightness(1) saturate(1); }
          }
          /* 关机规则放在开机之后: 即使两组 class 同时残留, 退场也以关机动画为准 */
          .hundun-crt-off { animation: hundun-crt-off 200ms cubic-bezier(0.4, 0, 0.2, 1) forwards !important; }
          @keyframes hundun-crt-off {
            0%   { transform: scaleY(1); filter: brightness(1); opacity: 1; }
            60%  { transform: scaleY(0.02); filter: brightness(3); opacity: 1; }
            100% { transform: scaleY(0.004); filter: brightness(6); opacity: 0; }
          }
        `)
        pluginWindow.webContents.executeJavaScript(`
          if (!window.__hundunCrtOffBound) {
            window.__hundunCrtOffBound = true
            try {
              require('electron').ipcRenderer.on('plugin:transition-enter', () => {
                window.__hundunTransitionClosing = true
                clearTimeout(window.__hundunCrtOnTimer)
                document.documentElement.classList.add('hundun-crt-squashed')
                const el = window.__hundunCrtRoot()
                if (el) {
                  el.classList.remove('hundun-crt-preparing', 'hundun-crt-on')
                  el.classList.add('hundun-crt-off')
                }
              })
            } catch (_) {}
          }
          // 插件根元素 (逐个尝试: querySelector 的选择器列表按文档顺序返回, body 会排在最前)
          window.__hundunCrtRoot = function () {
            const sels = ['.fasttxt-app', '.task-app', '.music-app', '.fastimage-app', '.app']
            for (const s of sels) { const el = document.querySelector(s); if (el) return el }
            return document.body
          }
          // 宿主在淡入时调用: 播放 CRT 开机 (与退出关机对称)
          window.__hundunCrtOn = function () {
            const el = window.__hundunCrtRoot()
            if (!el) return
            window.__hundunTransitionClosing = false
            clearTimeout(window.__hundunCrtOnTimer)
            el.classList.remove('hundun-crt-preparing', 'hundun-crt-on', 'hundun-crt-off')
            void el.offsetWidth
            el.classList.add('hundun-crt-on')
            window.__hundunCrtOnTimer = setTimeout(function () {
              document.documentElement.classList.remove('hundun-crt-squashed')
              el.classList.remove('hundun-crt-on')
            }, 280)
          }
          // 表达式末尾必须是可序列化值: 赋值表达式返回函数, Electron 克隆函数会报
          // "An object could not be cloned" (这就是之前进入子程序报错的来源)
          0
        `)
        // 注入插件 ID 到窗口
        // 安全 (V4): JSON.stringify 序列化注入，杜绝 pluginId 拼接造成的 JS 源码注入
        pluginWindow.webContents.executeJavaScript(`
          window.__PLUGIN_ID__ = ${JSON.stringify(pluginId)};
          window.__PLUGIN_MANIFEST__ = ${JSON.stringify(plugin.manifest)};
          console.log('[Plugin] Injected plugin ID:', window.__PLUGIN_ID__);
        `)
        this._sendPluginTheme(pluginWindow, theme)
      })

      if (standaloneFile) {
        console.log(`[PluginManager] Standalone file window started: ${pluginId} (${openFilePath || 'no file'})`)
        return pluginWindow
      }

      // 存储窗口引用与归属会话
      this.windows.set(pluginId, pluginWindow)
      this.pluginOwner.set(pluginId, targetSession)
      
      // 更新插件状态
      plugin.state = PluginState.RUNNING
      plugin.startedAt = new Date().toISOString()
      if (targetSession) targetSession.activePluginId = pluginId
      
      // 触发事件
      this._emit('plugin-started', { pluginId, manifest: plugin.manifest })
      this._broadcastPluginState()
      
      console.log(`[PluginManager] Plugin started: ${pluginId} (session=${targetSession ? targetSession.label : 'none'})`)
      return pluginWindow
    } catch (error) {
      console.error(`[PluginManager] Failed to start plugin ${pluginId}:`, error)
      if (!standaloneFile && plugin) {
        plugin.state = PluginState.ERROR
        plugin.error = error.message
        this._emit('plugin-error', { pluginId, error: error.message })
      }
      throw error
    }
  }

  /**
   * 以独立文档窗口打开系统「打开方式」交来的文件。
   * 不占用普通插件槽位、不切换主会话, 因此可与正在运行的程序并行。
   */
  async openFileWindow(pluginId, filePath, options = {}) {
    const win = await this.startPlugin(
      pluginId,
      { ...options, openFilePath: filePath, standaloneFile: true },
      null
    )
    await this._showStandaloneFileWindow(win)
    return win
  }

  _showStandaloneFileWindow(win) {
    if (!win || win.isDestroyed()) return Promise.resolve()
    return new Promise((resolve) => {
      let settled = false
      let fallbackTimer = null
      const finish = () => {
        if (settled) return
        settled = true
        if (fallbackTimer) clearTimeout(fallbackTimer)
        if (win.isDestroyed()) {
          resolve()
          return
        }
        try {
          if (win.isMinimized()) win.restore()
          win.show()
          win.focus()
        } catch (_) {}
        resolve()
      }
      fallbackTimer = setTimeout(finish, 5000)
      win.once('ready-to-show', finish)
      win.webContents.once('did-finish-load', () => setTimeout(finish, 30))
      win.once('closed', () => {
        if (settled) return
        settled = true
        if (fallbackTimer) clearTimeout(fallbackTimer)
        resolve()
      })
    })
  }

  getStandaloneFileWindows() {
    return [...this.standaloneFileWindows.keys()].filter(win => win && !win.isDestroyed())
  }

  getStandaloneFileWindowCount() {
    return this.getStandaloneFileWindows().length
  }

  /**
   * 启动插件并执行过渡动画
   * @param {string} pluginId - 插件ID
   * @param {Object} options - 启动选项
   * @param {Object|null} session - 目标会话 (缺省 = 主会话; 由 IPC 发送方反查)
   */
  async launchPluginWithTransition(pluginId, options = {}, session = null) {
    console.log(`[PluginManager] launchPluginWithTransition called for: ${pluginId}`)
    const targetSession = session || this.primarySession
    const startedAt = Date.now()
    const handoffDelay = Math.min(500, Math.max(0, Number(options?.handoffDelay) || 0))

    const plugin = this.plugins.get(pluginId)
    if (!plugin) {
      console.log(`[PluginManager] Plugin not loaded, loading: ${pluginId}`)
      try {
        await this.loadPlugin(pluginId)
      } catch (e) {
        console.error(`[PluginManager] Failed to load plugin ${pluginId}:`, e)
        // 提供更友好的错误信息
        const friendlyMsg = e.message.includes('not found')
          ? `插件 "${pluginId}" 不存在。请检查 plugins/${pluginId}/ 目录是否包含 manifest.json`
          : `加载插件 "${pluginId}" 失败: ${e.message}`
        return { success: false, error: friendlyMsg }
      }
    }
    
    const loadedPlugin = this.plugins.get(pluginId)
    const manifest = loadedPlugin?.manifest
    const childSize = manifest?.windowSize || { width: 400, height: 400 }
    
    // 启动插件窗口 (含镜像互斥归属校验, 决策45)
    // reuseWindow=true 表示窗口本来就存在且可见 (用户从插槽「继续使用」/ 二次进入):
    // 这种情况**不能再做淡入** —— 把一个已可见的窗口 setOpacity(0) 会让用户看到黑屏
    // (Wayland 下透明窗口呈黑色), 这是「从插槽进入后子程序黑屏」的根因。
    const reuseWindow = !!(this.windows.get(pluginId) && !this.windows.get(pluginId).isDestroyed() &&
      this.windows.get(pluginId).isVisible() && !this.windows.get(pluginId).isMinimized())
    let pluginWindow
    try {
      pluginWindow = await this.startPlugin(pluginId, { ...options, deferShow: !!handoffDelay || !reuseWindow }, targetSession)
    } catch (e) {
      console.error(`[PluginManager] Failed to start plugin ${pluginId}:`, e)
      return { success: false, error: e.message }
    }
    
    const remaining = handoffDelay - (Date.now() - startedAt)
    if (remaining > 0) await this._sleep(remaining)
    if (pluginWindow.isDestroyed() || this.pluginOwner.get(pluginId) !== targetSession) {
      return { success: false, error: `插件 "${pluginId}" 的窗口已关闭` }
    }

    // 获取本会话母程序位置，对齐插件窗口
    let targetBounds = null
    if (targetSession && targetSession.main && !targetSession.main.isDestroyed()) {
      const [mainX, mainY] = targetSession.main.getPosition()
      const [mainW, mainH] = targetSession.main.getSize()
      const pluginW = childSize.width + 20
      const pluginH = childSize.height + 20
      const pluginX = mainX + (mainW - pluginW) / 2
      const pluginY = mainY + (mainH - pluginH) / 2
      targetBounds = {
        x: Math.round(pluginX),
        y: Math.round(pluginY),
        width: pluginW,
        height: pluginH
      }
      // 不在隐藏状态下 setBounds: Wayland 下会被 clamp 到 minWidth/minHeight 且不可逆。
      // 实际定位/定尺寸放在 _fadeInPluginWindow 的 show() 之后。
    }
    
    // 互斥(会话内): 先隐藏本会话其他可见插件, 再隐藏本会话母程序, 最后显示新插件
    // 跨会话不受影响 — 镜像会话的窗口保持原状 (并行)
    this._hideAllPluginWindows(targetSession, pluginId)
    console.log(`[PluginManager] Hiding main window (${targetSession ? targetSession.label : 'none'})`)
    this._hideMainForPlugin(targetSession)
    // 重新出场: 解除停放, 重新算作占用 (决策65)
    this.parkedPlugins.delete(pluginId)
    console.log(`[PluginManager] Showing plugin window: ${pluginId}${reuseWindow ? ' (reuse, no fade)' : ''}`)
    if (reuseWindow) {
      // 复用已可见的窗口: 直接 show/focus, 不碰 opacity
      if (targetBounds && !pluginWindow.isDestroyed()) pluginWindow.setBounds(targetBounds)
      pluginWindow.show()
    } else {
      // 过渡 (决策80): 母程序的蒙版此刻已经盖住了它自己; 子窗口先全透明 show, 再淡入 ——
      // 两个窗口的交接发生在蒙版之下, 用户看不到硬切。
      // 非透明窗口 (macOS 等 setOpacity 不生效的平台) 退化为直接显示, 不影响功能。
      await this._fadeInPluginWindow(pluginWindow, targetBounds)
    }
    if (!pluginWindow.isDestroyed() && this.pluginPinStates.get(pluginId)) {
      try { pluginWindow.setAlwaysOnTop(true, 'screen-saver') } catch (_) {}
    }
    if (pluginWindow.isDestroyed() || (!pluginWindow.isVisible() && !pluginWindow.isMinimized())) {
      this._recoverMainWindowIfIdle(targetSession, 'plugin reveal failed')
      return { success: false, error: `无法显示插件 "${pluginId}" 的窗口` }
    }
    pluginWindow.focus()
    
    if (targetSession) targetSession.activePluginId = pluginId
    // 本会话旧插件已被 hide (不再算占用) → 广播一次, 镜像窗口的锁随之释放 (决策65)
    this._broadcastPluginState()
    console.log(`[PluginManager] ✅ Plugin window shown successfully: ${pluginId}`)
    
    return { success: true }
  }

  /**
   * 返回母程序（带过渡动画, 只作用于归属会话）
   * @param {string} pluginId - 插件ID
   */
  async returnToParent(pluginId) {
    const session = this.pluginOwner.get(pluginId) || this.primarySession
    const sessionMain = session && session.main && !session.main.isDestroyed() ? session.main : null
    const pluginWindow = this.windows.get(pluginId)
    if (!pluginWindow || pluginWindow.isDestroyed()) {
      // 直接显示本会话母程序 (互斥: 先隐藏本会话所有可见插件窗口)
      this._hideAllPluginWindows(session)
      // 返回母程序 = 停放: 该会话的插件实例不再算占用 (决策65)
      for (const pid of [...this.windows.keys()]) {
        if (!session || this.pluginOwner.get(pid) === session) this.parkedPlugins.add(pid)
      }
      if (sessionMain) {
        sessionMain.show()
        // 重新应用置顶状态（show() 会重置 always-on-top）
        if (session.pinnedMain) {
          sessionMain.setAlwaysOnTop(true, 'screen-saver')
        }
        if (sessionMain.webContents && !sessionMain.webContents.isDestroyed()) {
          sessionMain.webContents.send('transition:exit')
        }
      }
      this._broadcastPluginState()
      return
    }
    
    // 通知插件开始退出过渡 (Music 等插件用它停播 / 收尾, 不依赖它做视觉)
    pluginWindow.webContents.send('plugin:transition-enter')

    // 过渡 (决策80): 子窗口 180ms 淡出, 母窗口在其消失的同一刻出现并滑开蒙版 ——
    // 整个返回 ~480ms (原先 900+900 的黑屏等待, 体感拖沓)。
    //
    // 母窗口跟随子窗口位置 (决策80 补充): 子程序可以被用户拖到屏幕任意位置, 而母窗口
    // 一直停在原处 —— 返回时用户看到的是「子程序消失, 屏幕中间弹出母程序」, 像先最小化
    // 再重开。所以在淡出**开始前** (母窗口此刻隐藏, 移动不可见) 把母窗口挪到子窗口所在处,
    // 淡出结束 show() 时母程序就在用户眼前「原地开机」。
    // 返回位置 (决策80 补充): Wayland 下对「hide 之后再 show」的母窗口 setBounds 无效
    // (合成器会重新放置), 所以反过来 —— 让**子窗口**(可见, setBounds 有效)在淡出的同时
    // 滑回母窗口所在位置, 再 show 母窗口。观感 = 子程序收回到母程序位置并「开机」。
    const mainCenter = this._mainCenterBounds(sessionMain, pluginWindow)
    await this._fadeOutPluginWindow(pluginWindow, mainCenter)

    // 隐藏插件，显示本会话母程序
    // 互斥(会话内): 隐藏**本会话所有**插件窗口 (历史 Bug: 只隐藏活动插件, 其他插件窗口仍可见 → 母子同屏)
    // 跨会话不受影响 — 镜像会话的窗口原样保留
    this._hideAllPluginWindows(session)
    // 返回母程序 = 停放: 本会话的插件实例不再算占用 (决策65)
    for (const pid of [...this.windows.keys()]) {
      if (!session || this.pluginOwner.get(pid) === session) this.parkedPlugins.add(pid)
    }
    if (sessionMain) {
      sessionMain.show()
      // 重新应用置顶状态（show() 会重置 always-on-top）
      if (session.pinnedMain) {
        sessionMain.setAlwaysOnTop(true, 'screen-saver')
      }
      sessionMain.focus()

      // 通知本会话母程序播放「开机」动画 (蒙版向上滑出)
      sessionMain.webContents.send('transition:exit')
    }
    // 子程序离开屏幕后，其他会话看到插槽卡带已挂起。
    this._broadcastPluginState()

    // 母程序蒙版退出动画 (渲染层 300ms) 结束后收尾
    await this._sleep(300)

    // 通知本会话母程序过渡完成
    if (sessionMain) {
      sessionMain.webContents.send('transition:done')
    }
  }

  /**
   * 子窗口淡出时应滑到的位置: 以母窗口中心为中心 (尺寸保持子窗口自己的)
   * 返回 null 表示不需要移动 (母窗口不可用 / 已经对齐)
   * @param {BrowserWindow|null} mainWin
   * @param {BrowserWindow|null} pluginWin
   * @returns {{x:number,y:number}|null}
   */
  _mainCenterBounds (mainWin, pluginWin) {
    if (!mainWin || mainWin.isDestroyed() || !pluginWin || pluginWin.isDestroyed()) return null
    try {
      const mb = mainWin.getBounds()
      const pb = pluginWin.isMaximized() ? pluginWin.getNormalBounds() : pluginWin.getBounds()
      const x = Math.round(mb.x + (mb.width - pb.width) / 2)
      const y = Math.round(mb.y + (mb.height - pb.height) / 2)
      // 已经对齐 (容差 2px) → 不移动
      if (Math.abs(x - pb.x) <= 2 && Math.abs(y - pb.y) <= 2) return null
      return { x, y }
    } catch (error) {
      console.warn('[PluginManager] compute main center failed:', error.message)
      return null
    }
  }

  /**
   * 子窗口淡入 (决策80): 页面加载完 → 根元素压扁成亮线 → show → CRT 开机展开。
   * 失败 (页面加载失败 / 超时 / 窗口已销毁) 则直接显示, 不影响功能。
   * 返回的 Promise 在窗口 show() 之后 resolve (调用方依赖「返回即可见」的语义)。
   * @param {BrowserWindow} win
   * @returns {Promise<void>}
   */
  /**
   * 开机前把页面压成一条亮线的脚本 (宿主注入, 插件零改动)。
   * 同时把 html/body 背景透明化: 插件 body 自带深灰底 (#141414), 若不透明化,
   * 窗口 show 时露出的就是整块灰 —— 这正是「母程序关机后先看到一大块灰」的根因。
   * 选择器逐个尝试: querySelector 的选择器列表按文档顺序返回, body 会排在插件根元素之前。
   */
  _crtSquashJs () {
    return `
      (function () {
        window.__hundunTransitionClosing = false
        document.documentElement.classList.add('hundun-crt-squashed')
        clearTimeout(window.__hundunCrtOnTimer)
        var el = null
        var sels = ['.fasttxt-app', '.task-app', '.music-app', '.fastimage-app', '.app']
        for (var i = 0; i < sels.length; i++) {
          el = document.querySelector(sels[i])
          if (el) break
        }
        if (!el) el = document.body
        if (el) {
          el.classList.remove('hundun-crt-preparing', 'hundun-crt-on', 'hundun-crt-off')
          void el.offsetWidth
          el.classList.add('hundun-crt-preparing')
          window.__hundunCrtOnTimer = setTimeout(function () {
            document.documentElement.classList.remove('hundun-crt-squashed')
            el.classList.remove('hundun-crt-preparing')
          }, 450)
        }
        return 0
      })()
    `
  }

  /**
   * CRT 开机展开脚本: 从候场切换到 .hundun-crt-on (260ms) → 动画结束后
   * 再恢复 html/body 的插件背景 (展开过程中背景必须保持透明, 否则下半段又露灰)。
   */
  _crtExpandJs () {
    return `
      (function () {
        if (window.__hundunTransitionClosing) return 0
        var el = null
        var sels = ['.fasttxt-app', '.task-app', '.music-app', '.fastimage-app', '.app']
        for (var i = 0; i < sels.length; i++) {
          el = document.querySelector(sels[i])
          if (el) break
        }
        if (!el) el = document.body
        if (!el) return 0
        clearTimeout(window.__hundunCrtOnTimer)
        el.classList.remove('hundun-crt-preparing', 'hundun-crt-on', 'hundun-crt-off')
        void el.offsetWidth
        el.classList.add('hundun-crt-on')
        window.__hundunCrtOnTimer = setTimeout(function () {
          document.documentElement.classList.remove('hundun-crt-squashed')
          el.classList.remove('hundun-crt-on')
        }, 280)
        return 0
      })()
    `
  }

  /**
   * 子窗口淡入 (决策80): 页面加载完 → 根元素压扁成亮线 → show → CRT 开机展开。
   * 页面加载失败或超时直接显示，不把窗口留在透明或压扁状态。
   * 返回的 Promise 在窗口 show() 之后 resolve (调用方依赖「返回即可见」的语义)。
   * @param {BrowserWindow} win
   * @returns {Promise<void>}
   */
  _fadeInPluginWindow (win, boundsAfterShow = null) {
    if (!win || win.isDestroyed()) return Promise.resolve()
    const report = (event, error) => recordDiagnostic(
      app.getPath('userData'), 'windows', event, diagnosticCode(error, 'TRANSITION_FAILED')
    )
    return new Promise((resolve) => {
      try {
        win.setOpacity(0)
        let settled = false
        let fallbackTimer = null
        let onLoad = null
        let onFail = null
        let onClosed = null
        const cleanup = () => {
          if (fallbackTimer) clearTimeout(fallbackTimer)
          try {
            if (onLoad && win.webContents) win.webContents.removeListener('did-finish-load', onLoad)
            if (onFail && win.webContents) win.webContents.removeListener('did-fail-load', onFail)
            if (onClosed) win.removeListener('closed', onClosed)
          } catch (_) {}
        }
        const enter = async (fallback) => {
          if (settled || win.isDestroyed()) return
          settled = true
          cleanup()
          let squashTimer
          try {
            if (fallback) {
              report('plugin-reveal', fallback)
            } else {
              await Promise.race([
                win.webContents.executeJavaScript(this._crtSquashJs()),
                new Promise((_, reject) => {
                  squashTimer = setTimeout(() => reject(new Error('SQUASH_TIMEOUT')), 400)
                })
              ])
            }
          } catch (error) {
            report('plugin-prepare', error)
            fallback = true
          } finally {
            clearTimeout(squashTimer)
          }
          try {
            if (win.isDestroyed()) return
            try { win.setOpacity(1) } catch (_) {}
            if (win.isMinimized()) win.restore()
            win.show()
            // Wayland 下对隐藏窗口 setBounds 会被 clamp 到 minWidth/minHeight 且不可逆,
            // 定位/定尺寸必须放在 show 之后 (X11/Windows 下同样生效)。
            if (boundsAfterShow) { try { win.setBounds(boundsAfterShow) } catch (_) {} }
            try { win.focus() } catch (_) {}
            // show 之后的下一帧再开机展开 (给合成器一帧把压扁态画出来)
            if (!fallback) setTimeout(async () => {
              if (win.isDestroyed()) return
              try {
                await win.webContents.executeJavaScript(this._crtExpandJs())
              } catch (error) {
                if (!win.isDestroyed()) report('plugin-expand', error)
              }
            }, 30)
          } catch (error) {
            report('plugin-reveal', error)
          } finally {
            resolve()
          }
        }
        const start = () => {
          if (settled || win.isDestroyed()) return
          console.log(`[PluginManager] fade-in start: ${win.webContents.getURL()}`)
          enter()
        }
        fallbackTimer = setTimeout(() => enter(new Error('LOAD_TIMEOUT')), 5000)
        onFail = (_event, code, _description, _url, isMainFrame) => {
          if (isMainFrame && code !== -3) {
            enter(new Error('LOAD_FAILED'))
          }
        }
        win.webContents.on('did-fail-load', onFail)
        onClosed = () => {
          if (settled) return
          settled = true
          cleanup()
          resolve()
        }
        win.once('closed', onClosed)
        // 等页面加载完再开始, 否则开机动画播在一张还没内容的窗口上。
        // 只信显式标记, 不用 isLoading(): 它在 did-finish-load 之后仍会返回 true 数百毫秒。
        if (!win.__hundunPageLoaded) {
          onLoad = () => {
            // did-finish-load 后还差一帧 paint, 再等一帧
            setTimeout(start, 30)
          }
          win.webContents.once('did-finish-load', onLoad)
        } else {
          start()
        }
      } catch (error) {
        report('plugin-reveal', error)
        try { win.setOpacity(1) } catch (_) {}
        try { win.show() } catch (_) {}
        resolve()
      }
    })
  }

  /**
   * 子窗口淡出 (决策80): ~180ms 过渡到透明。不依赖插件实现自己的蒙版。
   * @param {BrowserWindow} win
   * @returns {Promise<void>}
   */
  _fadeOutPluginWindow (win, slideTo = null) {
    return new Promise((resolve) => {
      if (!win || win.isDestroyed()) { resolve(); return }
      const total = 180
      const started = Date.now()
      const from = win.getBounds()
      const target = slideTo || null
      const tick = () => {
        if (win.isDestroyed()) { resolve(); return }
        const progress = Math.min(1, (Date.now() - started) / total)
        // ease-in: 关机感 —— 先慢后快
        const eased = Math.pow(progress, 2)
        try {
          win.setOpacity(1 - eased)
          if (target) {
            win.setBounds({
              x: Math.round(from.x + (target.x - from.x) * eased),
              y: Math.round(from.y + (target.y - from.y) * eased),
              width: from.width,
              height: from.height
            })
          }
        } catch (error) {
          console.warn('[PluginManager] fade-out unavailable:', error.message)
          resolve()
          return
        }
        if (progress < 1) {
          setTimeout(tick, 16)
        } else {
          resolve()
        }
      }
      tick()
    })
  }

  /**
   * 暂停插件（隐藏窗口）
   * @param {string} pluginId - 插件ID
   */
  suspendPlugin(pluginId) {
    const plugin = this.plugins.get(pluginId)
    const pluginWindow = this.windows.get(pluginId)
    
    if (plugin && plugin.state === PluginState.RUNNING && pluginWindow && !pluginWindow.isDestroyed()) {
      pluginWindow.hide()
      plugin.state = PluginState.SUSPENDED
      this.parkedPlugins.add(pluginId) // 挂起 = 停放, 不再算占用 (决策65)
      this._emit('plugin-suspended', { pluginId })
      console.log(`[PluginManager] Plugin suspended: ${pluginId}`)
      // 互斥(会话内): 隐藏后本会话无任何可见插件窗口, 恢复本会话母程序 (保证该会话始终有窗口在运行)
      this._recoverMainWindowIfIdle(this.pluginOwner.get(pluginId))
      this._broadcastPluginState()
    }
  }

  /**
   * 恢复插件（显示窗口）
   * @param {string} pluginId - 插件ID
   */
  resumePlugin(pluginId, options = {}) {
    const plugin = this.plugins.get(pluginId)
    const pluginWindow = this.windows.get(pluginId)
    const show = options.show !== false
    
    if (plugin && plugin.state === PluginState.SUSPENDED && pluginWindow && !pluginWindow.isDestroyed()) {
      this.parkedPlugins.delete(pluginId) // 重新出场 (决策65)
      if (show) {
        const owner = this.pluginOwner.get(pluginId)
        if (owner) owner.activePluginId = pluginId
        this._hideMainForPlugin(owner)
        this._resetPluginCrtState(pluginWindow)
        pluginWindow.show()
        // 重新应用置顶状态（show() 会重置 always-on-top）
        if (this.pluginPinStates.get(pluginId)) {
          pluginWindow.setAlwaysOnTop(true, 'screen-saver')
        }
        pluginWindow.focus()
      }
      plugin.state = PluginState.RUNNING
      this._emit('plugin-resumed', { pluginId })
      if (show) this._broadcastPluginState()
      console.log(`[PluginManager] Plugin resumed: ${pluginId}`)
    }
  }

  /**
   * 回收某个会话留下的「隐藏实例」(决策65)
   * 场景: A 返回母程序后实例只是被 hide, 仍占着 windows[pluginId];
   *       B 想启动同一插件时应接管, 而不是被一个看不见的窗口锁死。
   * 顺序: 先解绑再 close —— 旧窗口的 'closed' 回调靠 windows.get 是否等于自己来跳过清理,
   *       否则它会把接手者稍后写入的新窗口记录删掉。
   * @param {string} pluginId
   * @param {Object|null} ownerSession - 原归属会话
   */
  _discardHiddenInstance(pluginId, ownerSession = null) {
    const win = this.windows.get(pluginId)
    this.windows.delete(pluginId)
    this.pluginOwner.delete(pluginId)
    this.pluginMinimized.delete(pluginId)
    this.parkedPlugins.delete(pluginId)
    if (ownerSession && ownerSession.activePluginId === pluginId) {
      ownerSession.activePluginId = null
    }
    const plugin = this.plugins.get(pluginId)
    if (plugin) plugin.state = PluginState.UNLOADED
    if (win && !win.isDestroyed()) win.close()
    this._emit('plugin-closed', { pluginId })
    // 告知原会话: 这份实例已被别的窗口接手, 插槽里的卡带要收回去 (决策65)
    const ownerMain = ownerSession && ownerSession.main && !ownerSession.main.isDestroyed()
      ? ownerSession.main
      : null
    if (ownerMain) {
      ownerMain.webContents.send('plugin-reclaimed', { pluginId })
    }
    console.log(`[PluginManager] Hidden instance discarded: ${pluginId}`)
  }

  /**
   * 关闭插件
   * @param {string} pluginId - 插件ID
   */
  async closePlugin(pluginId) {
    const pluginWindow = this.windows.get(pluginId)
    const plugin = this.plugins.get(pluginId)
    const ownerSession = this.pluginOwner.get(pluginId) || null
    
    if (pluginWindow) {
      // 调用插件清理函数
      if (plugin && plugin.module && plugin.module.cleanup) {
        try {
          await plugin.module.cleanup()
        } catch (error) {
          console.error(`[PluginManager] Plugin cleanup error: ${pluginId}`, error)
        }
      }
      
      // 关闭窗口
      pluginWindow.close()
      
      // 更新状态
      if (plugin) {
        plugin.state = PluginState.UNLOADED
      }
      
      if (ownerSession && ownerSession.activePluginId === pluginId) {
        ownerSession.activePluginId = null
      }
      
      // 清理追踪的置顶状态
      this.pluginPinStates.delete(pluginId)
      
      this._emit('plugin-closed', { pluginId })
      console.log(`[PluginManager] Plugin closed: ${pluginId}`)
      this._broadcastPluginState()
    }
  }

  /**
   * 卸载插件（完全移除）
   * @param {string} pluginId - 插件ID
   */
  async unloadPlugin(pluginId) {
    // 先关闭
    await this.closePlugin(pluginId)
    
    // 调用 loader 卸载
    await this.loader.unloadPlugin(pluginId)
    
    // 从内存中移除
    this.plugins.delete(pluginId)
    
    this._emit('plugin-unloaded', { pluginId })
    console.log(`[PluginManager] Plugin unloaded: ${pluginId}`)
  }

  /**
   * 最小化插件窗口
   *
   * 决策52 原设计: 最小化后恢复母程序, 保证会话「不会两个都没了」。
   * 2026-12-09 按用户要求改为**不弹母程序** —— 子程序只缩到任务栏, 屏幕上不出现任何窗口;
   * 从任务栏点回来仍是该子程序 (restore/focus → _hideMainForPlugin 维持互斥)。
   * 母程序只在子程序**真正关闭**(closed) 或 returnToParent 时恢复。
   * @param {string} pluginId - 插件ID
   * @returns {boolean} 是否成功最小化
   */
  minimizePlugin(pluginId) {
    const pluginWindow = this.windows.get(pluginId)
    if (!pluginWindow || pluginWindow.isDestroyed()) return false
    // 打标记: Electron 的 isVisible() 在 minimize() 之后有状态延迟,
    // 不打标记会让「是否有可见窗口」误判 (母程序 show 拦截 / 镜像占用判定)
    this.pluginMinimized.set(pluginId, true)
    pluginWindow.minimize()
    return true
  }

  /**
   * 最大化/还原插件窗口
   * @param {string} pluginId - 插件ID
   */
  maximizePlugin(pluginId) {
    const pluginWindow = this.windows.get(pluginId)
    if (pluginWindow) {
      if (pluginWindow.isMaximized()) {
        pluginWindow.unmaximize()
      } else {
        pluginWindow.maximize()
      }
    }
  }

  /**
   * 设置插件窗口置顶
   * @param {string} pluginId - 插件ID
   * @param {boolean} flag - 是否置顶
   * @param {BrowserWindow|null} [senderWindow] - 发起请求的窗口 (独立文件窗口用)
   */
  setAlwaysOnTop(pluginId, flag, senderWindow = null) {
    if (senderWindow && this.standaloneFileWindows.has(senderWindow)) {
      senderWindow.setAlwaysOnTop(flag, 'screen-saver')
      return true
    }
    const pluginWindow = this.windows.get(pluginId)
    if (pluginWindow && !pluginWindow.isDestroyed()) {
      pluginWindow.setAlwaysOnTop(flag, 'screen-saver')
      // 追踪置顶状态（show() 会重置 always-on-top，需要独立记录）
      this.pluginPinStates.set(pluginId, flag)
      return true
    }
    return false
  }

  /**
   * 发送消息到插件
   * @param {string} pluginId - 目标插件ID
   * @param {Object} message - 消息内容
   */
  sendMessageToPlugin(pluginId, message) {
    const pluginWindow = this.windows.get(pluginId)
    if (pluginWindow && !pluginWindow.isDestroyed()) {
      pluginWindow.webContents.send('plugin:message', message)
      return true
    }
    return false
  }

  /**
   * 广播消息给所有运行中的插件
   * @param {Object} message - 消息内容
   */
  broadcastMessage(message) {
    for (const [pluginId, pluginWindow] of this.windows) {
      if (pluginWindow && !pluginWindow.isDestroyed()) {
        pluginWindow.webContents.send('plugin:broadcast', message)
      }
    }
    return true
  }

  /**
   * 执行插件命令
   * @param {string} pluginId - 插件ID
   * @param {string} command - 命令名
   * @param {...any} args - 参数
   */
  executePluginCommand(pluginId, command, ...args) {
    const pluginWindow = this.windows.get(pluginId)
    if (pluginWindow && !pluginWindow.isDestroyed()) {
      pluginWindow.webContents.send('plugin:execute', command, ...args)
    }
  }

  /**
   * 检查插件权限
   * @param {string} pluginId - 插件ID
   * @param {string} permission - 权限名
   * @returns {boolean}
   */
  checkPermission(pluginId, permission) {
    const plugin = this.plugins.get(pluginId)
    if (!plugin || !plugin.manifest) {
      return false
    }
    
    const permissions = plugin.manifest.permissions || []
    
    if (permissions.includes('*')) {
      return true
    }
    
    return permissions.includes(permission)
  }

  /**
   * 获取插件窗口
   * @param {string} pluginId - 插件ID
   * @returns {BrowserWindow|null}
   */
  getPluginWindow(pluginId) {
    return this.windows.get(pluginId) || null
  }

  /**
   * 检查插件是否正在运行
   * @param {string} pluginId - 插件ID
   * @returns {boolean}
   */
  isPluginRunning(pluginId) {
    const plugin = this.plugins.get(pluginId)
    return plugin && plugin.state === PluginState.RUNNING
  }

  /**
   * 获取所有运行中的插件ID
   * @returns {string[]}
   */
  getRunningPlugins() {
    const running = []
    for (const [pluginId, plugin] of this.plugins) {
      if (plugin.state === PluginState.RUNNING) {
        running.push(pluginId)
      }
    }
    return running
  }

  /**
   * 获取当前活动插件ID (缺省主会话)
   * @param {Object|null} session - 会话 (缺省 = 主会话)
   * @returns {string|null}
   */
  getActivePluginId(session = null) {
    const s = session || this.primarySession
    return s ? s.activePluginId : null
  }

  /**
   * 获取当前可见的插件窗口列表
   * @param {Object|null} session - 限定会话 (缺省 = 全部会话)
   * @returns {BrowserWindow[]}
   */
  getVisiblePluginWindows(session = null) {
    const visible = []
    for (const [pluginId, win] of this.windows) {
      if (this.pluginMinimized.get(pluginId)) continue // 已最小化: 视为不可见 (决策52)
      if (!win || win.isDestroyed() || !win.isVisible()) continue
      if (session && this.pluginOwner.get(pluginId) !== session) continue
      visible.push(win)
    }
    return visible
  }

  /**
   * 是否存在可见的插件窗口 (会话内互斥不变式的判定依据)
   * @param {Object|null} session - 限定会话 (缺省 = 全部会话)
   * @returns {boolean}
   */
  hasVisiblePluginWindow(session = null) {
    return this.getVisiblePluginWindows(session).length > 0
  }

  /**
   * 显示插件窗口前隐藏本会话母程序 (互斥: 先藏母, 再显子, 避免任何重叠窗口)
   * 同时保存该会话母窗口置顶状态供 returnToParent/_recover 恢复
   * @param {Object|null} session - 会话 (缺省 = 主会话)
   */
  _hideMainForPlugin(session = null) {
    const s = session || this.primarySession
    if (!s || !s.main || s.main.isDestroyed()) return
    if (s.main.isVisible()) {
      s.pinnedMain = s.main.isAlwaysOnTop()
      s.main.hide()
    }
  }

  /**
   * 隐藏某会话的所有插件窗口 (返回母程序 / 启动新插件时保证该会话只留一个可见窗口)
   * @param {Object|null} session - 会话 (缺省 = 全部会话, 兼容旧语义)
   * @param {string} [exceptPluginId] - 保留显示的插件
   */
  _hideAllPluginWindows(session = null, exceptPluginId = null) {
    for (const [pluginId, win] of this.windows) {
      if (pluginId === exceptPluginId) continue
      if (session && this.pluginOwner.get(pluginId) !== session) continue
      if (win && !win.isDestroyed() && win.isVisible()) win.hide()
    }
  }

  /**
   * 插件窗口消失后的本会话母程序恢复 (互斥的另一半: 保证该会话始终有一个窗口在运行)
   * @param {Object|null} session - 会话; 为空(会话已注销)则跳过
   * @param {string} [reason] - 恢复原因 (仅日志)
   */
  _recoverMainWindowIfIdle(session = null, reason = 'plugin gone') {
    if (!session || !session.main || session.main.isDestroyed()) return
    if (this.hasVisiblePluginWindow(session)) return
    if (session.main.isVisible()) return
    console.log(`[PluginManager] Restoring main window (${session.label}): ${reason}`)
    session.main.show()
    // show() 会重置 always-on-top, 按保存的置顶状态恢复
    if (session.pinnedMain) {
      session.main.setAlwaysOnTop(true, 'screen-saver')
    }
    // 子窗口被直接关闭 (非 returnToParent) 时母窗口可能仍停在 crt-off 亮线态,
    // 必须补发 transition:exit 让渲染层复位并播放开机动画。
    try {
      if (session.main.webContents && !session.main.webContents.isDestroyed()) {
        session.main.webContents.send('transition:exit')
      }
    } catch (_) {}
  }

  /**
   * 辅助方法: 睡眠
   */
  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * 事件监听
   * @param {string} event - 事件名
   * @param {Function} callback - 回调函数
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, [])
    }
    this.listeners.get(event).push(callback)
  }

  /**
   * 移除事件监听
   * @param {string} event - 事件名
   * @param {Function} callback - 回调函数
   */
  off(event, callback) {
    const listeners = this.listeners.get(event)
    if (listeners) {
      const index = listeners.indexOf(callback)
      if (index > -1) {
        listeners.splice(index, 1)
      }
    }
  }

  /**
   * 触发事件
   * @param {string} event - 事件名
   * @param {Object} data - 事件数据
   */
  _emit(event, data) {
    const listeners = this.listeners.get(event)
    if (listeners) {
      for (const callback of listeners) {
        try {
          callback(data)
        } catch (error) {
          console.error(`[PluginManager] Event listener error: ${event}`, error)
        }
      }
    }
  }

  /**
   * 清理所有插件（应用退出时调用）
   */
  async cleanup() {
    console.log('[PluginManager] Cleaning up all plugins...')

    for (const win of [...this.standaloneFileWindows.keys()]) {
      if (win && !win.isDestroyed()) win.close()
    }
    this.standaloneFileWindows.clear()
    
    for (const [pluginId, plugin] of this.plugins) {
      if (plugin.state === PluginState.RUNNING) {
        await this.closePlugin(pluginId)
      }
    }
    
    this.plugins.clear()
    this.windows.clear()
    
    // 保存数据库
    this.database.flush()
    
    console.log('[PluginManager] Cleanup complete')
  }
}

module.exports = { PluginManager, PluginState }
