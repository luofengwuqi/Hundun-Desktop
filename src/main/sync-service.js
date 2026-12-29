/**
 * HundunDesktop - 用户数据仓库同步 (决策67)
 *
 * 背景: 早期版本曾按「一个插件一个远端仓库」的思路做过一套云端同步，只能同步
 *       单个插件的文档目录。现把它提升为母程序能力: 版本库根目录 = userData 本身
 *       （原地建仓，不做副本），同步范围是一份**白名单子集**，由子程序 manifest 的
 *       `sync` 字段声明 + 用户勾选。
 *
 * 安全边界 (沿用早期方案已固化的结论，并补两条):
 *  1. 渲染进程永远传不进 git 参数 —— 只调用下面导出的语义化方法，子命令在主进程拼装。
 *  2. 不用 shell: 一律 execFile(gitPath, args[])，路径/URL 都作为独立 argv 元素。
 *  3. 令牌不出现在命令行回显、日志、返回体里；只以鉴权 URL 形式存在单次 argv 中，
 *     不写进 .git/config。落盘优先 safeStorage 加密，系统无密钥环时降级明文并标记。
 *  4. 禁交互: GIT_TERMINAL_PROMPT=0 + credential.helper 置空 (见 git-service)。
 *  5. 不调用 reset / clean / 强制推送。普通同步按项做三方合并；显式覆盖只改白名单且先备份。
 *
 * 本模块不 require electron (注入 userDataDir / safeStorage / fetch / pluginsDirs)，
 * 便于 scripts/ 下纯 Node 单测；需要单例时用 getSyncService()。
 */

const fs = require('fs')
const path = require('path')
const fsp = require('fs/promises')
const { createHash, randomUUID } = require('crypto')
const gitService = require('./git-service')
const { mergeItemSets, signatureOfFiles, sha256 } = require('./sync-merge')
const { fastImageEditKey } = require('./fast-image-paths')
const { FastImageService } = require('./fast-image-service')

const SYNC_DIRNAME = 'sync'
const CONFIG_FILENAME = 'config.json'
const TOKEN_FILENAME = 'token.bin'
const BRANCH_DEFAULT = 'main'
const MAX_FILE_BYTES = 50 * 1024 * 1024        // 单文件上限 50MB，超了跳过并在结果里列出
const COMMIT_IDENTITY = ['-c', 'user.name=HundunDesktop', '-c', 'user.email=hundun@hundundesktop.local']
const GITEE_API = 'https://gitee.com/api/v5'
const SYNC_META_DIR = '.hundun-sync'
const CONFLICTS_FILE = `${SYNC_META_DIR}/conflicts.json`
const OBJECTS_PREFIX = `${SYNC_META_DIR}/objects/`
const BASELINE_FILENAME = 'baseline.json'
const MAX_RESOLUTIONS = 64

const DEFAULT_SCOPES = Object.freeze({
  settings: true,
  installedPlugins: true,
  plugins: []
})

// ========== 小工具 ==========

const toPosix = (p) => String(p).split(path.sep).join('/')

function readJsonSafe (file, fallback) {
  try {
    const raw = fs.readFileSync(file, 'utf8')
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : fallback
  } catch (_) {
    return fallback
  }
}

function writeFileAtomic (file, data, mode = 0o600) {
  const dir = path.dirname(file)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, data, { encoding: 'utf8', mode })
  fs.renameSync(tmp, file)
}

function normalizeScopes (raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const plugins = Array.isArray(r.plugins)
    ? [...new Set(r.plugins.filter(id => typeof id === 'string' && /^[\w.-]{1,64}$/.test(id)))]
    : []
  return {
    settings: r.settings !== false,
    installedPlugins: r.installedPlugins !== false,
    plugins
  }
}

function normalizeRemoteUrl (input, allowLocal) {
  const url = String(input || '').trim()
  if (!url) throw new gitService.GitError('EMPTY_REMOTE', '请先关联远程仓库')
  if (url.length > 500) throw new gitService.GitError('BAD_REMOTE', '仓库地址过长')
  // allowLocal 仅供测试使用 (单测里用本地裸仓库当远端), 生产分支不接受 file:// 与裸路径
  if (allowLocal && (/^file:\/\//i.test(url) || path.isAbsolute(url))) return url
  if (!/^https?:\/\//i.test(url)) {
    throw new gitService.GitError('BAD_REMOTE', '只支持 https:// 形式的仓库地址')
  }
  return url
}

function normalizeBranch (input) {
  const branch = String(input == null || input === '' ? BRANCH_DEFAULT : input).trim()
  if (!/^[A-Za-z0-9._/-]{1,100}$/.test(branch) || branch.startsWith('-') || branch.includes('..')) {
    throw new gitService.GitError('BAD_BRANCH', '分支名不合法 (只允许字母、数字、- _ . /)')
  }
  return branch
}

function formatBytes (n) {
  const size = Number(n) || 0
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function hashFile (file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = fs.createReadStream(file)
    stream.on('error', reject)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

function globToRegex (pattern) {
  let source = ''
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index]
    if (char === '*' && pattern[index + 1] === '*') {
      source += '.*'
      index++
    } else if (char === '*') {
      source += '[^/]*'
    } else if (char === '?') {
      source += '[^/]'
    } else {
      source += char.replace(/[|\\{}()[\]^$+*.]/g, '\\$&')
    }
  }
  return new RegExp(`^${source}$`)
}

function compileIgnorePatterns (patterns) {
  return (Array.isArray(patterns) ? patterns : [])
    .map(item => String(item || '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, ''))
    .filter(Boolean)
    .map(raw => {
      if (raw.endsWith('/')) {
        const prefix = raw
        return (rel) => rel === prefix.slice(0, -1) || rel.startsWith(prefix)
      }
      const regex = globToRegex(raw)
      return (rel) => regex.test(rel)
    })
}

function matchesIgnore (relToPlugin, matchers) {
  for (const matcher of matchers) {
    if (matcher(relToPlugin)) return true
  }
  return false
}

function normalizeConflictRegistry (raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const validHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
  const validPath = (value) => typeof value === 'string' &&
    !/[\x00-\x1f\\:]/.test(value) &&
    value.split('/').every(part => part && part !== '.' && part !== '..' && !/^\.git$/i.test(part))
  const validCandidate = (candidate) => {
    if (!candidate || !Array.isArray(candidate.files)) return false
    if (candidate.exists === false) return candidate.files.length === 0 && candidate.signature === ''
    return candidate.exists === true && candidate.files.length > 0 &&
      candidate.files.every(file => file && validPath(file.path) && validHash(file.sha256) &&
        Number.isSafeInteger(file.size) && file.size >= 0 && file.size <= MAX_FILE_BYTES) &&
      new Set(candidate.files.map(file => file.path)).size === candidate.files.length &&
      candidate.signature === signatureOfFiles(candidate.files)
  }
  const validId = value => typeof value === 'string' && /^(file|doc):[^\x00-\x1f]+$/.test(value)
  return {
    schema: 1,
    conflicts: Array.isArray(source.conflicts) ? source.conflicts.filter(item => item && validId(item.id) &&
      Array.isArray(item.paths) && item.paths.every(validPath) &&
      validCandidate(item.local) && validCandidate(item.cloud)) : [],
    resolutions: Array.isArray(source.resolutions) ? source.resolutions.filter(item => item && validId(item.id) &&
      ['local', 'cloud'].includes(item.winner) &&
      [item.signature, item.losingSignature].every(value => value === '' || validHash(value)) &&
      typeof item.createdAt === 'string' && typeof item.resolvedAt === 'string') : []
  }
}

function registryFingerprint (registry) {
  return sha256(JSON.stringify(normalizeConflictRegistry(registry)))
}

function publicConflict (record) {
  return {
    id: record.id,
    kind: record.kind || 'file',
    label: record.label || record.id.replace(/^file:/, ''),
    reason: record.reason || 'both-changed',
    createdAt: record.createdAt || null,
    updatedAt: record.updatedAt || null,
    localExists: !!record.local?.exists,
    cloudExists: !!record.cloud?.exists,
    localSize: (record.local?.files || []).reduce((sum, file) => sum + (Number(file.size) || 0), 0),
    cloudSize: (record.cloud?.files || []).reduce((sum, file) => sum + (Number(file.size) || 0), 0)
  }
}

function collectAssetIds (value) {
  const ids = new Set()
  const visit = (node) => {
    if (!node || typeof node !== 'object') return
    if (typeof node.assetId === 'string' && /^[0-9a-f]{64}$/i.test(node.assetId)) {
      ids.add(node.assetId.toLowerCase())
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item)
      return
    }
    for (const key of Object.keys(node)) {
      if (key !== 'assetId') visit(node[key])
    }
  }
  visit(value)
  return ids
}

// ========== 服务 ==========

/**
 * @param {{
 *   userDataDir: string,
 *   pluginsDirs?: string[],
 *   safeStorage?: {isEncryptionAvailable:()=>boolean, encryptString:(s:string)=>Buffer, decryptString:(b:Buffer)=>string},
 *   fetchImpl?: Function,
 *   log?: (msg: string) => void
 * }} opts
 */
function createSyncService (opts = {}) {
  const userDataDir = opts.userDataDir
  if (!userDataDir) throw new TypeError('createSyncService 需要 userDataDir')
  const pluginsDirs = Array.isArray(opts.pluginsDirs) ? opts.pluginsDirs.filter(Boolean) : []
  const safeStorage = opts.safeStorage || null
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null)
  const log = typeof opts.log === 'function' ? opts.log : () => {}
  const allowLocalRemote = !!opts.allowLocalRemote

  const syncDir = path.join(userDataDir, SYNC_DIRNAME)
  const configPath = path.join(syncDir, CONFIG_FILENAME)
  const tokenPath = path.join(syncDir, TOKEN_FILENAME)

  // 同一仓库串行执行 (两次同步并发会把 index.lock 撞坏)
  let queue = Promise.resolve()
  const withLock = (fn) => {
    const run = queue.then(fn, fn)
    queue = run.then(() => {}, () => {})
    return run
  }

  // ---------- 配置 ----------

  function readConfig () {
    const raw = readJsonSafe(configPath, {})
    return {
      enabled: !!raw.enabled,
      provider: raw.provider === 'gitee' ? 'gitee' : 'custom',
      remoteUrl: String(raw.remoteUrl || ''),
      username: String(raw.username || ''),
      branch: String(raw.branch || BRANCH_DEFAULT),
      scopes: normalizeScopes(raw.scopes),
      tokenStorage: raw.tokenStorage || null,
      lastSyncAt: raw.lastSyncAt || null,
      lastResult: raw.lastResult || null,
      createdAt: raw.createdAt || null
    }
  }

  function writeConfig (cfg) {
    writeFileAtomic(configPath, JSON.stringify(cfg, null, 2))
    return cfg
  }

  /** 对外状态: 绝不含令牌 */
  function publicConfig (cfg = readConfig()) {
    return {
      enabled: cfg.enabled,
      provider: cfg.provider,
      remoteUrl: gitService.publicRemoteUrl(cfg.remoteUrl),
      username: cfg.username,
      branch: cfg.branch,
      scopes: cfg.scopes,
      tokenStorage: cfg.tokenStorage,
      lastSyncAt: cfg.lastSyncAt,
      lastResult: cfg.lastResult
    }
  }

  // ---------- 令牌 ----------

  function saveToken (token) {
    const value = String(token || '').trim()
    if (!value) {
      try { fs.unlinkSync(tokenPath) } catch (_) {}
      return { ok: true, tokenStorage: null }
    }
    const canEncrypt = !!(safeStorage && safeStorage.isEncryptionAvailable && safeStorage.isEncryptionAvailable())
    if (canEncrypt) {
      fs.mkdirSync(syncDir, { recursive: true })
      fs.writeFileSync(tokenPath, safeStorage.encryptString(value), { mode: 0o600 })
      return { ok: true, tokenStorage: 'safeStorage' }
    }
    writeFileAtomic(tokenPath, value)
    return { ok: true, tokenStorage: 'plain' }
  }

  function readToken () {
    let buf = null
    try {
      buf = fs.readFileSync(tokenPath)
    } catch (_) {
      return ''
    }
    const canEncrypt = !!(safeStorage && safeStorage.isEncryptionAvailable && safeStorage.isEncryptionAvailable())
    if (canEncrypt) {
      try {
        return String(safeStorage.decryptString(buf) || '')
      } catch (error) {
        log(`[Sync] 令牌解密失败 (可能换了系统用户/密钥环): ${error.message}`)
        return ''
      }
    }
    return buf.toString('utf8').trim()
  }

  const hasToken = () => !!readToken()

  // ---------- 子程序清单 (manifest.sync 声明) ----------

  function listPlugins () {
    const out = []
    const seen = new Set()
    for (const dir of pluginsDirs) {
      let entries = []
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true })
      } catch (_) {
        continue
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const pluginDir = path.join(dir, entry.name)
        const manifest = readJsonSafe(path.join(pluginDir, 'manifest.json'), null)
        if (!manifest || typeof manifest.id !== 'string' || typeof manifest.name !== 'string') continue
        if (seen.has(manifest.id)) continue
        seen.add(manifest.id)
        const sync = manifest.sync && typeof manifest.sync === 'object' ? manifest.sync : null
        out.push({
          id: manifest.id,
          name: manifest.name,
          syncable: !!sync,
          // sync.paths 缺省 = ['file/'] (整个插件数据目录);
          // 显式给空数组 = 只同步它的 hundun.storage JSON, 不传文件 (如 TASK 的任务列表)
          syncPaths: sync && Array.isArray(sync.paths) ? sync.paths.map(normalizeSyncPath).filter(Boolean) : ['file/'],
          syncIgnore: sync && Array.isArray(sync.ignore)
            ? sync.ignore.map(item => String(item || '').trim().replace(/\\/g, '/')).filter(item => item && !item.includes('..'))
            : [],
          syncDocuments: sync && sync.documents && typeof sync.documents === 'object'
            ? {
                library: normalizeSyncPath(sync.documents.library || 'file/'),
                edits: normalizeSyncPath(sync.documents.edits || 'edits/'),
                assets: normalizeSyncPath(sync.documents.assets || 'assets/'),
                extensions: Array.isArray(sync.documents.extensions)
                  ? sync.documents.extensions.map(ext => String(ext || '').toLowerCase().replace(/^\./, '')).filter(Boolean)
                  : []
              }
            : null
        })
      }
    }
    return out.sort((a, b) => a.id.localeCompare(b.id))
  }

  /** manifest 里的相对路径: 只允许插件目录内的子路径, 统一成以 / 结尾的 posix 前缀 */
  function normalizeSyncPath (raw) {
    const p = String(raw || '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '')
    if (!p || p.includes('..')) return ''
    return p.endsWith('/') ? p : `${p}/`
  }

  /** 勾选插件 → [{id, paths}] (路径来自各自 manifest.sync.paths) */
  function resolveScopes (scopes) {
    const byId = new Map(listPlugins().map(item => [item.id, item]))
    return (scopes.plugins || [])
      .map(id => {
        const meta = byId.get(id)
        if (!meta?.syncable) return null
        return { id, paths: meta.syncPaths, ignore: meta.syncIgnore || [], documents: meta.syncDocuments || null }
      })
      .filter(Boolean)
  }

  // ---------- .gitignore 白名单 ----------
  // git 只能"排除", 所以白名单要写成「先排除一切, 再逐个 !重新包含」。
  // 嵌套目录必须逐级重新包含, 否则父目录被排除后 git 根本不会进去看。

  function buildIgnoreLines (scopes) {
    const lines = [
      '# 本文件由 HundunDesktop「仓库」自动生成，每次同步都会重写，请勿手改',
      '# 白名单策略：先排除一切，再逐个 ! 放行（保证不会有缓存/日志/密钥被误传）',
      '*',
      '!/.gitignore',
      `!/${SYNC_META_DIR}/`,
      `/${SYNC_META_DIR}/*`,
      `!/${CONFLICTS_FILE}`,
      `!/${OBJECTS_PREFIX}`,
      `/${OBJECTS_PREFIX}*`,
      `!/${OBJECTS_PREFIX}**`
    ]
    if (scopes.settings) lines.push('!/settings.json')
    if (scopes.installedPlugins) lines.push('!/installed-plugins.json')

    const entries = resolveScopes(scopes)
    if (entries.length) {
      // 插件 JSON 存储 (hundun.storage) —— 逐插件放行, 其余插件的数据文件不传
      const dataFiles = entries.map(e => `!/hundundesktop-data/${e.id}.json`)
      lines.push('!/hundundesktop-data/', '/hundundesktop-data/*', ...dataFiles)
      // 插件数据目录 —— 逐级重新包含, 否则父目录被排除后 git 不会进去
      lines.push('!/plugins/', '/plugins/*')
      for (const entry of entries) {
        const pluginDir = path.join(userDataDir, 'plugins', entry.id)
        if (!fs.existsSync(pluginDir)) continue
        lines.push(`!/plugins/${entry.id}/`, `/plugins/${entry.id}/*`)
        for (const rel of entry.paths) {
          if (fs.existsSync(path.join(pluginDir, rel))) {
            lines.push(`!/plugins/${entry.id}/${rel}`, `!/plugins/${entry.id}/${rel}**`)
          }
        }
        // 声明里的排除项 (回收站/排序等本地视图状态) —— 放在最后, 后者覆盖前者
        for (const ign of entry.ignore) lines.push(`/plugins/${entry.id}/${ign}`)
      }
    }
    return lines
  }

  /** 扫描白名单内的文件, 找出超过上限的 (git 不能按大小跳过, 只能额外排除) */
  function scanOversize (scopes) {
    const big = []
    const seen = new Set()
    const pushBig = (repoPath, size) => {
      const normalized = `/${repoPath}`
      if (seen.has(normalized)) return
      seen.add(normalized)
      big.push({ path: normalized, size, sizeText: formatBytes(size) })
    }
    const walk = (relDir, pluginId, ignoreMatchers) => {
      const absDir = path.join(userDataDir, relDir)
      let entries = []
      try {
        entries = fs.readdirSync(absDir, { withFileTypes: true })
      } catch (_) {
        return
      }
      for (const entry of entries) {
        const rel = path.posix.join(toPosix(relDir), entry.name)
        const pluginRel = pluginId
          ? rel.slice(`plugins/${pluginId}/`.length)
          : rel
        if (pluginId && matchesIgnore(pluginRel, ignoreMatchers)) continue
        if (entry.isDirectory()) {
          if (entry.name === '.git') continue
          walk(rel, pluginId, ignoreMatchers)
          continue
        }
        let st = null
        try { st = fs.statSync(path.join(userDataDir, rel)) } catch (_) { continue }
        if (st.size > MAX_FILE_BYTES) pushBig(rel, st.size)
      }
    }
    if (scopes.settings && fs.existsSync(path.join(userDataDir, 'settings.json'))) {
      const st = fs.statSync(path.join(userDataDir, 'settings.json'))
      if (st.size > MAX_FILE_BYTES) pushBig('settings.json', st.size)
    }
    if (scopes.installedPlugins && fs.existsSync(path.join(userDataDir, 'installed-plugins.json'))) {
      const st = fs.statSync(path.join(userDataDir, 'installed-plugins.json'))
      if (st.size > MAX_FILE_BYTES) pushBig('installed-plugins.json', st.size)
    }
    for (const entry of resolveScopes(scopes)) {
      const ignoreMatchers = compileIgnorePatterns(entry.ignore)
      for (const rel of entry.paths) {
        if (fs.existsSync(path.join(userDataDir, 'plugins', entry.id, rel))) {
          walk(`plugins/${entry.id}/${rel}`, entry.id, ignoreMatchers)
        }
      }
      const id = entry.id
      const dataRel = `hundundesktop-data/${id}.json`
      if (fs.existsSync(path.join(userDataDir, dataRel))) {
        const st = fs.statSync(path.join(userDataDir, dataRel))
        if (st.size > MAX_FILE_BYTES) pushBig(dataRel, st.size)
      }
    }
    return big
  }

  /** 生成并写入 .gitignore; 返回被跳过的大文件清单 (同时写进排除行) */
  function writeIgnoreFile (scopes) {
    const oversize = scanOversize(scopes)
    const lines = buildIgnoreLines(scopes)
    if (oversize.length) {
      lines.push('', '# 以下文件超过 50MB，本次同步跳过（本地文件保留，不会被删）')
      for (const item of oversize) lines.push(item.path)
    }
    writeFileAtomic(path.join(userDataDir, '.gitignore'), lines.join('\n') + '\n', 0o644)
    return oversize
  }

  // ---------- git 基础 ----------

  const isRepo = () => gitService.isRepo(userDataDir)

  async function git (args, opts) {
    return gitService.runGit(userDataDir, args, opts)
  }

  async function ensureRepo (branch) {
    // runGit 底层是 requireGitPath(): 没探测过会直接抛"未检测到 git"
    const gitInfo = await gitService.detectGit(false)
    if (!gitInfo.available) throw new gitService.GitError('NO_GIT', '未检测到 git，请先安装 git 后再使用仓库同步')
    if (!isRepo()) {
      const init = await git(['init', '-q'])
      if (!init.ok) throw new gitService.GitError('INIT_FAILED', '初始化版本库失败', init.stderr)
      log(`[Sync] 已初始化版本库: ${userDataDir}`)
    }
    // 本目录的 .git 完全由同步服务管理：HEAD 始终指向配置分支，
    // 避免 git init 默认 master 与远端 main 不一致。
    await git(['symbolic-ref', 'HEAD', `refs/heads/${branch}`])
  }

  function authUrlFor (cfg) {
    const token = readToken()
    return gitService.buildAuthUrl({ remoteUrl: cfg.remoteUrl, username: cfg.username, token })
  }

  async function countChanges () {
    const res = await git(['status', '--porcelain'])
    if (!res.ok) return 0
    return res.stdout.split('\n').filter(line => line.trim()).length
  }

  async function previewInternal (cfg) {
    const oversize = writeIgnoreFile(cfg.scopes)
    const added = await git(['add', '-A', '--dry-run'])
    const entries = added.ok
      ? added.stdout.split('\n').map(l => {
          const m = /^add '(.+)'$/.exec(l.trim())
          return m ? m[1] : ''
        }).filter(Boolean)
      : []
    return {
      entries,
      count: entries.length,
      skipped: oversize,
      branch: cfg.branch,
      remoteUrl: gitService.publicRemoteUrl(cfg.remoteUrl)
    }
  }

  /** 当前启用同步范围的精确路径 / 前缀 */
  function activeScopeMatcher (scopes) {
    const exact = new Set()
    const prefixes = []
    if (scopes.settings) exact.add('settings.json')
    if (scopes.installedPlugins) exact.add('installed-plugins.json')
    for (const entry of resolveScopes(scopes)) {
      exact.add(`hundundesktop-data/${entry.id}.json`)
      for (const rel of entry.paths) prefixes.push(`plugins/${entry.id}/${rel}`)
    }
    return {
      exact,
      prefixes,
      matches: (rel) => exact.has(rel) || prefixes.some(pre => rel === pre || rel.startsWith(pre))
    }
  }

  function contentAddressedAssetPrefixes (scopes) {
    return resolveScopes(scopes)
      .filter(entry => entry.documents?.assets)
      .map(entry => `plugins/${entry.id}/${entry.documents.assets}`)
  }

  function conflictInScope (record, scopes) {
    const { matches } = activeScopeMatcher(scopes)
    const ignored = scopeIgnoreChecker(scopes)
    const paths = conflictPaths(record)
    if (!paths.length || !paths.every(repoPath => matches(repoPath) && !ignored(repoPath))) return false
    if (record.id.startsWith('file:')) return paths.length === 1 && record.id === `file:${paths[0]}`
    return resolveScopes(scopes).some(({ id, documents }) => {
      if (!documents || !record.id.startsWith(`doc:${id}:`)) return false
      const name = record.id.slice(`doc:${id}:`.length)
      if (!name || name.includes('/')) return false
      const root = path.join(userDataDir, 'plugins', id)
      const libraryPath = `${documents.library}${name}`
      const editPrefix = `plugins/${id}/${documents.edits}${fastImageEditKey(root, path.join(root, libraryPath))}/`
      const assetPrefix = `plugins/${id}/${documents.assets}`
      return paths.includes(`plugins/${id}/${libraryPath}`) && paths.every(repoPath =>
        repoPath === `plugins/${id}/${libraryPath}` || repoPath.startsWith(editPrefix) ||
        (repoPath.startsWith(assetPrefix) && /^[0-9a-f]{64}\.bin$/.test(repoPath.slice(assetPrefix.length))))
    })
  }

  // ========== 基线 / 冲突元数据 ==========

  const baselinePath = path.join(syncDir, BASELINE_FILENAME)
  const conflictsPath = path.join(userDataDir, CONFLICTS_FILE)
  const objectsDir = path.join(userDataDir, OBJECTS_PREFIX)

  async function workspacePath (repoPath) {
    const parts = repoPath.split('/')
    if (parts.some(part => !part || part === '.' || part === '..' || /[\\:]/.test(part) || /^\.git$/i.test(part))) {
      throw new gitService.GitError('BAD_PATH', '同步路径不合法')
    }
    let current = userDataDir
    for (const part of parts) {
      current = path.join(current, part)
      const entry = await fsp.lstat(current).catch(error => {
        if (error.code !== 'ENOENT') throw error
        return null
      })
      if (entry?.isSymbolicLink()) throw new gitService.GitError('BAD_PATH', `同步路径不能包含符号链接: ${repoPath}`)
      if (!entry) break
    }
    return path.join(userDataDir, repoPath)
  }

  function readBaseline (cfg) {
    const raw = readJsonSafe(baselinePath, {})
    const target = `${gitService.publicRemoteUrl(cfg.remoteUrl)}#${cfg.branch}`
    const sameTarget = raw.target === target
    return {
      schema: 1,
      target,
      sameTarget,
      items: sameTarget && raw.items && typeof raw.items === 'object' ? raw.items : {},
      conflictLocalVersions: sameTarget && raw.conflictLocalVersions && typeof raw.conflictLocalVersions === 'object'
        ? raw.conflictLocalVersions : {},
      conflictFingerprint: sameTarget && typeof raw.conflictFingerprint === 'string' ? raw.conflictFingerprint : null
    }
  }

  function writeBaseline (baseline) {
    writeFileAtomic(baselinePath, JSON.stringify({
      schema: 1,
      target: baseline.target,
      items: baseline.items || {},
      conflictLocalVersions: baseline.conflictLocalVersions || {},
      conflictFingerprint: baseline.conflictFingerprint ?? null,
      updatedAt: new Date().toISOString()
    }, null, 2))
  }

  function readLocalConflictRegistry () {
    const raw = readJsonSafe(conflictsPath, null)
    return normalizeConflictRegistry(raw)
  }

  function writeLocalConflictRegistry (registry) {
    writeFileAtomic(conflictsPath, JSON.stringify(normalizeConflictRegistry(registry), null, 2))
  }

  function conflictObjectPath (sha) {
    return path.join(objectsDir, `${sha}.bin`)
  }

  async function ensureObjectFromBuffer (sha, buffer) {
    if (!sha || !buffer) return
    if (buffer.length > MAX_FILE_BYTES || sha256(buffer) !== sha) {
      throw new gitService.GitError('BAD_CONFLICT', '冲突快照校验失败')
    }
    const target = conflictObjectPath(sha)
    if (fs.existsSync(target)) return
    await fsp.mkdir(objectsDir, { recursive: true })
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`
    await fsp.writeFile(tmp, buffer)
    await fsp.rename(tmp, target)
  }

  async function ensureObjectFromLocalFile (sha, abs) {
    const target = conflictObjectPath(sha)
    if (fs.existsSync(target)) return
    await fsp.mkdir(objectsDir, { recursive: true })
    const tmp = `${target}.${randomUUID()}.tmp`
    try {
      await fsp.copyFile(abs, tmp)
      if (await hashFile(tmp) !== sha) {
        throw new gitService.GitError('WORKSPACE_CHANGED', '本地文件在制作冲突快照时发生变化，请重试')
      }
      await fsp.rename(tmp, target)
    } finally {
      await fsp.rm(tmp, { force: true }).catch(() => {})
    }
  }

  async function readRemoteBlobBuffer (gitSha) {
    const res = await gitService.readBlob(userDataDir, gitSha, {
      maxBuffer: Math.max(64 * 1024 * 1024, MAX_FILE_BYTES + 1024 * 1024)
    })
    if (!res.ok) throw new gitService.GitError('READ_BLOB_FAILED', '读取云端文件失败', res.stderr)
    return res.stdout
  }

  async function ensureObjectFromRemoteFile (file) {
    if (!file || !file.sha256 || !file.sha) return
    const target = conflictObjectPath(file.sha256)
    if (fs.existsSync(target)) return
    const buffer = await readRemoteBlobBuffer(file.sha)
    await ensureObjectFromBuffer(file.sha256, buffer)
  }

  // ========== 文件扫描（本地 / 云端） ==========

  function scopeIgnoreChecker (scopes) {
    const entries = resolveScopes(scopes).map(entry => ({
      id: entry.id,
      prefix: `plugins/${entry.id}/`,
      matches: compileIgnorePatterns(entry.ignore)
    }))
    return (repoPath) => {
      const entry = entries.find(item => repoPath.startsWith(item.prefix))
      if (!entry) return false
      return matchesIgnore(repoPath.slice(entry.prefix.length), entry.matches)
    }
  }

  async function scanLocalFiles (scopes) {
    const files = new Map()
    const skipped = []
    const seenSkipped = new Set()
    const addSkipped = (repoPath, size) => {
      const key = `/${repoPath}`
      if (seenSkipped.has(key)) return
      seenSkipped.add(key)
      skipped.push({ path: key, size, sizeText: formatBytes(size) })
    }
    const addExact = async (repoPath) => {
      if (files.has(repoPath)) return
      const abs = await workspacePath(repoPath)
      let st = null
      try { st = await fsp.stat(abs) } catch (_) { return }
      if (!st.isFile()) return
      if (st.size > MAX_FILE_BYTES) {
        addSkipped(repoPath, st.size)
        return
      }
      files.set(repoPath, {
        path: repoPath,
        abs,
        size: st.size,
        sha256: await hashFile(abs)
      })
    }
    const ignored = scopeIgnoreChecker(scopes)
    const walk = async (dirAbs) => {
      let entries = []
      try {
        entries = await fsp.readdir(dirAbs, { withFileTypes: true })
      } catch (_) {
        return
      }
      entries.sort((first, second) => first.name.localeCompare(second.name))
      for (const entry of entries) {
        if (entry.isSymbolicLink() || /^\.hundun-sync-[0-9a-f-]+\.tmp(?:\.bak)?$/.test(entry.name)) continue
        if (entry.isDirectory() && entry.name === '.git') continue
        const abs = path.join(dirAbs, entry.name)
        const repoPath = toPosix(path.relative(userDataDir, abs))
        if (ignored(repoPath)) continue
        if (entry.isDirectory()) {
          await walk(abs)
        } else if (entry.isFile()) {
          let st = null
          try { st = await fsp.stat(abs) } catch (_) { continue }
          if (st.size > MAX_FILE_BYTES) {
            addSkipped(repoPath, st.size)
            continue
          }
          files.set(repoPath, {
            path: repoPath,
            abs,
            size: st.size,
            sha256: await hashFile(abs)
          })
        }
      }
    }

    if (scopes.settings) await addExact('settings.json')
    if (scopes.installedPlugins) await addExact('installed-plugins.json')
    for (const entry of resolveScopes(scopes)) {
      await addExact(`hundundesktop-data/${entry.id}.json`)
      for (const rel of entry.paths) {
        const abs = await workspacePath(`plugins/${entry.id}/${rel.replace(/\/$/, '')}`)
        let st = null
        try { st = await fsp.stat(abs) } catch (_) { continue }
        if (st.isDirectory()) await walk(abs)
        else if (st.isFile()) await addExact(toPosix(path.relative(userDataDir, abs)))
      }
    }
    return { files, skipped }
  }

  async function listRemoteEntries (commit) {
    const map = new Map()
    if (!commit) return map
    const res = await git(['ls-tree', '-r', '-z', commit])
    if (!res.ok) throw new gitService.GitError('LS_TREE_FAILED', '读取云端文件列表失败', res.stderr)
    for (const row of res.stdout.split('\0')) {
      if (!row) continue
      const tab = row.indexOf('\t')
      if (tab < 0) continue
      const [mode, type, sha] = row.slice(0, tab).split(' ')
      const rel = row.slice(tab + 1)
      if (type !== 'blob' || !rel || !/^100(?:644|755)$/.test(mode)) continue
      map.set(rel, { path: rel, mode, type, sha })
    }
    return map
  }

  async function scanRemoteFiles (scopes, remoteEntries) {
    const files = new Map()
    const skipped = []
    const matcher = activeScopeMatcher(scopes)
    const ignored = scopeIgnoreChecker(scopes)
    const sizeCache = new Map()
    const hashCache = new Map()
    const blobSize = async (sha) => {
      if (sizeCache.has(sha)) return sizeCache.get(sha)
      const res = await git(['cat-file', '-s', sha])
      const size = res.ok ? Number(res.stdout.trim()) || 0 : 0
      sizeCache.set(sha, size)
      return size
    }
    const blobHash = async (sha) => {
      if (hashCache.has(sha)) return hashCache.get(sha)
      const buffer = await readRemoteBlobBuffer(sha)
      const info = { sha256: sha256(buffer), size: buffer.length }
      hashCache.set(sha, info)
      return info
    }

    for (const [rel, entry] of remoteEntries) {
      if (!matcher.matches(rel) || ignored(rel)) continue
      const size = await blobSize(entry.sha)
      if (size > MAX_FILE_BYTES) {
        skipped.push({ path: `/${rel}`, size, sizeText: formatBytes(size) })
        continue
      }
      const info = await blobHash(entry.sha)
      files.set(rel, {
        path: rel,
        size: info.size,
        sha256: info.sha256,
        sha: entry.sha,
        mode: entry.mode
      })
    }
    return { files, skipped }
  }

  // ========== 把文件集合折叠成同步“项” (普通文件 / FastImage 整份文档) ==========

  function summarizeFiles (map, paths) {
    const out = []
    for (const rel of paths) {
      const file = map.get(rel)
      if (!file) continue
      out.push({ ...file })
    }
    return out
  }

  async function buildItemMaps ({ localFiles, remoteFiles, scopes, skippedPaths }) {
    const localItems = new Map()
    const remoteItems = new Map()
    const consumed = new Set()
    const blockedIds = new Set()
    const preserveRemote = new Set()
    const skipped = new Set(skippedPaths || [])
    const allPaths = new Set([...localFiles.keys(), ...remoteFiles.keys(), ...skipped])
    const pluginMeta = new Map(listPlugins().map(item => [item.id, item]))

    for (const entry of resolveScopes(scopes)) {
      const descriptor = entry.documents
      if (!descriptor) continue
      const pluginRoot = path.join(userDataDir, 'plugins', entry.id)
      const libPrefix = `plugins/${entry.id}/${descriptor.library}`
      const editsPrefix = `plugins/${entry.id}/${descriptor.edits}`
      const assetsPrefix = descriptor.assets ? `plugins/${entry.id}/${descriptor.assets}` : ''
      const allowedExtensions = new Set(descriptor.extensions)
      const docNames = new Set()
      const pathsByEditKey = new Map()

      for (const repoPath of allPaths) {
        if (repoPath.startsWith(editsPrefix)) {
          const key = repoPath.slice(editsPrefix.length).split('/')[0]
          if (!pathsByEditKey.has(key)) pathsByEditKey.set(key, [])
          pathsByEditKey.get(key).push(repoPath)
        }
        if (!repoPath.startsWith(libPrefix)) continue
        const rest = repoPath.slice(libPrefix.length)
        if (!rest || rest.startsWith('.') || rest.includes('/')) continue
        const ext = path.extname(rest).slice(1).toLowerCase()
        if (!allowedExtensions.size || allowedExtensions.has(ext)) docNames.add(rest)
      }

      for (const docName of docNames) {
        const relInLibrary = `${descriptor.library}${docName}`
        const libraryPath = `plugins/${entry.id}/${relInLibrary}`
        const abs = path.join(pluginRoot, relInLibrary)
        const key = fastImageEditKey(pluginRoot, abs)
        const documentPaths = [libraryPath, ...(pathsByEditKey.get(key) || [])]
        const itemId = `doc:${entry.id}:${docName}`
        const groupPaths = new Set(documentPaths)
        const groups = []
        let incomplete = false
        for (const files of [localFiles, remoteFiles]) {
          const group = files.has(libraryPath) ? summarizeFiles(files, documentPaths) : []
          const state = files.get(`${editsPrefix}${key}/state.json`)
          if (assetsPrefix && state && group.length) {
            const bytes = state.abs ? await fsp.readFile(state.abs) : await readRemoteBlobBuffer(state.sha)
            let parsed
            try { parsed = JSON.parse(bytes.toString('utf8')) } catch (_) { incomplete = true }
            for (const assetId of collectAssetIds(parsed?.history?.actions)) {
              const assetPath = `${assetsPrefix}${assetId}.bin`
              const asset = files.get(assetPath)
              groupPaths.add(assetPath)
              if (asset?.sha256 === assetId) group.push(asset)
              else incomplete = true
            }
          }
          groups.push(group)
        }
        for (const repoPath of groupPaths) consumed.add(repoPath)

        if (incomplete || [...groupPaths].some(repoPath => skipped.has(repoPath))) {
          blockedIds.add(itemId)
          for (const repoPath of groupPaths) preserveRemote.add(repoPath)
          continue
        }

        const [localGroup, remoteGroup] = groups
        const label = `${pluginMeta.get(entry.id)?.name || entry.id} · ${docName}`
        if (localGroup.length) {
          localItems.set(itemId, {
            id: itemId,
            kind: 'document',
            label,
            pluginId: entry.id,
            files: localGroup,
            signature: signatureOfFiles(localGroup)
          })
        }
        if (remoteGroup.length) {
          remoteItems.set(itemId, {
            id: itemId,
            kind: 'document',
            label,
            pluginId: entry.id,
            files: remoteGroup,
            signature: signatureOfFiles(remoteGroup)
          })
        }
      }
    }

    const privatePrefixes = resolveScopes(scopes).flatMap(entry => entry.documents
      ? [entry.documents.library, entry.documents.edits].filter(Boolean)
        .map(prefix => `plugins/${entry.id}/${prefix}`)
      : [])
    for (const repoPath of allPaths) {
      if (consumed.has(repoPath) || privatePrefixes.some(prefix => repoPath.startsWith(prefix))) continue
      const itemId = `file:${repoPath}`
      if (skipped.has(repoPath)) {
        blockedIds.add(itemId)
        preserveRemote.add(repoPath)
        continue
      }
      const localFile = localFiles.get(repoPath)
      const remoteFile = remoteFiles.get(repoPath)
      if (localFile) {
        const files = [localFile]
        localItems.set(itemId, {
          id: itemId,
          kind: 'file',
          label: repoPath,
          files,
          signature: signatureOfFiles(files)
        })
      }
      if (remoteFile) {
        const files = [remoteFile]
        remoteItems.set(itemId, {
          id: itemId,
          kind: 'file',
          label: repoPath,
          files,
          signature: signatureOfFiles(files)
        })
      }
    }

    return { localItems, remoteItems, blockedIds, preserveRemote }
  }

  // ========== 冲突候选（内容寻址对象存在 .hundun-sync/objects） ==========

  function storedFiles (files) {
    return (files || []).map(file => ({
      path: file.path,
      sha256: file.sha256,
      size: Number(file.size) || 0
    }))
  }

  function candidateSnapshot (item) {
    if (!item) return { exists: false, signature: '', files: [] }
    return {
      exists: true,
      signature: item.signature,
      files: storedFiles(item.files)
    }
  }

  async function materializeCandidate (item, side) {
    if (!item) return
    for (const file of item.files) {
      if (side === 'local') {
        await ensureObjectFromLocalFile(file.sha256, file.abs || path.join(userDataDir, file.path))
      } else {
        await ensureObjectFromRemoteFile(file)
      }
    }
  }

  function conflictPaths (record) {
    const paths = new Set(Array.isArray(record.paths) ? record.paths : [])
    for (const file of record.local?.files || []) paths.add(file.path)
    for (const file of record.cloud?.files || []) paths.add(file.path)
    return [...paths].sort()
  }

  async function buildConflictRecord ({ id, kind, label, reason, localItem, remoteItem, existing }) {
    if (localItem) await materializeCandidate(localItem, 'local')
    if (remoteItem) await materializeCandidate(remoteItem, 'remote')
    const now = new Date().toISOString()
    const local = candidateSnapshot(localItem)
    const cloud = candidateSnapshot(remoteItem)
    const record = {
      id,
      kind: kind || localItem?.kind || remoteItem?.kind || 'file',
      label: label || localItem?.label || remoteItem?.label || id.replace(/^file:/, ''),
      reason: reason || existing?.reason || 'both-changed',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      paths: [],
      local,
      cloud
    }
    record.paths = conflictPaths(record)
    return record
  }

  async function refreshConflictRecord (record, localItem, remoteItem) {
    const next = { ...record }
    let changed = false
    const recordedLocal = record.local?.exists ? record.local.signature : ''
    const recordedCloud = record.cloud?.exists ? record.cloud.signature : ''
    const localSig = localItem?.signature || ''
    // 另一台设备刚看到冲突时，它的工作区通常正好等于某一端候选；
    // 不能把“来自另一台设备的那一端快照”误当成新改动覆盖掉。
    const localIsKnownCandidate = localSig === recordedLocal || localSig === recordedCloud
    if (localItem && !localIsKnownCandidate && localSig !== recordedLocal) {
      await materializeCandidate(localItem, 'local')
      next.local = candidateSnapshot(localItem)
      changed = true
    }
    const remoteSig = remoteItem?.signature || ''
    const remoteIsKnownCandidate = remoteSig === recordedLocal || remoteSig === recordedCloud
    if (remoteItem && !remoteIsKnownCandidate && remoteSig !== recordedCloud) {
      await materializeCandidate(remoteItem, 'remote')
      next.cloud = candidateSnapshot(remoteItem)
      changed = true
    }
    if (!changed) return record
    next.updatedAt = new Date().toISOString()
    next.paths = conflictPaths(next)
    return next
  }

  async function loadRemoteConflictRegistry (remoteEntries) {
    const entry = remoteEntries.get(CONFLICTS_FILE)
    if (!entry) {
      return { registry: normalizeConflictRegistry(null), exists: false, fingerprint: '' }
    }
    const buffer = await readRemoteBlobBuffer(entry.sha)
    let parsed = null
    try { parsed = JSON.parse(buffer.toString('utf8')) } catch (_) { parsed = null }
    const registry = normalizeConflictRegistry(parsed)
    const objectEntries = new Map()
    for (const [rel, item] of remoteEntries) {
      if (rel.startsWith(OBJECTS_PREFIX)) objectEntries.set(rel.slice(OBJECTS_PREFIX.length), item)
    }
    const referenced = new Set()
    for (const conflict of registry.conflicts) {
      for (const candidate of [conflict.local, conflict.cloud]) {
        for (const file of candidate?.files || []) referenced.add(file.sha256)
      }
    }
    for (const sha of referenced) {
      if (!sha || fs.existsSync(conflictObjectPath(sha))) continue
      const objectEntry = objectEntries.get(`${sha}.bin`)
      if (!objectEntry) continue
      const content = await readRemoteBlobBuffer(objectEntry.sha)
      await ensureObjectFromBuffer(sha, content)
    }
    return { registry, exists: true, fingerprint: registryFingerprint(registry) }
  }

  async function candidateAsItem (record, strategy) {
    const candidate = strategy === 'local' ? record.local : record.cloud
    if (!candidate.exists) return null
    const files = []
    for (const file of candidate.files) {
      const source = conflictObjectPath(file.sha256)
      if (!fs.existsSync(source) || await hashFile(source) !== file.sha256) {
        throw new gitService.GitError('CONFLICT_OBJECT_MISSING', `冲突版本内容缺失: ${file.path}`)
      }
      files.push({ ...file, sha: await hashLocalFileToGit(source) })
    }
    return { id: record.id, kind: record.kind, label: record.label, files, signature: signatureOfFiles(files) }
  }

  // ========== 合成提交（不依赖 git merge，不把冲突标记写进工作区） ==========

  async function hashLocalFileToGit (abs) {
    const res = await git(['hash-object', '-w', '--', abs])
    if (!res.ok) throw new gitService.GitError('HASH_OBJECT_FAILED', '写入本地文件对象失败', res.stderr)
    return res.stdout.trim()
  }

  async function buildSyntheticTree ({ scopes, remoteCommit, remoteEntries, finalItems, preserveRemote, registry }) {
    const matcher = activeScopeMatcher(scopes)
    const removePaths = new Set([
      '.gitignore',
      SYNC_META_DIR,
      ...matcher.exact,
      ...matcher.prefixes.map(prefix => prefix.replace(/\/$/, ''))
    ])
    const tmpIndex = path.join(syncDir, `.sync-index-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`)
    const tmpRegistry = `${tmpIndex}.json`
    const env = { GIT_INDEX_FILE: tmpIndex }
    const idxGit = async (args) => {
      const res = await git(args, { env })
      if (!res.ok) throw new gitService.GitError('INDEX_FAILED', '构造同步结果失败', res.stderr)
      return res
    }
    try {
      if (remoteCommit) await idxGit(['read-tree', remoteCommit])
      else await idxGit(['read-tree', '--empty'])
      if (removePaths.size) {
        await idxGit(['rm', '--cached', '-r', '-f', '--ignore-unmatch', '-q', '--', ...removePaths])
      }

      for (const repoPath of preserveRemote) {
        const entry = remoteEntries.get(repoPath)
        if (!entry) continue
        await idxGit(['update-index', '--add', '--cacheinfo', `${entry.mode || '100644'},${entry.sha},${repoPath}`])
      }

      const ignoreSha = await hashLocalFileToGit(path.join(userDataDir, '.gitignore'))
      await idxGit(['update-index', '--add', '--cacheinfo', `100644,${ignoreSha},.gitignore`])

      const localPathCache = new Map()
      for (const item of finalItems.values()) {
        for (const file of item.files || []) {
          let blobSha = file.sha
          if (file.source !== 'remote' || !blobSha) {
            const abs = path.join(userDataDir, file.path)
            if (!localPathCache.has(abs)) {
              if (await hashFile(abs) !== file.sha256) {
                throw new gitService.GitError('WORKSPACE_CHANGED', `本地文件在同步扫描后变化: ${file.path}`)
              }
              localPathCache.set(abs, await hashLocalFileToGit(abs))
            }
            blobSha = localPathCache.get(abs)
          }
          await idxGit(['update-index', '--add', '--cacheinfo', `100644,${blobSha},${file.path}`])
        }
      }

      await fsp.writeFile(tmpRegistry, JSON.stringify(normalizeConflictRegistry(registry), null, 2), { mode: 0o600 })
      const conflictsSha = await hashLocalFileToGit(tmpRegistry)
      await idxGit(['update-index', '--add', '--cacheinfo', `100644,${conflictsSha},${CONFLICTS_FILE}`])

      const objectShas = new Set()
      for (const conflict of registry.conflicts) {
        for (const candidate of [conflict.local, conflict.cloud]) {
          for (const file of candidate?.files || []) objectShas.add(file.sha256)
        }
      }
      for (const sha of objectShas) {
        const abs = conflictObjectPath(sha)
        if (!fs.existsSync(abs)) {
          const objectEntry = remoteEntries.get(`${OBJECTS_PREFIX}${sha}.bin`)
          if (objectEntry) {
            await ensureObjectFromBuffer(sha, await readRemoteBlobBuffer(objectEntry.sha))
          }
        }
        if (!fs.existsSync(abs)) continue
        const objectSha = await hashLocalFileToGit(abs)
        await idxGit(['update-index', '--add', '--cacheinfo', `100644,${objectSha},${OBJECTS_PREFIX}${sha}.bin`])
      }

      const writeTree = await idxGit(['write-tree'])
      return writeTree.stdout.trim()
    } finally {
      try { fs.unlinkSync(tmpIndex) } catch (_) {}
      try { fs.unlinkSync(tmpRegistry) } catch (_) {}
    }
  }

  async function commitForTree (tree, remoteCommit, message) {
    if (remoteCommit) {
      const remoteTree = await git(['rev-parse', `${remoteCommit}^{tree}`])
      if (remoteTree.ok && remoteTree.stdout.trim() === tree) {
        return { commit: remoteCommit, committed: false }
      }
    }
    const commit = await commitTree(tree, remoteCommit, message)
    return { commit, committed: true }
  }

  async function updateLocalBranch (branch, commit) {
    if (!commit) return
    const ref = await git(['update-ref', `refs/heads/${branch}`, commit])
    if (!ref.ok) throw new gitService.GitError('UPDATE_REF_FAILED', '更新本地分支失败', ref.stderr)
    const read = await git(['read-tree', commit])
    if (!read.ok) throw new gitService.GitError('READ_TREE_FAILED', '同步本地索引失败', read.stderr)
  }

  async function stageWorkspaceChanges ({ deletes, writes }, localFiles) {
    const staged = []
    const cleanup = async () => {
      for (const item of staged) {
        if (item.write) await fsp.rm(item.temp, { force: true }).catch(() => {})
        if (!item.needsRecovery) await fsp.rm(item.backup, { force: true }).catch(() => {})
      }
    }
    const verify = async (repoPath, target, expected) => {
      const stat = await fsp.lstat(target).catch(error => {
        if (error.code !== 'ENOENT') throw error
        return null
      })
      if ((stat && !stat.isFile()) || Boolean(stat) !== Boolean(expected) ||
        (stat && await hashFile(target) !== expected.sha256)) {
        throw new gitService.GitError('WORKSPACE_CHANGED', `本地同步目标在扫描后变化: ${repoPath}`)
      }
      return stat
    }
    try {
      for (const change of [...writes, ...[...deletes].map(repoPath => ({ path: repoPath }))]) {
        const repoPath = change.path
        const target = await workspacePath(repoPath)
        const expected = localFiles.get(repoPath)
        if (change.sha && change.sha256 === expected?.sha256) continue
        if (!change.sha && !expected) continue
        const stat = await verify(repoPath, target, expected)
        await fsp.mkdir(path.dirname(target), { recursive: true })
        const temp = path.join(path.dirname(target), `.hundun-sync-${randomUUID()}.tmp`)
        const item = { repoPath, target, temp, expected, backup: `${temp}.bak`, write: !!change.sha }
        staged.push(item)
        if (stat) await fsp.copyFile(target, item.backup)
        if (item.write) {
          const buffer = await readRemoteBlobBuffer(change.sha)
          if (sha256(buffer) !== change.sha256) throw new gitService.GitError('WORKSPACE_CHANGED', `同步快照校验失败: ${repoPath}`)
          await fsp.writeFile(temp, buffer, { mode: stat ? stat.mode & 0o777 : 0o644 })
        }
      }
    } catch (error) {
      await cleanup()
      throw error
    }
    return {
      cleanup,
      apply: async () => {
        for (const item of staged) {
          await workspacePath(item.repoPath)
          await verify(item.repoPath, item.target, item.expected)
        }
        const applied = []
        try {
          for (const item of staged) {
            if (item.write) await fsp.rename(item.temp, item.target)
            else await fsp.unlink(item.target)
            applied.push(item)
          }
        } catch (error) {
          for (const item of applied.reverse()) {
            try {
              if (item.expected) await fsp.rename(item.backup, item.target)
              else await fsp.unlink(item.target)
            } catch (_) {
              item.needsRecovery = true
            }
          }
          throw error
        }
        return applied.length
      }
    }
  }

  function resultFinalFiles (result) {
    const action = result?.action
    if (!result || action === 'delete') return []
    if (action === 'conflict') {
      return result?.remote?.files
        ? result.remote.files.map(file => ({ ...file, source: 'remote' }))
        : []
    }
    if (action === 'cloud') {
      return result.remote?.files
        ? result.remote.files.map(file => ({ ...file, source: 'remote' }))
        : []
    }
    if (action === 'local') {
      return result.local?.files
        ? result.local.files.map(file => ({ ...file, source: 'local' }))
        : []
    }
    return result.local?.files
      ? result.local.files.map(file => ({ ...file, source: 'local' }))
      : []
  }

  function buildWorkspaceOps (resultMap, localItems, finalItems, scopes, preserveRemote) {
    const deletes = new Set()
    const writes = []
    const writeSeen = new Set()
    const retainedPaths = new Set(preserveRemote)
    const assetPrefixes = contentAddressedAssetPrefixes(scopes)
    const canDelete = (repoPath) => !retainedPaths.has(repoPath) && !assetPrefixes.some(prefix => repoPath.startsWith(prefix))
    for (const item of finalItems.values()) {
      for (const file of item.files || []) retainedPaths.add(file.path)
    }
    for (const [id, result] of resultMap) {
      const localItem = localItems.get(id) || result.local || null
      const action = result.action
      if (action === 'conflict') continue
      if (action === 'delete') {
        for (const file of localItem?.files || []) {
          if (canDelete(file.path)) deletes.add(file.path)
        }
        continue
      }
      if (action === 'cloud') {
        const finalPaths = new Set((result.remote?.files || []).map(file => file.path))
        for (const file of localItem?.files || []) {
          if (!finalPaths.has(file.path) && canDelete(file.path)) deletes.add(file.path)
        }
        for (const file of result.remote?.files || []) {
          if (!file.sha || writeSeen.has(file.path)) continue
          writeSeen.add(file.path)
          writes.push({ path: file.path, sha: file.sha, sha256: file.sha256 })
        }
        continue
      }
      if (action === 'local') {
        const finalPaths = new Set((result.local?.files || []).map(file => file.path))
        for (const file of localItem?.files || []) {
          if (!finalPaths.has(file.path) && canDelete(file.path)) deletes.add(file.path)
        }
      }
    }
    return { deletes, writes }
  }

  async function prepareCollection (cfg) {
    await ensureRepo(cfg.branch)
    if (cfg.scopes.plugins.includes('fast-image')) {
      await workspacePath('plugins/fast-image/file')
      await workspacePath('plugins/fast-image/edits')
      await new FastImageService(path.join(userDataDir, 'plugins', 'fast-image')).prepareLibraryForSync()
    }
    return writeIgnoreFile(cfg.scopes)
  }

  async function scanCollection (scopes, remoteEntries, oversizeReport) {
    const [localScan, remoteScan] = await Promise.all([
      scanLocalFiles(scopes),
      scanRemoteFiles(scopes, remoteEntries)
    ])

    const mergedSkipped = new Map()
    for (const item of [...oversizeReport, ...localScan.skipped, ...remoteScan.skipped]) {
      if (!mergedSkipped.has(item.path)) mergedSkipped.set(item.path, item)
    }
    const skippedPaths = new Set([...mergedSkipped.keys()].map(item => item.replace(/^\//, '')))

    const items = await buildItemMaps({
      localFiles: localScan.files,
      remoteFiles: remoteScan.files,
      scopes,
      skippedPaths
    })
    return { ...items, localFiles: localScan.files, skipped: [...mergedSkipped.values()] }
  }

  async function performSyncInternal (cfg, { push = true, forcedResolutions = null, mode = 'sync' } = {}) {
    const oversizeReport = await prepareCollection(cfg)
    const remoteCommit = await fetchRemoteCommit(cfg)
    const remoteEntries = await listRemoteEntries(remoteCommit)
    const { localItems, remoteItems, localFiles, blockedIds, preserveRemote, skipped } =
      await scanCollection(cfg.scopes, remoteEntries, oversizeReport)

    const baseline = readBaseline(cfg)
    const localRegistry = baseline.sameTarget && remoteCommit ? readLocalConflictRegistry() : normalizeConflictRegistry(null)
    const remoteConflicts = await loadRemoteConflictRegistry(remoteEntries)
    const remoteMetaUnchanged = remoteConflicts.exists
      ? baseline.conflictFingerprint !== null && baseline.conflictFingerprint === remoteConflicts.fingerprint
      : baseline.conflictFingerprint === null || baseline.conflictFingerprint === ''

    const pending = new Map()
    for (const record of remoteConflicts.registry.conflicts) pending.set(record.id, record)
    if (remoteMetaUnchanged) {
      for (const record of localRegistry.conflicts) {
        if (!pending.has(record.id)) pending.set(record.id, record)
      }
    }

    const forced = new Map()
    if (forcedResolutions instanceof Map) {
      for (const [id, { strategy, record }] of forcedResolutions) {
        const current = pending.get(id)
        if (!current || blockedIds.has(id) ||
          current.local.signature !== record.local.signature || current.cloud.signature !== record.cloud.signature) {
          throw new gitService.GitError('CONFLICT_CHANGED', '冲突版本已变化，请先重新同步再选择')
        }
        pending.delete(id)
        forced.set(id, { strategy, record })
      }
    }

    const matchesScope = activeScopeMatcher(cfg.scopes).matches
    const isIgnored = scopeIgnoreChecker(cfg.scopes)
    const converged = []
    for (const [id, record] of [...pending]) {
      if (blockedIds.has(id) || !conflictInScope(record, cfg.scopes)) {
        for (const repoPath of conflictPaths(record)) {
          if (matchesScope(repoPath) && !isIgnored(repoPath)) preserveRemote.add(repoPath)
        }
        continue
      }
      const previous = baseline.conflictLocalVersions[id]
      const localSignature = localItems.get(id)?.signature || ''
      const remoteSignature = remoteItems.get(id)?.signature || ''
      if (previous?.createdAt === record.createdAt && previous.signature !== localSignature && localSignature === remoteSignature) {
        pending.delete(id)
        converged.push({
          id,
          winner: 'cloud',
          signature: remoteSignature,
          losingSignature: record.local.signature,
          createdAt: record.createdAt,
          resolvedAt: new Date().toISOString()
        })
        continue
      }
      const refreshed = await refreshConflictRecord(record, localItems.get(id) || null, remoteItems.get(id) || null)
      pending.set(id, refreshed)
    }

    const baseItems = new Map()
    for (const [id, item] of Object.entries(remoteCommit ? baseline.items : {})) {
      if (!item) continue
      baseItems.set(id, { id, ...item })
    }

    const mergeableLocal = [...localItems.values()].filter(item => !pending.has(item.id) && !forced.has(item.id) && !blockedIds.has(item.id))
    const mergeableRemote = [...remoteItems.values()].filter(item => !pending.has(item.id) && !forced.has(item.id) && !blockedIds.has(item.id))
    const mergeableBase = new Map([...baseItems].filter(([id, item]) => !pending.has(id) &&
      !forced.has(id) && !blockedIds.has(id) &&
      item.files.some(file => matchesScope(file.path) && !isIgnored(file.path))))
    const merged = mergeItemSets({ local: mergeableLocal, remote: mergeableRemote, base: mergeableBase })

    const primaryFile = (item) => item?.files?.[0]
    const renameKey = (item) => {
      const file = primaryFile(item)
      return file && `${path.posix.dirname(file.path)}\0${file.sha256}`
    }
    const addedLocalHashes = new Set(mergeableLocal.filter(item => !mergeableBase.has(item.id)).map(renameKey))
    const addedRemoteHashes = new Set(mergeableRemote.filter(item => !mergeableBase.has(item.id)).map(renameKey))

    const results = new Map()
    for (const [id, result] of merged) {
      const resolution = remoteConflicts.registry.resolutions.find(record => record.id === id &&
        record.signature === (result.remote?.signature || '') &&
        record.losingSignature === (result.local?.signature || '') &&
        localRegistry.conflicts.some(conflict => conflict.id === id && conflict.createdAt === record.createdAt))
      if (resolution) {
        results.set(id, { ...result, action: result.remote ? 'cloud' : 'delete' })
      } else if (result.reason === 'deleted-local' && result.remote && addedLocalHashes.has(renameKey(result.base))) {
        results.set(id, { ...result, action: 'cloud' })
      } else if (result.reason === 'deleted-cloud' && result.local && addedRemoteHashes.has(renameKey(result.base))) {
        results.set(id, { ...result, action: 'local' })
      } else if (result.action === 'conflict') {
        const record = await buildConflictRecord({
          id,
          kind: result.local?.kind || result.remote?.kind || 'file',
          label: result.local?.label || result.remote?.label || id.replace(/^file:/, ''),
          reason: result.reason,
          localItem: result.local,
          remoteItem: result.remote,
          existing: pending.get(id)
        })
        pending.set(id, record)
        results.set(id, { ...result, action: 'conflict' })
      } else {
        results.set(id, result)
      }
    }

    for (const id of pending.keys()) {
      if (!results.has(id)) {
        results.set(id, {
          id,
          action: 'conflict',
          local: localItems.get(id) || null,
          remote: remoteItems.get(id) || null
        })
      }
    }

    const resolutionEntries = new Map()
    for (const item of [...remoteConflicts.registry.resolutions, ...localRegistry.resolutions, ...converged]) {
      if (item && item.id) resolutionEntries.set(`${item.id}:${item.resolvedAt || ''}`, item)
    }
    for (const [id, { strategy, record }] of forced) {
      const localItem = localItems.get(id) || null
      const remoteItem = remoteItems.get(id) || null
      const chosen = await candidateAsItem(record, strategy)
      const knownSignatures = new Set([record.local.signature, record.cloud.signature])
      if ((localItem && !knownSignatures.has(localItem.signature)) ||
        (remoteItem && remoteItem.signature !== record.cloud.signature) ||
        (!remoteItem && record.cloud.exists)) {
        throw new gitService.GitError('CONFLICT_CHANGED', '冲突版本已变化，请先重新同步再选择')
      }
      results.set(id, {
        id,
        action: chosen ? 'cloud' : 'delete',
        forced: true,
        local: localItem,
        remote: chosen
      })
      resolutionEntries.set(`${id}:${Date.now()}`, {
        id,
        winner: strategy,
        signature: chosen?.signature || '',
        losingSignature: strategy === 'local' ? record.cloud.signature : record.local.signature,
        createdAt: record.createdAt,
        resolvedAt: new Date().toISOString()
      })
    }

    const registry = normalizeConflictRegistry({
      schema: 1,
      conflicts: [...pending.values()],
      resolutions: [...resolutionEntries.values()]
        .sort((first, second) => String(second.resolvedAt || '').localeCompare(String(first.resolvedAt || '')))
        .slice(0, MAX_RESOLUTIONS)
    })
    const finalItems = new Map()
    for (const [id, result] of results) {
      finalItems.set(id, { files: resultFinalFiles(result) })
    }

    const tree = await buildSyntheticTree({
      scopes: cfg.scopes,
      remoteCommit,
      remoteEntries,
      finalItems,
      preserveRemote,
      registry
    })
    const commitResult = await commitForTree(
      tree,
      remoteCommit,
      `HundunDesktop 同步 ${new Date().toISOString()}`
    )

    const workspaceOps = buildWorkspaceOps(results, localItems, finalItems, cfg.scopes, preserveRemote)
    const workspace = await stageWorkspaceChanges(workspaceOps, localFiles)
    let pushed = false
    let localChanged
    try {
      if (push && commitResult.commit) {
        const pushRes = await git(['push', authUrlFor(cfg), `${commitResult.commit}:refs/heads/${cfg.branch}`])
        if (!pushRes.ok) {
          const text = `${pushRes.stderr}${pushRes.stdout}`
          if (/non-fast-forward|\[rejected\]|fetch first/i.test(text)) {
            return {
              ok: false,
              code: 'REJECTED',
              message: '云端在同步期间产生了新提交，请再同步一次',
              skipped,
              untracked: [],
              conflicts: localRegistry.conflicts.filter(record => conflictInScope(record, cfg.scopes)).map(publicConflict)
            }
          }
          throw gitService.classifyNetworkError(pushRes, cfg)
        }
        pushed = true
      }
      localChanged = await workspace.apply()
    } finally {
      await workspace.cleanup()
    }

    await updateLocalBranch(cfg.branch, commitResult.commit)
    writeLocalConflictRegistry(registry)

    const nextBaselineItems = remoteCommit ? { ...baseline.items } : {}
    for (const [id, result] of results) {
      if (result.action === 'conflict') continue
      if (blockedIds.has(id)) continue
      if (!push && (result.action === 'local' || (result.action === 'delete' && result.remote))) continue
      if (result.action === 'delete') {
        delete nextBaselineItems[id]
        continue
      }
      const chosen = result.action === 'cloud' ? result.remote : result.local
      if (!chosen) {
        delete nextBaselineItems[id]
        continue
      }
      nextBaselineItems[id] = {
        kind: chosen.kind || 'file',
        label: chosen.label || id.replace(/^file:/, ''),
        signature: chosen.signature,
        files: storedFiles(chosen.files)
      }
    }

    const resultingFingerprint = registryFingerprint(registry)
    writeBaseline({
      target: baseline.target,
      items: nextBaselineItems,
      conflictLocalVersions: Object.fromEntries([...pending].flatMap(([id, record]) => {
        if (blockedIds.has(id) || !conflictInScope(record, cfg.scopes)) return []
        return [[id, { createdAt: record.createdAt, signature: localItems.get(id)?.signature || '' }]]
      })),
      conflictFingerprint: push && pushed ? resultingFingerprint : remoteConflicts.fingerprint
    })

    const conflicts = [...pending.values()]
      .filter(record => conflictInScope(record, cfg.scopes)).map(publicConflict)
    const changedPaths = commitResult.committed
      ? (await (async () => {
          if (remoteCommit) {
            const diff = await git(['diff', '--name-only', remoteCommit, commitResult.commit])
            return diff.ok ? diff.stdout.split('\n').filter(Boolean) : []
          }
          return [...finalItems.values()].flatMap(item => item.files.map(file => file.path))
        })())
      : []

    return {
      ok: true,
      code: conflicts.length ? 'CONFLICT' : 'OK',
      committed: commitResult.committed,
      pushed,
      pushedFiles: changedPaths.length,
      updated: localChanged > 0,
      changed: localChanged,
      remoteEmpty: !remoteCommit,
      skipped,
      untracked: [],
      conflicts,
      treeChanged: commitResult.committed,
      mode
    }
  }

  // ---------- 对外: 状态 ----------

  async function countPendingForConfig (cfg) {
    if (!isRepo()) return 0
    try {
      const { files } = await scanLocalFiles(cfg.scopes)
      const matcher = activeScopeMatcher(cfg.scopes)
      const baseline = readBaseline(cfg)
      const baseFiles = new Map()
      for (const item of Object.values(baseline.items || {})) {
        for (const file of item?.files || []) baseFiles.set(file.path, file.sha256)
      }
      let count = 0
      for (const [repoPath, file] of files) {
        if (baseFiles.get(repoPath) !== file.sha256) count++
      }
      for (const repoPath of baseFiles.keys()) {
        if (matcher.matches(repoPath) && !files.has(repoPath)) count++
      }
      return count
    } catch (_) {
      return 0
    }
  }

  async function status () {
    const cfg = readConfig()
    const plugins = listPlugins()
    const gitInfo = await gitService.detectGit(false)
    const conflictRegistry = readLocalConflictRegistry()
    const state = {
      ok: true,
      config: publicConfig(cfg),
      hasToken: hasToken(),
      gitAvailable: gitInfo.available,
      gitVersion: gitInfo.version || '',
      initialized: isRepo(),
      pendingChanges: 0,
      plugins,
      conflicts: cfg.enabled && readBaseline(cfg).sameTarget
        ? conflictRegistry.conflicts.filter(record => conflictInScope(record, cfg.scopes)).map(publicConflict)
        : []
    }
    if (gitInfo.available && isRepo()) {
      try {
        state.pendingChanges = await countPendingForConfig(cfg)
      } catch (_) {
        state.pendingChanges = 0
      }
    }
    return state
  }

  async function detectGit (refresh) {
    const info = await gitService.detectGit(!!refresh)
    return { ok: true, gitAvailable: info.available, gitVersion: info.version || '' }
  }

  // ---------- 对外: 配置 ----------

  async function updateConfig (patch = {}, runAutoSync = task => task()) {
    return withLock(async () => {
      const cfg = readConfig()
      const next = { ...cfg }
      if (patch.scopes) next.scopes = normalizeScopes({ ...cfg.scopes, ...patch.scopes })
      if (patch.branch !== undefined) next.branch = normalizeBranch(patch.branch)
      if (patch.enabled !== undefined) next.enabled = !!patch.enabled
      if (patch.token !== undefined) {
        const saved = saveToken(patch.token)
        next.tokenStorage = saved.tokenStorage
      }
      writeConfig(next)

      let autoSync = null
      if (patch.scopes && next.remoteUrl && next.enabled) {
        const before = cfg.scopes
        const scopeExpanded = (before.settings === false && next.scopes.settings === true) ||
          (before.installedPlugins === false && next.scopes.installedPlugins === true) ||
          next.scopes.plugins.some(id => !before.plugins.includes(id))
        if (scopeExpanded) {
          try {
            const result = await runAutoSync(() => performSyncInternal(next, { push: true }))
            if (result.ok) {
              writeConfig({ ...next, lastSyncAt: Date.now(), lastResult: result.code.toLowerCase() })
            }
            autoSync = result
          } catch (error) {
            writeConfig({ ...next, lastResult: 'error' })
            autoSync = { ok: false, code: error.code || 'SYNC_FAILED', message: gitService.sanitize(error.message, { token: readToken() }) }
          }
        }
      }

      return {
        ok: true,
        config: publicConfig(readConfig()),
        autoSync,
        conflicts: autoSync?.conflicts || readLocalConflictRegistry().conflicts.map(publicConflict),
        state: await status()
      }
    })
  }

  /** 关联远程仓库 (已有仓库地址)。空库首推, 有内容则合并。 */
  async function linkRemote ({ remoteUrl, username, token, branch, provider } = {}) {
    return withLock(async () => {
      const cfg = readConfig()
      const next = {
        ...cfg,
        enabled: true,
        provider: provider === 'gitee' ? 'gitee' : 'custom',
        remoteUrl: normalizeRemoteUrl(remoteUrl, allowLocalRemote),
        username: String(username || '').trim().slice(0, 100),
        branch: normalizeBranch(branch || cfg.branch),
        createdAt: cfg.createdAt || new Date().toISOString()
      }
      if (token !== undefined) {
        const saved = saveToken(token)
        next.tokenStorage = saved.tokenStorage
      } else if (!cfg.tokenStorage) {
        next.tokenStorage = null
      }
      writeConfig(next)
      try {
        await ensureRepo(next.branch)
        writeIgnoreFile(next.scopes)
        const result = await performSyncInternal(next, { push: true })
        writeConfig({ ...next, lastSyncAt: Date.now(), lastResult: result.ok ? result.code.toLowerCase() : 'error' })
        return {
          ok: result.ok,
          code: result.code,
          state: await status(),
          conflicts: result.conflicts || [],
          skipped: result.skipped || [],
          untracked: result.untracked || [],
          message: result.message
        }
      } catch (error) {
        writeConfig({ ...next, lastResult: 'error' })
        throw error
      }
    })
  }

  /**
   * 断开云端仓库绑定 (决策75) —— 把状态退回"还没关联仓库"，但**什么都不删**:
   *  - 访问令牌保留 (token.bin 与原 tokenStorage 不动)，下次「创建并关联」可直接复用
   *  - 本地 .git 与已入库文件保留 (不 reset / 不 clean / 不 rm)，重连后历史还在
   *  - 只抹掉"绑定关系": remoteUrl / provider / username / createdAt / enabled / 上次同步记录
   *    (branch 与 scopes 属于用户的同步偏好，与绑定无关，保留)
   */
  async function unlinkRemote () {
    return withLock(async () => {
      const cfg = readConfig()
      if (!cfg.remoteUrl && !cfg.enabled) {
        return { ok: true, code: 'NOT_LINKED', already: true, tokenKept: hasToken(), state: await status() }
      }
      const previous = gitService.publicRemoteUrl(cfg.remoteUrl)
      const next = {
        ...cfg,
        enabled: false,
        provider: 'custom',
        remoteUrl: '',
        username: '',
        createdAt: null,
        lastSyncAt: null,
        lastResult: null
      }
      writeConfig(next)
      log('[Sync] 已断开云端仓库绑定 (令牌与本地数据均保留)')
      return {
        ok: true,
        code: 'OK',
        unlinkedRemote: previous,
        tokenKept: hasToken(),
        state: await status()
      }
    })
  }

  // ---------- 对外: 预览 / 同步 ----------

  async function preview () {
    const cfg = readConfig()
    if (!cfg.remoteUrl) return { ok: false, code: 'NOT_LINKED', message: '尚未关联远程仓库' }
    return withLock(async () => {
      const gitInfo = await gitService.detectGit(false)
      if (!gitInfo.available) return { ok: false, code: 'NO_GIT', message: '未检测到 git，请先安装 git' }
      const info = await previewInternal(cfg)
      return { ok: true, ...info }
    })
  }

  async function syncInternal (cfg) {
    return performSyncInternal(cfg, { push: true })
  }

  async function sync () {
    const cfg = readConfig()
    if (!cfg.remoteUrl) return { ok: false, code: 'NOT_LINKED', message: '尚未关联远程仓库' }
    if (!cfg.enabled) return { ok: false, code: 'DISABLED', message: '仓库同步未启用' }
    return withLock(async () => {
      const gitInfo = await gitService.detectGit(false)
      if (!gitInfo.available) return { ok: false, code: 'NO_GIT', message: '未检测到 git，请先安装 git' }
      try {
        const result = await performSyncInternal(cfg, { push: true })
        writeConfig({ ...cfg, lastSyncAt: Date.now(), lastResult: result.ok ? result.code.toLowerCase() : 'error' })
        return { ...result, state: await status() }
      } catch (error) {
        writeConfig({ ...cfg, lastResult: 'error' })
        throw error
      }
    })
  }

  // ---------- 对外: 四个显式动作 (拉取 / 推送 / 云端覆盖本地 / 本地覆盖云端) ----------
  //

  function assertReady (cfg) {
    if (!cfg.remoteUrl) throw new gitService.GitError('NOT_LINKED', '尚未关联远程仓库')
    if (!cfg.enabled) throw new gitService.GitError('DISABLED', '仓库同步未启用')
  }

  async function makeBackupTag (label, commit) {
    const ts = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, '').replace('T', '-')
    const name = `hundun-backup-${label}-${ts}-${randomUUID().slice(0, 8)}`
    const res = await git(['tag', name, commit])
    if (!res.ok) throw new gitService.GitError('BACKUP_FAILED', '创建覆盖前备份失败', res.stderr)
    return name
  }

  /**
   * fetch 远端分支，并判断云端到底有没有内容。
   * 只靠 stderr 正则不够：远端是本地目录、或裸仓库没有该分支时，
   * git 可能静默成功且不写 FETCH_HEAD —— 所以再验一次 FETCH_HEAD。
   */
  async function fetchRemoteCommit (cfg) {
    const url = authUrlFor(cfg)
    const res = await git(['fetch', '--prune', url, cfg.branch])
    if (!res.ok) {
      const text = `${res.stderr}${res.stdout}`
      if (/couldn't find remote ref|no such remote ref|Remote branch .* not found/i.test(text)) {
        return null
      }
      throw gitService.classifyNetworkError(res, cfg)
    }
    const head = await git(['rev-parse', '--verify', '--quiet', 'FETCH_HEAD'])
    return head.ok ? head.stdout.trim() || null : null
  }

  /** 用给定 tree 造一个提交（parent 可选），返回 commit SHA */
  async function commitTree (tree, parent, message) {
    const args = ['commit-tree', tree]
    if (parent) args.push('-p', parent)
    args.push('-m', message)
    const res = await git([...COMMIT_IDENTITY, ...args])
    if (!res.ok) throw new gitService.GitError('COMMIT_TREE_FAILED', '构造覆盖提交失败', res.stderr)
    return res.stdout.trim()
  }

  /** 从云端拉取到本地: 三方集合合并, 不推送；冲突项留待逐项裁决。 */
  async function pull () {
    const cfg = readConfig()
    assertReady(cfg)
    return withLock(async () => {
      try {
        const result = await performSyncInternal(cfg, { push: false, mode: 'pull' })
        const code = result.remoteEmpty ? 'EMPTY_REMOTE' : result.code
        writeConfig({ ...cfg, lastSyncAt: Date.now(), lastResult: code === 'EMPTY_REMOTE' ? 'ok' : code.toLowerCase() })
        return {
          ...result,
          code,
          updated: result.remoteEmpty ? false : result.updated,
          changed: result.remoteEmpty ? 0 : result.changed
        }
      } catch (error) {
        writeConfig({ ...cfg, lastResult: 'error' })
        throw error
      }
    })
  }

  /** 手动推送到云端: 先做一次安全集合合并（不覆盖云端独有内容/冲突），再推送。 */
  async function pushOnly () {
    const cfg = readConfig()
    assertReady(cfg)
    return withLock(async () => {
      try {
        const result = await performSyncInternal(cfg, { push: true, mode: 'push' })
        writeConfig({ ...cfg, lastSyncAt: Date.now(), lastResult: result.ok ? result.code.toLowerCase() : 'error' })
        return { ...result, pushed: result.pushedFiles || 0 }
      } catch (error) {
        writeConfig({ ...cfg, lastResult: 'error' })
        throw error
      }
    })
  }

  async function overwriteLocal () {
    return overwriteScope(false)
  }

  async function overwriteRemote () {
    return overwriteScope(true)
  }

  async function overwriteScope (toCloud) {
    return withLock(async () => {
      const cfg = readConfig()
      assertReady(cfg)
      const oversizeReport = await prepareCollection(cfg)
      const remoteCommit = await fetchRemoteCommit(cfg)
      if (!toCloud && !remoteCommit) {
        return { ok: false, code: 'EMPTY_REMOTE', message: '云端还没有可用的内容，没有东西可以覆盖到本地' }
      }
      const remoteEntries = await listRemoteEntries(remoteCommit)
      const { localItems, remoteItems, localFiles, preserveRemote, skipped } =
        await scanCollection(cfg.scopes, remoteEntries, oversizeReport)
      const remoteConflicts = await loadRemoteConflictRegistry(remoteEntries)
      const localRegistry = readBaseline(cfg).sameTarget ? readLocalConflictRegistry() : normalizeConflictRegistry(null)
      const remotePending = new Set(remoteConflicts.registry.conflicts.map(record => record.id))
      const localPending = new Set(localRegistry.conflicts.map(record => record.id))
      const pending = new Set([...remotePending, ...localPending])
      const results = new Map()
      for (const id of new Set([...localItems.keys(), ...remoteItems.keys()])) {
        const local = localItems.get(id)
        const remote = remoteItems.get(id)
        const action = pending.has(id) ? 'conflict' : toCloud ? (local ? 'local' : 'delete') : (remote ? 'cloud' : 'delete')
        results.set(id, { action, local, remote })
      }
      const finalItems = new Map([...results].map(([id, result]) => [id, { files: resultFinalFiles(result) }]))
      const label = toCloud ? 'remote' : 'local'
      let backupCommit = toCloud ? remoteCommit : null
      if (!backupCommit) {
        const backupTree = await buildSyntheticTree({
          scopes: cfg.scopes,
          remoteCommit: null,
          remoteEntries: new Map(),
          finalItems: localItems,
          preserveRemote: new Set(),
          registry: localRegistry
        })
        backupCommit = await commitTree(backupTree, null, 'HundunDesktop 覆盖前备份')
      }
      const backup = await makeBackupTag(`before-${label}-overwrite`, backupCommit)
      if (toCloud) {
        const tree = await buildSyntheticTree({
          scopes: cfg.scopes, remoteCommit, remoteEntries, finalItems, preserveRemote, registry: remoteConflicts.registry
        })
        const { commit, committed } = await commitForTree(tree, remoteCommit, 'HundunDesktop 本地覆盖云端')
        const push = await git(['push', authUrlFor(cfg), `${commit}:refs/heads/${cfg.branch}`])
        if (!push.ok) throw gitService.classifyNetworkError(push, cfg)
        writeConfig({ ...cfg, lastSyncAt: Date.now(), lastResult: 'ok' })
        return { ok: true, code: 'OK', backup, committed, skipped, untracked: [] }
      }

      const ops = buildWorkspaceOps(results, localItems, finalItems, cfg.scopes, preserveRemote)
      const workspace = await stageWorkspaceChanges(ops, localFiles)
      try {
        const changed = await workspace.apply()
        await updateLocalBranch(cfg.branch, remoteCommit)
        writeConfig({ ...cfg, lastSyncAt: Date.now(), lastResult: 'ok' })
        return { ok: true, code: 'OK', backup, changed, deleted: [...ops.deletes], skipped }
      } finally {
        await workspace.cleanup()
      }
    })
  }

  // ---------- 对外: 冲突覆盖（只按文件取值, 不做整体 reset） ----------
  // 与上面两个「完全覆盖」的区别: 完全覆盖是"范围内整树镜像替换"（不合并、不弹冲突），
  // 冲突覆盖只处理 merge 之后仍冲突的那几个文件，按文件二选一，其余已合并的保持原样。

  async function resolveConflicts (input) {
    const payload = typeof input === 'string' ? { strategy: input } : (input && typeof input === 'object' ? input : {})
    const strategy = payload.strategy || payload.choice
    const targetId = payload.id || payload.conflictId || payload.itemId || ''
    return withLock(async () => {
      const cfg = readConfig()
      assertReady(cfg)
      const conflicts = readBaseline(cfg).sameTarget
        ? readLocalConflictRegistry().conflicts.filter(record => conflictInScope(record, cfg.scopes))
        : []
      if (strategy === 'later' || strategy === 'defer') {
        return {
          ok: true,
          code: 'DEFERRED',
          resolved: [],
          conflicts: conflicts.map(publicConflict)
        }
      }
      if (!['local', 'cloud'].includes(strategy)) {
        throw new gitService.GitError('BAD_STRATEGY', '未知的冲突处理方式')
      }
      const targets = targetId
        ? conflicts.filter(item => item.id === targetId)
        : conflicts
      if (!targets.length) {
        return {
          ok: false,
          code: 'NO_CONFLICT',
          message: '当前没有待解决的冲突',
          resolved: [],
          conflicts: conflicts.map(publicConflict)
        }
      }

      const forced = new Map(targets.map(record => [record.id, { strategy, record }]))
      try {
        const result = await performSyncInternal(cfg, { push: true, forcedResolutions: forced, mode: 'resolve' })
        writeConfig({ ...cfg, lastSyncAt: Date.now(), lastResult: result.ok ? result.code.toLowerCase() : 'error' })
        return {
          ok: result.ok,
          code: result.code,
          resolved: result.ok ? [...forced.keys()] : [],
          conflicts: result.conflicts || [],
          state: await status(),
          message: result.message
        }
      } catch (error) {
        writeConfig({ ...cfg, lastResult: 'error' })
        throw error
      }
    })
  }

  // ---------- 对外: Gitee 代建仓库 ----------

  async function fetchJson (url, init) {
    if (!fetchImpl) throw new gitService.GitError('NO_FETCH', '当前运行环境不支持网络请求')
    let res
    try {
      res = await fetchImpl(url, {
        ...init,
        headers: { Accept: 'application/json', ...(init && init.headers) }
      })
    } catch (_) {
      throw new gitService.GitError('GITEE_FAILED', '无法连接 Gitee，请检查网络后重试')
    }
    let body = null
    try {
      body = await res.json()
    } catch (_) {
      body = null
    }
    return { status: res.status, ok: res.ok, body }
  }

  async function listGiteeRepos (token) {
    const repos = []
    for (let page = 1; page <= 20; page++) {
      const res = await fetchJson(
        `${GITEE_API}/user/repos?access_token=${encodeURIComponent(token)}&per_page=100&page=${page}`
      )
      if (!res.ok || !Array.isArray(res.body)) {
        throw new gitService.GitError('GITEE_FAILED', `读取 Gitee 仓库列表失败 (HTTP ${res.status})`)
      }
      repos.push(...res.body)
      if (res.body.length < 100) break
    }
    return repos
  }

  function giteeRepoTarget (repo) {
    const fullName = String(repo.full_name || repo.path_with_namespace || `${repo.owner?.login || ''}/${repo.name || ''}`).replace(/^\/+/, '')
    return {
      name: String(repo.name || fullName.split('/').pop() || ''),
      fullName,
      owner: String(repo.owner?.login || repo.namespace?.path || fullName.split('/')[0] || ''),
      remoteUrl: fullName ? `https://gitee.com/${fullName}.git` : '',
      description: String(repo.description || ''),
      createdAt: repo.created_at || repo.createdAt || null,
      private: repo.private !== false
    }
  }

  /**
   * 用令牌在 Gitee 上代建仓库 (默认私有)，成功后直接关联。
   * @param {{token?:string, name?:string, description?:string, private?:boolean}} opts
   */
  async function createGiteeRepo (optsIn = {}) {
    const token = String(optsIn.token || readToken() || '').trim()
    if (!token) throw new gitService.GitError('NO_TOKEN', '请先填写 Gitee 访问令牌')
    const baseName = 'hundun-data'
    const isPrivate = optsIn.private !== false

    // 1) 取当前账号 (确认令牌有效 + 拿到 login 拼 clone 地址)
    const me = await fetchJson(`${GITEE_API}/user?access_token=${encodeURIComponent(token)}`)
    if (!me.ok || !me.body || !me.body.login) {
      throw new gitService.GitError('BAD_TOKEN', '令牌无效或没有权限（请确认勾选 projects 权限）')
    }
    const login = String(me.body.login)
    if (!/^[\w.-]+$/.test(login)) throw new gitService.GitError('BAD_TOKEN', 'Gitee 账号标识无效')

    // 2) 一个 Gitee 账号只对应一个程序数据仓库：先找已有程序仓库，绝不自动造 -2/-3…
    const description = String(optsIn.description || 'HundunDesktop 用户数据').trim()
    const repos = await listGiteeRepos(token)
    const appRepos = repos
      .map(giteeRepoTarget)
      .filter(repo => /^[\w.-]+\/[\w.-]+$/.test(repo.fullName) && repo.owner === login &&
        (repo.description === description || repo.description.startsWith('HundunDesktop 用户数据')))
      .sort((first, second) => String(first.createdAt || '').localeCompare(String(second.createdAt || '')))

    const requestedFullName = String(optsIn.fullName || '').trim()
    const picked = requestedFullName
      ? appRepos.find(repo => repo.fullName.toLowerCase() === requestedFullName.toLowerCase())
      : appRepos.length === 1 ? appRepos[0] : null
    if (requestedFullName && !picked) {
      throw new gitService.GitError('GITEE_REPO_NOT_FOUND', '选择的仓库不在当前账号的程序仓库列表中')
    }

    if (!picked && appRepos.length > 1) {
      return {
        ok: false,
        code: 'GITEE_REPO_CHOICE',
        message: '该 Gitee 账号下存在多个程序数据仓库，请选择一个关联（不会自动删除或合并其它仓库）',
        repos: appRepos.map(repo => ({
          name: repo.name,
          fullName: repo.fullName,
          remoteUrl: repo.remoteUrl,
          createdAt: repo.createdAt
        }))
      }
    }

    if (picked) {
      const linked = await linkRemote({
        remoteUrl: picked.remoteUrl,
        token,
        username: login,
        branch: BRANCH_DEFAULT,
        provider: 'gitee'
      })
      return { ...linked, reused: true, name: picked.name, fullName: picked.fullName, remoteUrl: picked.remoteUrl, login, linked }
    }

    // 3) 账号下还没有程序仓库：只尝试固定名字一次；被无关仓库占用时明确报错。
    const created = await fetchJson(`${GITEE_API}/user/repos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_token: token,
        name: baseName,
        path: baseName,
        private: isPrivate,
        has_issues: false,
        has_wiki: false,
        auto_init: false,
        description
      })
    })
    if (created.ok && String(created.body?.full_name).toLowerCase() === `${login}/${baseName}`.toLowerCase()) {
      const remoteUrl = `https://gitee.com/${login}/${baseName}.git`
      const linked = await linkRemote({ remoteUrl, token, username: login, branch: BRANCH_DEFAULT, provider: 'gitee' })
      return {
        ...linked,
        reused: false,
        name: created.body.name || baseName,
        fullName: created.body.full_name,
        remoteUrl,
        login,
        linked
      }
    }
    if (created.status === 400 || created.status === 422) {
      throw new gitService.GitError(
        'GITEE_NAME_TAKEN',
        `无法使用固定仓库名 ${baseName}，请检查是否已被其它仓库占用（HTTP ${created.status}）`
      )
    }
    throw new gitService.GitError('GITEE_FAILED', `创建仓库失败 (HTTP ${created.status})`)
  }

  return {
    userDataDir,
    syncDir,
    // 配置
    readConfig,
    publicConfig,
    updateConfig,
    // 令牌
    hasToken,
    saveToken,
    readToken,
    // 状态
    status,
    detectGit,
    preview,
    // 仓库
    linkRemote,
    unlinkRemote,
    createGiteeRepo,
    sync,
    pull,
    push: pushOnly,
    overwriteLocal,
    overwriteRemote,
    resolveConflicts,
    // 给测试用
    _internal: { buildIgnoreLines, scanOversize, writeIgnoreFile, listPlugins, MAX_FILE_BYTES }
  }
}

// ========== 单例 (主进程用; 才需要 electron) ==========

let _instance = null

function getSyncService () {
  if (_instance) return _instance
  const { app, safeStorage } = require('electron')
  const { resolvePluginsDirs } = require('./paths')
  _instance = createSyncService({
    userDataDir: app.getPath('userData'),
    pluginsDirs: resolvePluginsDirs(),
    safeStorage,
    log: (msg) => console.log(msg)
  })
  return _instance
}

module.exports = {
  createSyncService,
  getSyncService,
  MAX_FILE_BYTES,
  DEFAULT_SCOPES,
  SYNC_DIRNAME
}
