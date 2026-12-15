/**
 * HundunDesktop - 系统「打开方式」集成 (决策77, 决策80 重构)
 *
 * 场景: 用户在系统里把 HundunDesktop 设为 .txt / .md 的默认应用, 或在「打开方式」
 *       里选中它。此时启动参数里带着文件路径, 程序进入**文件模式**:
 *   - 冷启动时不创建母程序窗口, 只运行能处理该文件的子程序
 *   - 文件留在原位置, 不搬进数据目录, 不再询问「移动 / 复制」(决策77 的做法, 已废弃)
 *   - 用户按 ✕ / Esc 退出时, 子程序把修改写回原文件, 然后整个进程退出
 *
 * 本模块只做决策, 不碰 BrowserWindow / IPC:
 *   - 依赖全部由 deps 注入 (弹窗、清单来源、启动动作), 因此可以纯 Node 单测
 *     (scripts/test-open-with.js 用假 dialog + 临时目录跑全部分支)
 *
 * 流程:
 *   1. 参数 → 真实文件路径 (兼容 file:// URI, 因为 .desktop 的 Exec 用 %U)
 *   2. 按扩展名遍历子程序 manifest 的 fileTypes, 筛出候选
 *       0 个 → 提示不支持 (并列出当前能打开的类型)
 *       1 个 → 直接用, 跳过选择
 *       多个 → 弹窗让用户选
 *   3. 把**绝对路径**交给子程序 (原位打开, 不搬文件)
 */

const fs = require('fs')
const path = require('path')
const { fileURLToPath } = require('url')

// 宿主 → 插件窗口的启动参数前缀 (追加到 webPreferences.additionalArguments)
// 与 src/main/plugin-preload.js 里解析的那一份必须一致
const OPEN_FILE_ARG_PREFIX = '--hundun-open-file='

// 判断「是不是同一份文件」时的内存上限: 超过就只比大小 + 修改时间, 避免把大文件读进内存
const SAME_CONTENT_LIMIT = 16 * 1024 * 1024

// ========== 文案 (主进程没有 i18n 运行时, 这里自带 zh/en 两份) ==========
const MESSAGES = {
  zh: {
    ok: '知道了',
    cancel: '取消',
    missing: (p) => `文件不存在或已被移动：\n${p}`,
    notFile: (p) => `这不是一个文件：\n${p}`,
    unsupported: (ext, types) => `${ext ? ext + ' 类型的' : '这类'}文件，目前没有子程序能打开。` +
      (types ? `\n\n现在能打开的类型：${types}` : ''),
    chooseTitle: (name) => `用哪个子程序打开「${name}」？`,
    chooseDetail: (count) => `有 ${count} 个子程序支持这种文件，选一个：`,
    launchFailed: (err) => `打开子程序失败：${err}`
  },
  en: {
    ok: 'OK',
    cancel: 'Cancel',
    missing: (p) => `File not found or already moved:\n${p}`,
    notFile: (p) => `This is not a file:\n${p}`,
    unsupported: (ext, types) => `${ext ? ext + ' files' : 'This kind of file'} cannot be opened by any sub-program yet.` +
      (types ? `\n\nSupported types: ${types}` : ''),
    chooseTitle: (name) => `Open "${name}" with which sub-program?`,
    chooseDetail: (count) => `${count} sub-programs can open this file. Pick one:`,
    launchFailed: (err) => `Failed to open the sub-program: ${err}`
  }
}

function getMessages (locale) {
  return MESSAGES[locale] || MESSAGES.zh
}

// ========== 参数 → 路径 ==========

function isFileUrl (value) {
  return /^file:\/\//i.test(String(value || ''))
}

/**
 * 把一个启动参数转成绝对路径。
 * - file:///home/a/b.md (Linux .desktop 的 %U 就长这样) → /home/a/b.md
 * - ./notes.md (相对 cwd) → 绝对路径
 * - 其它无法解析的返回 null
 */
function argToPath (raw, cwd) {
  const value = String(raw == null ? '' : raw)
  if (!value) return null
  if (isFileUrl(value)) {
    try {
      return fileURLToPath(value)
    } catch (_) {
      return null
    }
  }
  if (value.startsWith('-')) return null
  try {
    return path.isAbsolute(value) ? path.normalize(value) : path.resolve(cwd || process.cwd(), value)
  } catch (_) {
    return null
  }
}

function defaultIsFile (target) {
  try {
    return fs.statSync(target).isFile()
  } catch (_) {
    return false
  }
}

/**
 * 从 argv 里挑出「要用本程序打开的文件」。
 *
 * argv 布局:
 *   打包态 [exe, file...]                  → 从索引 1 开始找
 *   开发态 [electron, appPath, file...]    → 从索引 2 开始找 (argv[1] 是 ".", 不是文件)
 * Chromium/Electron 自己的开关 (--no-sandbox 等) 一律跳过;
 * 第一段真正存在的普通文件即目标 —— 和文件管理器"打开方式"的语义对齐。
 *
 * @param {string[]} argv
 * @param {{isPackaged?: boolean, cwd?: string, isFile?: (p: string) => boolean}} [options]
 * @returns {string|null} 绝对路径
 */
function pickFileFromArgv (argv, options = {}) {
  const args = Array.isArray(argv) ? argv : []
  const start = options.isPackaged === false ? 2 : 1
  const cwd = options.cwd || process.cwd()
  const isFile = typeof options.isFile === 'function' ? options.isFile : defaultIsFile
  for (let i = start; i < args.length; i++) {
    const raw = args[i]
    if (typeof raw !== 'string' || !raw) continue
    if (!isFileUrl(raw) && raw.startsWith('-')) continue
    const target = argToPath(raw, cwd)
    if (target && isFile(target)) return target
  }
  return null
}

// ========== 扩展名 → 候选子程序 ==========

/** manifest.fileTypes 归一化成 ['.md', '.txt'] (容忍写 'md' / ' .MD ' / 非字符串) */
function normalizeExtList (value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    let ext = item.trim().toLowerCase()
    if (!ext) continue
    if (!ext.startsWith('.')) ext = '.' + ext
    if (!/^\.[a-z0-9_-]+$/.test(ext)) continue
    if (!out.includes(ext)) out.push(ext)
  }
  return out
}

function platformAllowed (manifest, platform) {
  if (!manifest) return false
  const list = manifest.platforms
  if (Array.isArray(list) && list.length && platform && !list.includes(platform)) return false
  return true
}

/** 该子程序能不能打开这个扩展名 */
function pluginSupportsExt (manifest, ext, platform) {
  if (!manifest || !manifest.id || !ext) return false
  if (!platformAllowed(manifest, platform)) return false
  return normalizeExtList(manifest.fileTypes).includes(ext)
}

/** 按扩展名筛候选子程序 (顺序沿用清单顺序, 决定"唯一候选"时无需再排序) */
function pickCandidates (filePath, manifests, platform) {
  const ext = path.extname(String(filePath || '')).toLowerCase()
  if (!ext) return []
  return (Array.isArray(manifests) ? manifests : [])
    .filter((m) => pluginSupportsExt(m, ext, platform))
}

/** 当前平台所有子程序声明可打开的类型 (不支持时用来提示用户) */
function supportedExtList (manifests, platform) {
  const out = []
  for (const manifest of Array.isArray(manifests) ? manifests : []) {
    if (!platformAllowed(manifest, platform)) continue
    for (const ext of normalizeExtList(manifest.fileTypes)) {
      if (!out.includes(ext)) out.push(ext)
    }
  }
  return out
}

// ========== 弹窗适配器 (Electron dialog 由外部注入) ==========

/**
 * 把 electron 的 dialog 包成「语义化问答」, 文案随当前语言。
 * 测试里换成同形状的假对象即可覆盖所有交互分支。
 */
function createDialogAdapter (options = {}) {
  const { dialog, getParent, getLocale } = options
  const messages = () => getMessages(typeof getLocale === 'function' ? getLocale() : 'zh')

  const show = async (opts) => {
    if (!dialog || typeof dialog.showMessageBox !== 'function') {
      throw new Error('dialog 不可用')
    }
    const parent = typeof getParent === 'function' ? getParent() : null
    // 母窗口没显示时不要挂成它的子窗口 (Linux 下隐藏父窗口的模态框会不出现)
    if (parent && !parent.isDestroyed() && parent.isVisible()) {
      return dialog.showMessageBox(parent, opts)
    }
    return dialog.showMessageBox(opts)
  }

  return {
    async notifyMissing (filePath) {
      await show({ type: 'warning', buttons: [messages().ok], defaultId: 0, noLink: true, message: messages().missing(filePath) })
    },
    async notifyNotFile (filePath) {
      await show({ type: 'warning', buttons: [messages().ok], defaultId: 0, noLink: true, message: messages().notFile(filePath) })
    },
    async notifyUnsupported (ext, supportedExts) {
      const types = (supportedExts || []).join('  ')
      await show({ type: 'info', buttons: [messages().ok], defaultId: 0, noLink: true, message: messages().unsupported(ext, types) })
    },
    /**
     * 多候选时让用户选一个
     * @returns {Promise<string|null>} pluginId; 取消返回 null
     */
    async choosePlugin ({ fileName, candidates }) {
      const list = Array.isArray(candidates) ? candidates : []
      if (!list.length) return null
      const buttons = list.map((c) => c.name || c.id)
      buttons.push(messages().cancel)
      const cancelId = buttons.length - 1
      const result = await show({
        type: 'question',
        buttons,
        defaultId: 0,
        cancelId,
        noLink: true,
        message: messages().chooseTitle(fileName),
        detail: messages().chooseDetail(list.length)
      })
      const index = result && Number.isInteger(result.response) ? result.response : cancelId
      if (index < 0 || index >= list.length) return null
      return list[index].id
    },
    async notifyLaunchFailed (error) {
      await show({ type: 'error', buttons: [messages().ok], defaultId: 0, noLink: true, message: messages().launchFailed(error) })
    }
  }
}

// ========== 主流程 ==========

/**
 * 处理一次「用 HundunDesktop 打开这个文件」的请求。
 *
 * @param {string} rawPath 启动参数里的文件 (绝对路径或 file:// URI)
 * @param {Object} deps
 * @param {() => Promise<Array>} deps.getManifests   全部子程序 manifest 清单
 * @param {(pluginId: string, absolutePath: string) => Promise<void>} deps.launch 打开子程序并带上文件; 失败请 throw
 * @param {Object} deps.dialog  createDialogAdapter() 的产物 (或测试替身)
 * @param {string} [deps.platform] 默认 process.platform
 * @returns {Promise<{ok: boolean, reason?: string, pluginId?: string, filePath?: string, ext?: string}>}
 */
async function handleOpenFile (rawPath, deps = {}) {
  const { dialog } = deps
  const platform = deps.platform || process.platform

  const target = argToPath(rawPath)
  if (!target) return { ok: false, reason: 'bad-path' }

  let stat = null
  try {
    stat = fs.statSync(target)
  } catch (_) {
    stat = null
  }
  if (!stat) {
    await dialog.notifyMissing(target)
    return { ok: false, reason: 'missing' }
  }
  if (!stat.isFile()) {
    await dialog.notifyNotFile(target)
    return { ok: false, reason: 'not-file' }
  }

  const manifests = await deps.getManifests()
  const ext = path.extname(target).toLowerCase()
  const fileName = path.basename(target)

  const candidates = pickCandidates(target, manifests, platform)
  if (candidates.length === 0) {
    await dialog.notifyUnsupported(ext, supportedExtList(manifests, platform))
    return { ok: false, reason: 'unsupported', ext }
  }

  let chosen = candidates[0]
  if (candidates.length > 1) {
    const pickedId = await dialog.choosePlugin({
      fileName,
      candidates: candidates.map((c) => ({ id: c.id, name: c.name || c.id }))
    })
    if (!pickedId) return { ok: false, reason: 'cancelled' }
    chosen = candidates.find((c) => c.id === pickedId) || null
    if (!chosen) return { ok: false, reason: 'cancelled' }
  }

  try {
    await deps.launch(chosen.id, target)
  } catch (error) {
    await dialog.notifyLaunchFailed(error && error.message ? error.message : String(error))
    return { ok: false, reason: 'launch-failed' }
  }

  return { ok: true, pluginId: chosen.id, filePath: target }
}

/** 生产环境用: 把 deps 固化成 {open} 服务 */
function createOpenWithService (deps) {
  return {
    open: (filePath) => handleOpenFile(filePath, deps)
  }
}

module.exports = {
  OPEN_FILE_ARG_PREFIX,
  MESSAGES,
  getMessages,
  argToPath,
  pickFileFromArgv,
  normalizeExtList,
  pluginSupportsExt,
  pickCandidates,
  supportedExtList,
  createDialogAdapter,
  handleOpenFile,
  createOpenWithService
}
