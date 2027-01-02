const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { FastImageService, fastImageExtensions } = require('./fast-image-service')
const { diagnosticCode, recordDiagnostic } = require('./diagnostics')

function pdfAssets(app) {
  const packaged = app.isPackaged
  const root = packaged ? path.join(process.resourcesPath, 'fast-image') : path.join(app.getAppPath(), 'node_modules')
  const pdfjs = path.join(root, 'pdfjs-dist')
  const pdfLib = path.join(root, 'pdf-lib', 'dist', 'pdf-lib.min.js')
  const url = (...pieces) => pathToFileURL(path.join(pdfjs, ...pieces)).href
  return {
    engine: url('legacy', 'build', 'pdf.mjs'),
    worker: url('legacy', 'build', 'pdf.worker.mjs'),
    cmaps: `${url('cmaps')}/`,
    iccs: `${url('iccs')}/`,
    fonts: `${url('standard_fonts')}/`,
    wasm: `${url('wasm')}/`,
    pdfLib
  }
}

function registerFastImageIPC({ app, ipcMain, dialog, BrowserWindow, shell, getPluginId }) {
  const userData = app.getPath('userData')
  const service = new FastImageService(path.join(userData, 'plugins', 'fast-image'))
  const tracked = new WeakSet()
  const opener = shell || require('electron').shell
  const handle = (name, handler) => {
    ipcMain.handle(`fast-image:${name}`, async (event, ...args) => {
      const sender = event.sender
      if (getPluginId(sender) !== 'fast-image' || event.senderFrame?.parent) {
        return { ok: false, error: 'FORBIDDEN' }
      }
      const owner = sender.id
      if (!tracked.has(sender)) {
        tracked.add(sender)
        const window = BrowserWindow.fromWebContents(sender)
        window.on('close', closeEvent => {
          if (!service.documents.has(owner) || sender.isDestroyed() || sender.isCrashed()) return
          closeEvent.preventDefault()
          sender.send('fast-image:close-request')
        })
        sender.once('render-process-gone', () => {
          if (!window.isDestroyed()) window.destroy()
        })
        sender.once('destroyed', () => service.close(owner))
      }
      try {
        const data = await handler(owner, sender, ...args)
        if (sender.isDestroyed()) service.close(owner)
        return { ok: true, data }
      } catch (error) {
        if (name === 'stage' || name === 'write') {
          recordDiagnostic(userData, 'fast-image', error.fastImagePhase || name, diagnosticCode(error, 'IO_ERROR'))
        }
        return { ok: false, error: error.code || 'IO_ERROR' }
      }
    })
  }

  handle('library', () => service.library())
  handle('recent', () => service.recent())
  handle('open-recent', (owner, _sender, key) => service.openRecent(owner, key))
  handle('open', (owner, _sender, file) => service.open(owner, file))
  handle('pick', async (owner, sender) => {
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(sender), {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PDF / PNG / JPEG', extensions: fastImageExtensions }]
    })
    return result.canceled ? [] : result.filePaths
  })
  handle('rename', (_owner, _sender, oldName, newName) => service.rename(oldName, newName))
  handle('trash', (_owner, _sender, name) => service.moveToTrash(name))
  handle('restore', (_owner, _sender, name) => service.restoreFromTrash(name))
  handle('shred', (_owner, _sender, name) => service.shred(name))
  handle('shred-all', () => service.shredAll())
  handle('reorder', (_owner, _sender, view, names) => service.reorder(view, names))
  handle('open-folder', async () => {
    const folder = await service.libraryPath()
    const error = await opener.openPath(folder)
    if (error) throw Object.assign(new Error(error), { code: 'OPEN_FAILED' })
    return folder
  })
  handle('stage', (owner, _sender, id, revision, history) => service.stage(owner, id, revision, history))
  handle('bookmarks', (owner, _sender, id, entries) => service.setBookmarks(owner, id, entries))
  handle('write', (owner, _sender, id, revision, bytes, live) => service.write(owner, id, revision, bytes, live))
  handle('save-diagnostic', (owner, _sender, id, code) => {
    service.document(owner, id)
    if (code === 'ENCODE_FAILED' || code === 'WRITE_STALE') {
      recordDiagnostic(userData, 'fast-image', code === 'ENCODE_FAILED' ? 'encode' : 'write-result', code)
    }
  })
  handle('asset-add', (_owner, _sender, bytes) => service.addAsset(bytes))
  handle('asset-read', (_owner, _sender, id) => service.readAsset(id))
  handle('close', (owner, _sender, id) => service.close(owner, id))
  handle('close-window', (owner, sender) => {
    if (service.documents.has(owner)) return false
    const window = BrowserWindow.fromWebContents(sender)
    setImmediate(() => { if (!window.isDestroyed()) window.close() })
    return true
  })
  handle('pdf-assets', () => pdfAssets(app))
}

module.exports = { registerFastImageIPC }
