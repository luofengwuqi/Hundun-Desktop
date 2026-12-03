/**
 * HundunDesktop - 系统「打开方式」集成 (决策77)
 *
 * 场景: 用户在系统「打开方式 / Open with」里选了 HundunDesktop, 或在文件管理器里
 *       把某个文件拖到 HundunDesktop 的启动图标上。此时进程参数里带着文件路径,
 *       我们要决定用哪个子程序打开它, 并把文件放进该子程序能读到的位置。
 *
 * 本模块只做决策与搬运, 不碰 BrowserWindow / IPC:
 *   - 依赖全部由 deps 注入 (弹窗、清单来源、启动动作), 因此可以纯 Node 单测
 *     (scripts/test-open-with.js 用假 dialog + 临时目录跑全部分支)
 *
 * 流程 (与产品定义一致):
 *   1. 参数 → 真实文件路径 (兼容 file:// URI, 因为 .desktop 的 Exec 用 %U)
 *   2. 按扩展名遍历子程序 manifest 的 fileTypes, 筛出候选
 *       0 个 → 提示不支持 (并列出当前能打开的类型)
 *       1 个 → 直接用, 跳过选择
 *       多个 → 弹窗让用户选
 *   3. 文件已在目标子程序的数据目录里 → 跳过询问, 直接用相对路径打开
 *      不在 → 询问「移动 / 仅复制 / 取消」, 搬进数据目录后再打开
 *
 * 为什么有「仅复制」: 子程序的 fs API 用 safeJoin 锁死在自己的数据目录里
 * (见 index.js 的 registerFastTXTIPC), 所以无法原地打开外部文件;
 * 用户拒绝移动原文件时, 复制一份进去是唯一还能"打开成功"的做法。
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
    importTitle: (name) => `把「${name}」放进 HundunDesktop 的数据目录吗？`,
    importDetail: (plugin) => `子程序只读写自己的数据目录，所以 ${plugin} 需要先拿到一份文件。\n\n` +
      '移动：复制进数据目录后删除原文件（原位置不再保留）\n' +
      '仅复制：原文件保留，另外放一份进数据目录（会变成两份）',
    importMove: '移动并打开',
    importCopy: '仅复制并打开',
    importFailed: (err) => `导入文件失败：${err}`,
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
    importTitle: (name) => `Put "${name}" into the HundunDesktop data folder?`,
    importDetail: (plugin) => `Sub-programs only read and write their own data folder, so ${plugin} needs a copy first.\n\n` +
      'Move: copy into the data folder, then delete the original\n' +
      'Copy only: keep the original and place an extra copy in the data folder',
    importMove: 'Move and open',
    importCopy: 'Copy only and open',
    importFailed: (err) => `Failed to import the file: ${err}`,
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

// ========== 数据目录搬运 ==========

/** 文件名清洗: basename 已不含分隔符, 这里再挡 Windows 保留字符与控制字符 */
function safeFileName (name) {
  const base = String(name || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim()
  return base || 'imported'
}

/** target 是否落在 dir 内 (含 dir 自身) */
function isInside (dir, target) {
  const base = path.resolve(dir)
  const abs = path.resolve(target)
  return abs === base || abs.startsWith(base + path.sep)
}

/** 相对库路径统一用 '/' (与子程序数据目录里的 id 形态一致, Windows 也能读) */
function toRelPath (dir, target) {
  return path.relative(path.resolve(dir), path.resolve(target)).split(path.sep).join('/')
}

/** 重名时按 "名字 (2).md" 递增, 绝不覆盖已有文件 */
function freeDestPath (dir, base) {
  let candidate = base
  let counter = 2
  while (fs.existsSync(path.join(dir, candidate)) && counter < 10000) {
    const ext = path.extname(base)
    const stem = ext ? base.slice(0, -ext.length) : base
    candidate = `${stem} (${counter})${ext}`
    counter++
  }
  return path.join(dir, candidate)
}

/** 两份文件内容是否相同 (大文件退化为 大小 + mtime) */
function sameContent (a, b) {
  try {
    const sa = fs.statSync(a)
    const sb = fs.statSync(b)
    if (!sa.isFile() || !sb.isFile()) return false
    if (sa.size !== sb.size) return false
    if (sa.size > SAME_CONTENT_LIMIT) return Math.abs(sa.mtimeMs - sb.mtimeMs) < 1000
    return fs.readFileSync(a).equals(fs.readFileSync(b))
  } catch (_) {
    return false
  }
}

/**
 * 把外部文件放进子程序数据目录。
 *
 * - 目标已有同名且内容相同 → 直接复用, 不复制也不再删源 (重复「打开方式」不会滚出一堆副本)
 * - 同名但内容不同 → 用 "名字 (2).md" 新建一份
 * - mode='move' → 复制成功后删源; 删源失败**不算**失败 (文件已经可用)
 *
 * @returns {{ok: true, relPath: string, reused: boolean, moved: boolean}|{ok: false, error: string}}
 */
function importIntoLibrary (srcPath, destDir, mode) {
  try {
    fs.mkdirSync(destDir, { recursive: true })
    const base = safeFileName(path.basename(srcPath))
    const existing = path.join(destDir, base)

    if (fs.existsSync(existing) && sameContent(srcPath, existing)) {
      return { ok: true, relPath: toRelPath(destDir, existing), reused: true, moved: false }
    }

    const dest = fs.existsSync(existing) ? freeDestPath(destDir, base) : existing
    fs.copyFileSync(srcPath, dest)

    let moved = false
    if (mode === 'move') {
      try {
        fs.unlinkSync(srcPath)
        moved = true
      } catch (error) {
        // 复制已经成功, 文件在库里可用; 删不掉源文件只影响"原位置是否还在"
        console.warn('[OpenWith] 源文件删除失败 (已复制成功):', error.message)
      }
    }
    return { ok: true, relPath: toRelPath(destDir, dest), reused: false, moved }
  } catch (error) {
    return { ok: false, error: error.message || String(error) }
  }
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
    /**
     * 文件不在数据目录时问「移动 / 仅复制 / 取消」
     * @returns {Promise<'move'|'copy'|null>}
     */
    async askImportMode ({ fileName, pluginName }) {
      const m = messages()
      const buttons = [m.importMove, m.importCopy, m.cancel]
      const cancelId = 2
      const result = await show({
        type: 'question',
        buttons,
        defaultId: 0,
        cancelId,
        noLink: true,
        message: m.importTitle(fileName),
        detail: m.importDetail(pluginName)
      })
      const index = result && Number.isInteger(result.response) ? result.response : cancelId
      if (index === 0) return 'move'
      if (index === 1) return 'copy'
      return null
    },
    async notifyImportFailed (error) {
      await show({ type: 'error', buttons: [messages().ok], defaultId: 0, noLink: true, message: messages().importFailed(error) })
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
 * @param {(pluginId: string) => string} deps.libraryDirOf 该子程序的数据目录 (不存在则创建)
 * @param {(pluginId: string, relPath: string) => Promise<void>} deps.launch 打开子程序并带上文件; 失败请 throw
 * @param {Object} deps.dialog  createDialogAdapter() 的产物 (或测试替身)
 * @param {string} [deps.platform] 默认 process.platform
 * @returns {Promise<{ok: boolean, reason?: string, pluginId?: string, relPath?: string, ext?: string}>}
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

  const libraryDir = deps.libraryDirOf(chosen.id)
  let relPath = null

  if (isInside(libraryDir, target)) {
    // 已经在自己的数据目录里 → 不问, 直接开
    relPath = toRelPath(libraryDir, target)
  } else {
    const mode = await dialog.askImportMode({ fileName, pluginName: chosen.name || chosen.id })
    if (!mode) return { ok: false, reason: 'cancelled' }
    const imported = importIntoLibrary(target, libraryDir, mode)
    if (!imported.ok) {
      await dialog.notifyImportFailed(imported.error)
      return { ok: false, reason: 'import-failed' }
    }
    relPath = imported.relPath
  }

  try {
    await deps.launch(chosen.id, relPath)
  } catch (error) {
    await dialog.notifyLaunchFailed(error && error.message ? error.message : String(error))
    return { ok: false, reason: 'launch-failed' }
  }

  return { ok: true, pluginId: chosen.id, relPath }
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
  safeFileName,
  isInside,
  toRelPath,
  freeDestPath,
  sameContent,
  importIntoLibrary,
  createDialogAdapter,
  handleOpenFile,
  createOpenWithService
}
