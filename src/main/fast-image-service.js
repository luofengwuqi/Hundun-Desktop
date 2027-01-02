const fs = require('node:fs/promises')
const { constants } = require('node:fs')
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const { fastImageEditKey, legacyEditKey } = require('./fast-image-paths')

const extensions = { pdf: 'pdf', jpg: 'jpeg', jpeg: 'jpeg', png: 'png' }
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const trashDirName = '.trash'
const orderFileName = '.order.json'
const invalidNamePattern = /[\\/:*?"<>|\x00-\x1f]/
const assetLimit = 128 * 1024 * 1024
const workspaceMarker = /\/FastImageWorkspace\s*\(([0-9a-fA-F-]{36})\)/
const renameRetryDelays = [30, 60, 120, 180]
const renameRetryCodes = new Set(['EPERM', 'EACCES', 'EBUSY'])

function fileError(code) {
  return Object.assign(new Error(code), { code })
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex')
}

function matchesFormat(bytes, format) {
  if (format === 'png') return bytes.subarray(0, 8).equals(pngSignature)
  if (format === 'jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  return bytes.subarray(0, 1024).includes('%PDF-')
}

function matchesImage(bytes) {
  if (bytes.length < 2) return false
  if (bytes.subarray(0, 8).equals(pngSignature)) return true
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true
  const header = bytes.subarray(0, 12).toString('latin1')
  return header.startsWith('GIF87a') || header.startsWith('GIF89a') ||
    (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') ||
    (bytes[0] === 0x42 && bytes[1] === 0x4d)
}

function workspaceIdFromPdf(bytes) {
  const match = Buffer.from(bytes).toString('latin1').match(workspaceMarker)
  return match ? match[1].toLowerCase() : null
}

function validHistory(history) {
  return Boolean(history && Array.isArray(history.actions) && Number.isSafeInteger(history.cursor) &&
    history.cursor >= 0 && history.cursor <= history.actions.length)
}

function normalizeBookmarks(bookmarks) {
  if (!Array.isArray(bookmarks) || bookmarks.length > 20000) return null
  const pages = new Set()
  const result = []
  for (const bookmark of bookmarks) {
    const { page, label } = bookmark || {}
    if (!Number.isSafeInteger(page) || page < 0 || pages.has(page) ||
        typeof label !== 'string' || label.length > 120) return null
    pages.add(page)
    result.push({ page, label: label.trim() })
  }
  return result.sort((first, second) => first.page - second.page)
}

function formatOf(name) {
  const extension = path.extname(String(name || '')).slice(1).toLowerCase()
  return Object.hasOwn(extensions, extension) ? extensions[extension] : null
}

function validateBaseName(name, requireSupported = true) {
  if (typeof name !== 'string' || !name || name === '.' || name === '..' ||
      name !== path.basename(name) || invalidNamePattern.test(name)) {
    throw fileError('INVALID_NAME')
  }
  if (requireSupported && !formatOf(name)) throw fileError('UNSUPPORTED_FORMAT')
  return name
}

async function exists(target) {
  try {
    await fs.access(target)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function freeName(dir, desired) {
  const extension = path.extname(desired)
  const stem = desired.slice(0, desired.length - extension.length)
  let candidate = desired
  let counter = 2
  while (await exists(path.join(dir, candidate))) {
    candidate = `${stem} (${counter})${extension}`
    counter++
  }
  return candidate
}

function sortByOrder(entries, order) {
  const rank = new Map()
  for (const [index, name] of order.entries()) {
    if (!rank.has(name)) rank.set(name, index)
  }
  return entries.sort((first, second) => {
    const firstRank = rank.get(first.name)
    const secondRank = rank.get(second.name)
    if (firstRank !== undefined || secondRank !== undefined) {
      if (firstRank === undefined) return 1
      if (secondRank === undefined) return -1
      return firstRank - secondRank
    }
    return first.name.localeCompare(second.name)
  })
}

async function readJSON(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}

async function renameWithRetry(source, target, beforeRename) {
  for (let attempt = 0; ; attempt++) {
    if (beforeRename) await beforeRename()
    try {
      await fs.rename(source, target)
      return
    } catch (error) {
      if (!renameRetryCodes.has(error.code) || attempt >= renameRetryDelays.length) throw error
      await new Promise(resolve => setTimeout(resolve, renameRetryDelays[attempt]))
    }
  }
}

async function atomicWrite(file, data, mode = 0o600, beforeRename) {
  const temporary = path.join(path.dirname(file), `.fast-image-${randomUUID()}.tmp`)
  const handle = await fs.open(temporary, 'wx', mode)
  try {
    try {
      await handle.writeFile(data)
      await handle.sync()
    } finally {
      await handle.close()
    }
    await renameWithRetry(temporary, file, beforeRename)
  } catch (error) {
    await fs.unlink(temporary).catch(() => {})
    throw error
  }
}

function atomicJSON(file, value) {
  return atomicWrite(file, JSON.stringify(value))
}

class FastImageService {
  constructor(root) {
    this.root = root
    this.libraryRoot = path.join(root, 'file')
    this.trashRoot = path.join(this.libraryRoot, trashDirName)
    this.assetsRoot = path.join(root, 'assets')
    this.libraryQueue = `${root}:library`
    this.documents = new Map()
    this.queues = new Map()
  }

  enqueue(key, operation) {
    const previous = this.queues.get(key) || Promise.resolve()
    const current = previous.catch(() => {}).then(operation)
    this.queues.set(key, current)
    return current.finally(() => {
      if (this.queues.get(key) === current) this.queues.delete(key)
    })
  }

  async ensureLibrary() {
    await fs.mkdir(this.trashRoot, { recursive: true })
  }

  async readOrder() {
    const fallback = { schema: 1, active: [], trash: [] }
    try {
      const data = await readJSON(path.join(this.libraryRoot, orderFileName), fallback)
      if (!data || typeof data !== 'object') return fallback
      return {
        schema: 1,
        active: Array.isArray(data.active) ? data.active.filter(name => typeof name === 'string') : [],
        trash: Array.isArray(data.trash) ? data.trash.filter(name => typeof name === 'string') : []
      }
    } catch {
      return fallback
    }
  }

  async writeOrder(order) {
    await atomicJSON(path.join(this.libraryRoot, orderFileName), {
      schema: 1,
      active: order.active,
      trash: order.trash
    })
  }

  async scanEntries(dir) {
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    const files = []
    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue
      const format = formatOf(entry.name)
      if (!format) continue
      files.push({
        name: entry.name,
        path: path.join(dir, entry.name),
        format
      })
    }
    return files
  }

  async library() {
    await this.ensureLibrary()
    const [order, files, trash] = await Promise.all([
      this.readOrder(),
      this.scanEntries(this.libraryRoot),
      this.scanEntries(this.trashRoot)
    ])
    return {
      root: this.libraryRoot,
      files: sortByOrder(files, order.active),
      trash: sortByOrder(trash, order.trash).map(file => ({ ...file, deleted: true }))
    }
  }

  async libraryPath() {
    await this.ensureLibrary()
    return this.libraryRoot
  }

  async relocateEditState(oldPath, newPath) {
    const editsRoot = path.join(this.root, 'edits')
    const oldKey = await this.existingEditKey(oldPath)
    if (!oldKey) return
    const newKey = fastImageEditKey(this.root, newPath)
    if (oldKey === newKey) {
      await this.updateStatePath(path.join(editsRoot, newKey), newPath)
      return
    }
    const oldDir = path.join(editsRoot, oldKey)
    const newDir = path.join(editsRoot, newKey)
    try {
      await fs.access(oldDir)
      if (await exists(newDir)) return
      await fs.mkdir(editsRoot, { recursive: true })
      await fs.rename(oldDir, newDir)
      await this.updateStatePath(newDir, newPath)
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('[FastImage] relocateEditState failed:', error.message)
    }
  }

  async existingEditKey(filePath) {
    const editsRoot = path.join(this.root, 'edits')
    const portable = fastImageEditKey(this.root, filePath)
    if (await exists(path.join(editsRoot, portable))) return portable
    const legacy = legacyEditKey(filePath)
    if (legacy !== portable && await exists(path.join(editsRoot, legacy))) {
      await fs.mkdir(editsRoot, { recursive: true })
      await fs.rename(path.join(editsRoot, legacy), path.join(editsRoot, portable))
      await this.updateStatePath(path.join(editsRoot, portable), filePath)
      return portable
    }
    return null
  }

  async updateStatePath(folder, filePath) {
    const stateFile = path.join(folder, 'state.json')
    const state = await readJSON(stateFile, null).catch(() => null)
    const binding = this.statePathBinding(filePath)
    if (!state || state.path === binding) return
    await atomicJSON(stateFile, { ...state, path: binding })
  }

  statePathBinding(filePath) {
    const relative = path.relative(this.root, filePath)
    return relative && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
      ? relative.split(path.sep).join('/')
      : filePath
  }

  async prepareLibraryForSync() {
    for (const entry of await this.scanEntries(this.libraryRoot)) {
      await this.enqueue(entry.path, async () => {
        for (const candidate of new Set([fastImageEditKey(this.root, entry.path), legacyEditKey(entry.path)])) {
          const folder = path.join(this.root, 'edits', candidate)
          for (const target of [folder, path.join(folder, 'state.json')]) {
            const info = await fs.lstat(target).catch(error => {
              if (error.code !== 'ENOENT') throw error
              return null
            })
            if (info?.isSymbolicLink()) throw fileError('INVALID_FILE')
          }
        }
        const key = await this.existingEditKey(entry.path)
        if (key) await this.updateStatePath(path.join(this.root, 'edits', key), entry.path)
      })
    }
  }

  async removeEditState(filePath) {
    const editsRoot = path.join(this.root, 'edits')
    for (const key of new Set([fastImageEditKey(this.root, filePath), legacyEditKey(filePath)])) {
      await fs.rm(path.join(editsRoot, key), { recursive: true, force: true }).catch(error => {
        console.warn('[FastImage] removeEditState failed:', error.message)
      })
    }
  }

  async findWorkspaceState(workspaceId) {
    if (!workspaceId) return null
    const editsRoot = path.join(this.root, 'edits')
    const entries = await fs.readdir(editsRoot, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^[0-9a-f]{64}$/.test(entry.name)) continue
      const dir = path.join(editsRoot, entry.name)
      const stateFile = path.join(dir, 'state.json')
      const state = await readJSON(stateFile, null).catch(() => null)
      if (state?.workspaceId === workspaceId) return { dir, stateFile, state }
    }
    return null
  }

  async addAsset(bytes) {
    if (!bytes || typeof bytes.length !== 'number' || !bytes.length || bytes.length > assetLimit) {
      throw fileError('INVALID_FILE')
    }
    const buffer = Buffer.from(bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes)
    if (!matchesImage(buffer)) throw fileError('UNSUPPORTED_FORMAT')
    const id = digest(buffer)
    await fs.mkdir(this.assetsRoot, { recursive: true })
    const target = path.join(this.assetsRoot, `${id}.bin`)
    if (!(await exists(target))) await atomicWrite(target, buffer, 0o600)
    return { id }
  }

  async readAsset(id) {
    if (typeof id !== 'string' || !/^[0-9a-f]{64}$/.test(id)) throw fileError('NOT_FOUND')
    try {
      return new Uint8Array(await fs.readFile(path.join(this.assetsRoot, `${id}.bin`)))
    } catch (error) {
      if (error.code === 'ENOENT') throw fileError('NOT_FOUND')
      throw error
    }
  }

  async rewriteRecent(oldPath, newPath) {
    await this.enqueue(this.root, async () => {
      const recent = await this.recent()
      const next = []
      let changed = false
      for (const entry of recent) {
        if (entry.path === oldPath) {
          changed = true
          if (newPath) {
            next.push({
              ...entry,
              id: digest(newPath),
              name: path.basename(newPath),
              path: newPath,
              format: formatOf(newPath) || entry.format
            })
          }
        } else if (newPath && entry.path === newPath) {
          changed = true
        } else {
          next.push(entry)
        }
      }
      if (!changed) return
      await fs.mkdir(this.root, { recursive: true })
      await atomicJSON(path.join(this.root, 'recent.json'), next.slice(0, 30))
    })
  }

  async rename(oldName, newName) {
    validateBaseName(oldName)
    validateBaseName(newName)
    if (formatOf(oldName) !== formatOf(newName)) throw fileError('FORMAT_MISMATCH')
    return await this.enqueue(this.libraryQueue, async () => {
      await this.ensureLibrary()
      if (oldName === newName) return { name: newName }
      const source = path.join(this.libraryRoot, oldName)
      const target = path.join(this.libraryRoot, newName)
      const sourceStat = await fs.stat(source).catch(error => {
        if (error.code === 'ENOENT') throw fileError('NOT_FOUND')
        throw error
      })
      if (!sourceStat.isFile()) throw fileError('NOT_FOUND')
      if (await exists(target)) {
        const [realSource, realTarget] = await Promise.all([fs.realpath(source), fs.realpath(target)])
        const caseInsensitive = process.platform === 'win32' || process.platform === 'darwin'
        const sameFile = realSource === realTarget ||
          (caseInsensitive && realSource.toLowerCase() === realTarget.toLowerCase())
        if (!sameFile) {
          throw fileError('EXISTS')
        }
      }
      await fs.rename(source, target)
      const order = await this.readOrder()
      order.active = order.active.map(name => name === oldName ? newName : name)
      await this.writeOrder(order)
      await this.relocateEditState(source, target)
      await this.rewriteRecent(source, target)
      return { name: newName }
    })
  }

  async moveToTrash(name) {
    validateBaseName(name)
    return await this.enqueue(this.libraryQueue, async () => {
      await this.ensureLibrary()
      const source = path.join(this.libraryRoot, name)
      if (!(await exists(source))) throw fileError('NOT_FOUND')
      const diskName = await freeName(this.trashRoot, name)
      const target = path.join(this.trashRoot, diskName)
      await fs.rename(source, target)
      const order = await this.readOrder()
      order.active = order.active.filter(item => item !== name)
      order.trash = [...order.trash.filter(item => item !== diskName), diskName]
      await this.writeOrder(order)
      await this.relocateEditState(source, target)
      await this.rewriteRecent(source, null)
      return { name: diskName }
    })
  }

  async restoreFromTrash(name) {
    validateBaseName(name)
    return await this.enqueue(this.libraryQueue, async () => {
      await this.ensureLibrary()
      const source = path.join(this.trashRoot, name)
      if (!(await exists(source))) throw fileError('NOT_FOUND')
      const restoredName = await freeName(this.libraryRoot, name)
      const target = path.join(this.libraryRoot, restoredName)
      await fs.rename(source, target)
      const order = await this.readOrder()
      order.trash = order.trash.filter(item => item !== name)
      order.active = [...order.active.filter(item => item !== restoredName), restoredName]
      await this.writeOrder(order)
      await this.relocateEditState(source, target)
      return { name: restoredName }
    })
  }

  async shred(name) {
    validateBaseName(name)
    return await this.enqueue(this.libraryQueue, async () => {
      await this.ensureLibrary()
      const target = path.join(this.trashRoot, name)
      if (!(await exists(target))) throw fileError('NOT_FOUND')
      await fs.unlink(target)
      await this.removeEditState(target)
      const order = await this.readOrder()
      order.trash = order.trash.filter(item => item !== name)
      await this.writeOrder(order)
      return { name }
    })
  }

  async shredAll() {
    return await this.enqueue(this.libraryQueue, async () => {
      await this.ensureLibrary()
      const entries = await this.scanEntries(this.trashRoot)
      for (const entry of entries) {
        await fs.unlink(entry.path).catch(error => {
          if (error.code !== 'ENOENT') throw error
        })
        await this.removeEditState(entry.path)
      }
      const order = await this.readOrder()
      order.trash = []
      await this.writeOrder(order)
      return { count: entries.length }
    })
  }

  async reorder(view, names) {
    if (view !== 'active' && view !== 'trash') throw fileError('INVALID_VIEW')
    if (!Array.isArray(names) || names.length > 5000) throw fileError('INVALID_ORDER')
    return await this.enqueue(this.libraryQueue, async () => {
      await this.ensureLibrary()
      const dir = view === 'trash' ? this.trashRoot : this.libraryRoot
      const entries = await this.scanEntries(dir)
      const available = new Map(entries.map(entry => [entry.name, entry]))
      const ordered = []
      const seen = new Set()
      for (const name of names) {
        if (typeof name !== 'string' || seen.has(name) || !available.has(name)) continue
        seen.add(name)
        ordered.push(name)
      }
      const remainder = entries.map(entry => entry.name).filter(name => !seen.has(name)).sort()
      const finalOrder = [...ordered, ...remainder]
      const order = await this.readOrder()
      order[view] = finalOrder
      await this.writeOrder(order)
      return finalOrder
    })
  }

  async recent() {
    return await readJSON(path.join(this.root, 'recent.json'), [])
  }

  async remember(document) {
    await this.enqueue(this.root, async () => {
      const recent = await this.recent()
      const entry = { id: document.key, name: document.name, path: document.path, format: document.format }
      await fs.mkdir(this.root, { recursive: true })
      await atomicJSON(path.join(this.root, 'recent.json'), [
        entry, ...recent.filter(item => item.id !== entry.id)
      ].slice(0, 30))
    })
  }

  async openRecent(owner, key) {
    const entry = (await this.recent()).find(item => item.id === key)
    if (!entry) throw fileError('NOT_FOUND')
    return await this.open(owner, entry.path)
  }

  async open(owner, selectedPath) {
    if (typeof selectedPath !== 'string' || !path.isAbsolute(selectedPath)) throw fileError('NOT_FOUND')
    const source = await fs.realpath(selectedPath)
    const extension = path.extname(source).slice(1).toLowerCase()
    const format = Object.hasOwn(extensions, extension) && extensions[extension]
    if (!format) throw fileError('UNSUPPORTED_FORMAT')

    return await this.enqueue(source, async () => {
      if (!(await fs.stat(source)).isFile()) throw fileError('NOT_FOUND')
      const bytes = await fs.readFile(source)
      if (!matchesFormat(bytes, format)) throw fileError('INVALID_FILE')

      const sourceHash = digest(bytes)
      const editsRoot = path.join(this.root, 'edits')
      const key = await this.existingEditKey(source) || fastImageEditKey(this.root, source)
      let folder = path.join(editsRoot, key)
      let stateFile = path.join(folder, 'state.json')
      let baseFile = path.join(folder, 'original')
      let restored = false
      let archived = false
      let base = bytes
      let state = null
      let corrupt = false
      try {
        state = await readJSON(stateFile, null)
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error
        corrupt = true
      }
      if (!state && !corrupt && format === 'pdf') {
        const markerId = workspaceIdFromPdf(bytes)
        if (markerId) {
          const found = await this.findWorkspaceState(markerId)
          const binding = found?.state?.path
          const bound = typeof binding === 'string' ? path.resolve(this.root, binding) : null
          const boundAlive = typeof bound === 'string' && bound !== source && await exists(bound)
          if (found && found.state.sourceHash === sourceHash && !boundAlive) {
            if (found.dir !== folder) {
              await fs.mkdir(editsRoot, { recursive: true })
              if (await exists(folder)) await fs.rename(folder, `${folder}-recovery-${randomUUID()}`)
              await fs.rename(found.dir, folder)
            }
            stateFile = path.join(folder, 'state.json')
            baseFile = path.join(folder, 'original')
            state = await readJSON(stateFile, null)
          }
        }
      }
      try {
        if (corrupt) throw fileError('RECOVERY_INVALID')
        if (state) {
          if (state.schema !== 1 || !validHistory(state.history)) throw fileError('RECOVERY_INVALID')
          if (state.inFlight?.hash === sourceHash) {
            state.sourceHash = sourceHash
            state.savedRevision = state.inFlight.revision
            state.inFlight = null
            await atomicJSON(stateFile, state)
          }
          if (state.sourceHash !== sourceHash) throw fileError('SOURCE_CHANGED')
          base = state.revision === 0 ? bytes : await fs.readFile(baseFile)
          if (!matchesFormat(base, format) || digest(base) !== state.baseHash) throw fileError('RECOVERY_INVALID')
          restored = state.revision !== 0
          const workspaceId = state.workspaceId || randomUUID()
          const binding = this.statePathBinding(source)
          if (state.workspaceId !== workspaceId || state.path !== binding) {
            state = { ...state, workspaceId, path: binding }
            await atomicJSON(stateFile, state)
          }
        }
      } catch (error) {
        if (!(error instanceof SyntaxError) && !['RECOVERY_INVALID', 'SOURCE_CHANGED', 'ENOENT'].includes(error.code)) {
          throw error
        }
        await fs.rename(folder, `${folder}-recovery-${randomUUID()}`)
        archived = true
        state = null
        base = bytes
      }

      const workspaceId = state?.workspaceId || randomUUID()
      const document = {
        id: randomUUID(),
        key,
        name: path.basename(source),
        path: source,
        format,
        folder,
        stateFile,
        baseFile,
        base,
        hasBase: restored,
        state: state || {
          schema: 1,
          baseHash: sourceHash,
          sourceHash,
          history: { actions: [], cursor: 0 },
          revision: 0,
          savedRevision: 0,
          inFlight: null,
          workspaceId,
          path: this.statePathBinding(source)
        }
      }
      await this.remember(document)
      this.documents.set(owner, document)
      return {
        id: document.id,
        name: document.name,
        path: source,
        format,
        bytes: base,
        archived,
        history: document.state.history,
        revision: document.state.revision,
        savedRevision: document.state.savedRevision,
        workspaceId: document.state.workspaceId,
        bookmarks: format === 'pdf' ? normalizeBookmarks(document.state.bookmarks) || [] : []
      }
    })
  }

  document(owner, id) {
    const document = this.documents.get(owner)
    if (!document || document.id !== id) throw fileError('DOCUMENT_CLOSED')
    return document
  }

  close(owner, id) {
    if (!id || this.documents.get(owner)?.id === id) this.documents.delete(owner)
  }

  async setBookmarks(owner, id, bookmarks) {
    const document = this.document(owner, id)
    const entries = normalizeBookmarks(bookmarks)
    if (document.format !== 'pdf' || !entries) throw fileError('INVALID_BOOKMARKS')
    return await this.enqueue(document.path, async () => {
      const state = { ...document.state, bookmarks: entries }
      await fs.mkdir(document.folder, { recursive: true })
      await atomicJSON(document.stateFile, state)
      document.state = state
      return entries
    })
  }

  async stage(owner, id, revision, history) {
    const document = this.document(owner, id)
    return await this.enqueue(document.path, async () => {
      if (!Number.isSafeInteger(revision) || revision < document.state.revision || !validHistory(history)) {
        throw fileError('INVALID_REVISION')
      }
      if (revision === document.state.revision) return revision
      if (!document.hasBase) {
        await fs.mkdir(document.folder, { recursive: true })
        await atomicWrite(document.baseFile, document.base)
        document.hasBase = true
      }
      const state = { ...document.state, revision, history }
      await atomicJSON(document.stateFile, state)
      document.state = state
      return revision
    })
  }

  async confirmWrite(document, state) {
    const { hash, revision } = state.inFlight
    const saved = { ...state, sourceHash: hash, savedRevision: revision, inFlight: null }
    try {
      await atomicJSON(document.stateFile, saved)
    } catch (error) {
      error.fastImagePhase = 'confirm-write'
      throw error
    }
    document.state = saved
    return saved
  }

  async write(owner, id, revision, output, live = false) {
    const document = this.document(owner, id)
    return await this.enqueue(document.path, async () => {
      let state = document.state
      if (!Number.isSafeInteger(revision) || revision > state.revision ||
        (revision !== state.revision && live !== true)) return { savedRevision: state.savedRevision }
      if (revision <= state.savedRevision) return { savedRevision: state.savedRevision }
      if (!(output instanceof Uint8Array)) throw fileError('INVALID_FILE')
      const bytes = Buffer.from(output.buffer, output.byteOffset, output.byteLength)
      if (!matchesFormat(bytes, document.format)) throw fileError('INVALID_FILE')

      const file = await fs.lstat(document.path)
      if (!file.isFile()) throw fileError('SOURCE_CHANGED')
      if (state.inFlight && digest(await fs.readFile(document.path)) === state.inFlight.hash) {
        state = await this.confirmWrite(document, state)
        if (revision <= state.savedRevision) return { savedRevision: state.savedRevision }
      }
      await fs.access(document.path, constants.W_OK)

      const hash = digest(bytes)
      const inFlight = { hash, revision }
      const writing = { ...state, inFlight }
      try {
        await atomicJSON(document.stateFile, writing)
      } catch (error) {
        error.fastImagePhase = 'prepare-write'
        throw error
      }
      document.state = writing
      try {
        await atomicWrite(document.path, bytes, file.mode & 0o777, async () => {
          if (!(await fs.lstat(document.path)).isFile() ||
              digest(await fs.readFile(document.path)) !== state.sourceHash) {
            throw fileError('SOURCE_CHANGED')
          }
        })
      } catch (error) {
        error.fastImagePhase = 'replace-original'
        throw error
      }
      await this.confirmWrite(document, writing)
      return { savedRevision: revision }
    })
  }
}

module.exports = { FastImageService, fastImageExtensions: Object.keys(extensions) }
