/**
 * HundunDesktop - 插件预加载脚本
 * 
 * 在每个插件的 BrowserWindow 中运行
 * 为插件提供安全的 API 接口
 * 
 * 注意：contextIsolation: false，直接挂载到 window 上
 */

const { ipcRenderer } = require('electron')

// ========== 系统「打开方式」(决策77 / 决策80) ==========
// 宿主在创建插件窗口时用 additionalArguments 传入待打开文件的**绝对路径**,
// 插件在自己的 init 里用 hundun.openFile.getInitialPath() 同步取到;
// 若窗口已在运行, 宿主改发 'plugin:open-file' 事件 (见 hundun.openFile.onOpen)。
// 文件留在原位置 (不搬进数据目录): 插件通过 hundun.openFile.read / write 原位读写,
// 用户按 ✕ / Esc 退出时由主进程结束整个进程 (文件模式)。
// 两个入口都不需要插件知道自己是怎么被唤起的, 照常处理"打开某个文件"即可。
const OPEN_FILE_ARG_PREFIX = '--hundun-open-file='
const initialOpenPath = (() => {
  const arg = (process.argv || []).find(
    (item) => typeof item === 'string' && item.startsWith(OPEN_FILE_ARG_PREFIX)
  )
  if (!arg) return null
  try {
    return decodeURIComponent(arg.slice(OPEN_FILE_ARG_PREFIX.length)) || null
  } catch (_) {
    return null
  }
})()
const THEME_ARG_PREFIX = '--hundun-theme='
const initialTheme = (() => {
  const arg = (process.argv || []).find(
    (item) => typeof item === 'string' && item.startsWith(THEME_ARG_PREFIX)
  )
  if (!arg) return null
  const value = arg.slice(THEME_ARG_PREFIX.length)
  return value === 'light' || value === 'dark' ? value : null
})()

// 暴露插件 API 给插件窗口
window.hundun = {
  // ========== 插件信息 ==========
  pluginId: null, // 会在窗口加载后注入
  manifest: null, // 会在窗口加载后注入

  // ========== 数据存储 API ==========
  storage: {
    get: async (key, defaultValue = null) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:getData', pluginId, key, defaultValue)
    },
    set: async (key, value) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:setData', pluginId, key, value)
    },
    remove: async (key) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:removeData', pluginId, key)
    },
    getAll: async () => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:getAllData', pluginId)
    }
  },

  // ========== 通信 API ==========
  messaging: {
    sendTo: async (targetPluginId, message) => {
      return await ipcRenderer.invoke('plugin:sendMessage', targetPluginId, message)
    },
    broadcast: async (message) => {
      return await ipcRenderer.invoke('plugin:broadcast', message)
    },
    onMessage: (callback) => {
      const handler = (event, message) => callback(message)
      ipcRenderer.on('plugin:message', handler)
      return () => ipcRenderer.removeListener('plugin:message', handler)
    },
    onBroadcast: (callback) => {
      const handler = (event, message) => callback(message)
      ipcRenderer.on('plugin:broadcast', handler)
      return () => ipcRenderer.removeListener('plugin:broadcast', handler)
    }
  },

  // ========== 插件信息 API ==========
  info: {
    getSelf: async () => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:getInfo', pluginId)
    },
    getInstalled: async () => {
      return await ipcRenderer.invoke('plugin:getInstalled')
    }
  },

  // ========== 窗口控制 API ==========
  window: {
    minimize: async () => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:minimize', pluginId)
    },
    maximize: async () => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:maximize', pluginId)
    },
    close: async () => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:close', pluginId)
    },
    setTitle: (title) => {
      document.title = title
    },
    setAlwaysOnTop: async (flag) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:setAlwaysOnTop', pluginId, flag)
    }
  },

  // ========== 权限 API ==========
  permissions: {
    check: async (permission) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('plugin:requestPermission', pluginId, permission)
    }
  },

  // ========== 音效设置 API ==========
  // 数据源: 主进程内存镜像 (src/main/sound-settings.js), 由母程序 renderer 推送。
  // 插件直放音效必须按此设置播放 (音量滑块 + 静音开关), 不得硬编码音量。
  sound: {
    _settings: (() => {
      const fallback = { soundEnabled: true, volume: 50 }
      try {
        const s = ipcRenderer.sendSync('sound:get-sync')
        if (s && typeof s === 'object') return s
      } catch (e) {
        // 主进程未注册该通道时退回默认值
      }
      return fallback
    })(),
    // 同步获取当前音效设置 {soundEnabled, volume(0-100)}
    getSettings() {
      return { ...this._settings }
    },
    // 订阅设置变更 (设置页修改音量/静音后主进程广播), 返回取消订阅函数
    onSettingsChanged(callback) {
      const handler = (event, settings) => {
        this._settings = { ...this._settings, ...settings }
        callback(this.getSettings())
      }
      ipcRenderer.on('sound:settings-changed', handler)
      return () => ipcRenderer.removeListener('sound:settings-changed', handler)
    }
  },

  // ========== 宿主 API ==========
  host: {
    // 宿主在创建窗口时同步传入的母程序主题基底 ('dark' | 'light' | null)
    initialTheme,
    returnToParent: async () => {
      return await ipcRenderer.invoke('plugin-manager:returnToParent')
    },
    getTheme: async () => {
      return new Promise((resolve) => {
        ipcRenderer.once('theme:get-response', (event, theme) => {
          resolve(theme)
        })
        ipcRenderer.send('theme:get-request')
      })
    },
    onThemeChange: (callback) => {
      const handler = (event, theme) => callback(theme)
      ipcRenderer.on('theme-changed', handler)
      return () => ipcRenderer.removeListener('theme-changed', handler)
    },
    playSound: async (soundName) => {
      return await ipcRenderer.invoke('plugin:playSound', soundName)
    },
    notify: (message, type = 'info') => {
      ipcRenderer.send('plugin:notify', { message, type })
    },
    setEditing: async (active) => {
      return await ipcRenderer.invoke('plugin:setEditing', !!active)
    },
    onSyncPrepare: (callback) => {
      const handler = async (_event, requestId) => {
        let result = { ok: true }
        try {
          if (typeof callback === 'function') {
            const value = await callback()
            if (value && typeof value === 'object') result = value
          }
        } catch (error) {
          result = { ok: false, message: error && error.message ? error.message : String(error) }
        }
        ipcRenderer.send('plugin:sync-prepare-result', requestId, result)
      }
      ipcRenderer.on('plugin:sync-prepare', handler)
      return () => ipcRenderer.removeListener('plugin:sync-prepare', handler)
    },
    onSyncRefresh: callback => {
      ipcRenderer.on('plugin:sync-refresh', () => callback())
    }
  },

  // ========== 文件系统 API (FastTXT 等插件使用) ==========
  fs: {
    /**
     * 获取插件数据目录的基础路径（userData 下的可写目录，不写 asar）
     * 开发: <项目根>\user-data\plugins\<pluginId>\file
     * 打包 (决策63): Linux ~/.config/hundundesktop、Windows %APPDATA%\hundundesktop、
     *               显式便携 (--portable) 时才是 <exe目录>\user-data
     * @returns {Promise<string>} 数据根目录绝对路径
     */
    getBasePath: async () => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:getBasePath', pluginId)
    },

    /**
     * 列出目录中的文件和子目录
     * @param {string} dirPath - 相对于 base 的路径，或空字符串表示根目录
     * @param {{metadata?: boolean}} options - false 时只列名称和类型
     * @returns {Promise<Array>} [{name, isDirectory, mtime, size}]
     */
    readDir: async (dirPath = '', options) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:readDir', pluginId, dirPath, options)
    },

    /**
     * 读取文件内容
     * @param {string} filePath - 相对于 base 的路径
     * @returns {Promise<string|null>} 文件内容，失败返回 null
     */
    readFile: async (filePath) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:readFile', pluginId, filePath)
    },

    /**
     * 写入文件内容（不存在则创建）
     * @param {string} filePath - 相对于 base 的路径
     * @param {string} content - 文件内容
     * @returns {Promise<boolean>}
     */
    writeFile: async (filePath, content) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:writeFile', pluginId, filePath, content)
    },

    /**
     * 删除文件
     * @param {string} filePath - 相对于 base 的路径
     * @returns {Promise<boolean>}
     */
    deleteFile: async (filePath) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:deleteFile', pluginId, filePath)
    },

    /**
     * 创建目录（递归创建）
     * @param {string} dirPath - 相对于 base 的路径
     * @returns {Promise<boolean>}
     */
    mkdir: async (dirPath) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:mkdir', pluginId, dirPath)
    },

    /**
     * 重命名/移动文件
     * @param {string} oldPath - 旧路径
     * @param {string} newPath - 新路径
     * @returns {Promise<boolean>}
     */
    rename: async (oldPath, newPath) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:rename', pluginId, oldPath, newPath)
    },

    /**
     * 检查文件/目录是否存在
     * @param {string} filePath - 相对于 base 的路径
     * @returns {Promise<boolean>}
     */
    exists: async (filePath) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:exists', pluginId, filePath)
    },

    /**
     * 获取文件信息
     * @param {string} filePath - 相对于 base 的路径
     * @returns {Promise<Object|null>} {size, mtime, isDirectory}
     */
    stat: async (filePath) => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:stat', pluginId, filePath)
    },

    /**
     * 用系统文件管理器打开当前目录
     */
    openInExplorer: async () => {
      const pluginId = window.__PLUGIN_ID__
      return await ipcRenderer.invoke('fasttxt:openInExplorer', pluginId)
    }
  },

  // ========== Music 插件 API (文件选择 / 导入 / 目录扫描) ==========
  music: {
    /**
     * 系统对话框选择音频文件 (多选)
     * @returns {Promise<string[]|null>} 绝对路径数组, 取消返回 null
     */
    pickAudio: async () => {
      return await ipcRenderer.invoke('music:pickAudio')
    },

    /**
     * 系统对话框选择文件夹
     * @returns {Promise<string|null>} 文件夹绝对路径, 取消返回 null
     */
    pickFolder: async () => {
      return await ipcRenderer.invoke('music:pickFolder')
    },

    /**
     * 递归扫描文件夹中的音频文件
     * @param {string} folderPath - 文件夹绝对路径
     * @returns {Promise<string[]>} 音频文件绝对路径数组
     */
    scanFolder: async (folderPath) => {
      return await ipcRenderer.invoke('music:scanFolder', folderPath)
    },

    /**
     * 导入音频文件 (移动语义: 复制到插件 user-data 目录后删除源文件)
     * @param {string} srcPath - 源文件绝对路径
     * @returns {Promise<{ok: boolean, name?: string, error?: string}>}
     */
    importFile: async (srcPath) => {
      return await ipcRenderer.invoke('music:importFile', srcPath)
    }
  },

  fastImage: {
    library: () => ipcRenderer.invoke('fast-image:library'),
    recent: () => ipcRenderer.invoke('fast-image:recent'),
    openRecent: (id) => ipcRenderer.invoke('fast-image:open-recent', id),
    open: (filePath) => ipcRenderer.invoke('fast-image:open', filePath),
    pick: () => ipcRenderer.invoke('fast-image:pick'),
    rename: (oldName, newName) => ipcRenderer.invoke('fast-image:rename', oldName, newName),
    trash: (name) => ipcRenderer.invoke('fast-image:trash', name),
    restore: (name) => ipcRenderer.invoke('fast-image:restore', name),
    shred: (name) => ipcRenderer.invoke('fast-image:shred', name),
    shredAll: () => ipcRenderer.invoke('fast-image:shred-all'),
    reorder: (view, names) => ipcRenderer.invoke('fast-image:reorder', view, names),
    openFolder: () => ipcRenderer.invoke('fast-image:open-folder'),
    stage: (id, revision, history) => ipcRenderer.invoke('fast-image:stage', id, revision, history),
    bookmarks: (id, entries) => ipcRenderer.invoke('fast-image:bookmarks', id, entries),
    write: (id, revision, bytes, live) => ipcRenderer.invoke('fast-image:write', id, revision, bytes, live),
    saveDiagnostic: (id, code) => ipcRenderer.invoke('fast-image:save-diagnostic', id, code),
    assetAdd: (bytes) => ipcRenderer.invoke('fast-image:asset-add', bytes),
    assetRead: (id) => ipcRenderer.invoke('fast-image:asset-read', id),
    close: (id) => ipcRenderer.invoke('fast-image:close', id),
    closeWindow: () => ipcRenderer.invoke('fast-image:close-window'),
    onCloseRequest: (callback) => ipcRenderer.on('fast-image:close-request', () => callback()),
    pdfAssets: () => ipcRenderer.invoke('fast-image:pdf-assets')
  },

  // ========== 通用文件导入 API (决策58: 与 music API 同构) ==========
  // FastTXT / FastCmd 的外部文件拖入统一走主进程白名单 IPC, 插件身份由主进程反查。
  imports: {
    /**
     * 递归扫描文件夹, 只返回当前插件允许导入的文件绝对路径
     * @param {string} folderPath - 文件夹绝对路径
     * @returns {Promise<string[]>}
     */
    scanFolder: async (folderPath) => {
      return await ipcRenderer.invoke('files:scanFolder', folderPath)
    },

    /**
     * 导入文件 (移动语义: 复制原始字节到插件数据目录后删除源文件)
     * @param {string} srcPath - 源文件绝对路径
     * @param {string} [targetDir] - 相对插件数据目录的子目录 (FastTXT 文件夹视图), 缺省为根
     * @returns {Promise<{ok: boolean, name?: string, relPath?: string, sourceRetained?: boolean, error?: string}>}
     */
    importFile: async (srcPath, targetDir = '') => {
      return await ipcRenderer.invoke('files:importFile', srcPath, targetDir)
    }
  },

  // ========== 系统「打开方式」(决策77 / 决策80) ==========
  // 用户在操作系统里选择「用 HundunDesktop 打开 <文件>」时, 宿主把文件的**绝对路径**交过来。
  // 文件留在原位置: read / write 走主进程的受限通道 (只允许访问宿主授权的那个文件),
  // 插件不需要 (也不能) 用通用 fs API 访问外部路径。
  openFile: {
    /**
     * 启动时带过来的待打开文件绝对路径
     * @returns {string|null} 没有则 null
     */
    getInitialPath: () => initialOpenPath,

    /**
     * 是否处于「文件模式」—— 宿主以某个文件启动且没有母窗口 (决策80)。
     * 文件模式下按 ✕ / Esc 退出 = 保存 + 关闭子程序 + 结束进程, 不回母程序。
     * @returns {boolean}
     */
    isFileMode: () => !!initialOpenPath,

    /**
     * 读取外部文件 (宿主授权路径)
     * @param {string} absolutePath
     * @returns {Promise<string|null>} 内容; 失败返回 null
     */
    read: async (absolutePath) => {
      return await ipcRenderer.invoke('plugin:openFile.read', absolutePath)
    },

    /**
     * 写入外部文件 (宿主授权路径, 原子写)
     * @param {string} absolutePath
     * @param {string} content
     * @returns {Promise<boolean>}
     */
    write: async (absolutePath, content) => {
      return await ipcRenderer.invoke('plugin:openFile.write', absolutePath, content)
    },

    /**
     * 文件模式退出: 通知主进程「可以关闭了」(插件已自行保存完毕)
     * 普通模式下等价于 returnToParent。
     */
    exitFileMode: async () => {
      return await ipcRenderer.invoke('plugin:openFile.exit')
    },

    /**
     * 订阅「再打开一个文件」事件 —— 窗口已经开着、用户又从系统里打开另一个文件时触发。
     * @param {(payload: {filePath: string}) => void} callback
     * @returns {() => void} 取消订阅
     */
    onOpen: (callback) => {
      const handler = (event, payload) => {
        if (callback) callback(payload && typeof payload === 'object' ? payload : {})
      }
      ipcRenderer.on('plugin:open-file', handler)
      return () => ipcRenderer.removeListener('plugin:open-file', handler)
    }
  },

  // ========== 事件系统 ==========
  events: {
    onExecute: (callback) => {
      const handler = (event, command, ...args) => callback(command, ...args)
      ipcRenderer.on('plugin:execute', handler)
      return () => ipcRenderer.removeListener('plugin:execute', handler)
    }
  }
}

// 注入插件信息（会在窗口 did-finish-load 后被 executeJavaScript 覆盖）
window.__PLUGIN_ID__ = null
window.__PLUGIN_MANIFEST__ = null
