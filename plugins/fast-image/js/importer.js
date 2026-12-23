(() => {
  const supportedExtensions = ['.pdf', '.jpg', '.jpeg', '.png']
  const importsApi = () => (window.hundun && window.hundun.imports) || null

  const baseName = value => String(value || '').split(/[\\/]/).pop() || ''

  const isSupportedPath = (target) => {
    const name = baseName(target).toLowerCase()
    return supportedExtensions.some(extension => name.endsWith(extension))
  }

  const filePathOf = (file) => {
    if (!file) return null
    try {
      const webUtils = require('electron').webUtils
      if (webUtils && typeof webUtils.getPathForFile === 'function') {
        const value = webUtils.getPathForFile(file)
        if (value) return value
      }
    } catch (_) { /* Electron 旧版无 webUtils */ }
    return typeof file.path === 'string' && file.path ? file.path : null
  }

  const isDirPath = (target) => {
    try { return require('node:fs').statSync(target).isDirectory() } catch (_) { return false }
  }

  const isFilePath = (target) => {
    try { return require('node:fs').statSync(target).isFile() } catch (_) { return false }
  }

  const uriToPath = (value) => {
    try {
      const text = String(value || '').trim()
      if (!text || text.startsWith('#')) return null
      if (text.startsWith('file://')) {
        try { return require('node:url').fileURLToPath(text) } catch (_) {}
      }
      return text.startsWith('/') || /^[A-Za-z]:[\\/]/.test(text) ? text : null
    } catch (_) {
      return null
    }
  }

  const pathsFromText = (transfer) => {
    const paths = []
    for (const type of ['text/uri-list', 'text/x-moz-url', 'text/plain']) {
      let value = ''
      try { value = transfer.getData(type) || '' } catch (_) { continue }
      for (const line of String(value).split(/\r?\n/)) {
        const path = uriToPath(line)
        if (path) paths.push(path)
      }
    }
    return paths
  }

  const walkEntry = (entry, output, depth) => new Promise(resolve => {
    if (!entry || depth > 4) { resolve(); return }
    if (entry.isFile) {
      entry.file(file => { output.push(file); resolve() }, () => resolve())
    } else if (entry.isDirectory) {
      const reader = entry.createReader()
      const readBatch = () => reader.readEntries(async batch => {
        if (!batch || batch.length === 0) { resolve(); return }
        for (const child of batch) await walkEntry(child, output, depth + 1)
        readBatch()
      }, () => resolve())
      readBatch()
    } else {
      resolve()
    }
  })

  const snapshotDrop = (transfer) => {
    const paths = []
    const dirs = []
    const entries = []
    const seen = new Set()
    const add = (target) => {
      if (!target || seen.has(target)) return
      seen.add(target)
      if (isDirPath(target)) dirs.push(target)
      else if (isFilePath(target)) paths.push(target)
    }
    for (const file of transfer.files || []) add(filePathOf(file))
    for (const target of pathsFromText(transfer)) add(target)
    if (transfer.items && transfer.items.length) {
      for (const item of transfer.items) {
        if (item.kind !== 'file') continue
        const entry = typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null
        if (entry && entry.isDirectory) entries.push(entry)
      }
    }
    return { paths, dirs, entries }
  }

  const expandDirs = async (dirs, entries) => {
    const api = importsApi()
    const output = []
    for (const dir of dirs || []) {
      if (!api) break
      const found = await api.scanFolder(dir)
      if (Array.isArray(found) && found.length) output.push(...found)
    }
    for (const entry of entries || []) {
      const found = []
      await walkEntry(entry, found, 0)
      for (const file of found) {
        const target = filePathOf(file)
        if (target) output.push(target)
      }
    }
    return output
  }

  function setup({ isEnabled, onPaths, onNone }) {
    let dragDepth = 0
    const hint = document.getElementById('importDropHint')
    const showHint = (visible) => {
      if (hint) hint.hidden = !visible
    }
    const hasFiles = (event) => {
      const transfer = event.dataTransfer
      if (!transfer) return false
      const types = Array.from(transfer.types || [])
      return types.some(type => type === 'Files' || /uri-list|x-moz-url/i.test(type)) ||
        Boolean(transfer.files && transfer.files.length > 0)
    }

    const onDragEnter = (event) => {
      event.preventDefault()
      if (!hasFiles(event) || !isEnabled()) return
      dragDepth++
      showHint(true)
    }
    const onDragOver = (event) => {
      event.preventDefault()
      if (!hasFiles(event)) return
      if (!isEnabled()) {
        try { event.dataTransfer.dropEffect = 'none' } catch (_) {}
        return
      }
      try { event.dataTransfer.dropEffect = 'copy' } catch (_) {}
      dragDepth = Math.max(dragDepth, 1)
      showHint(true)
    }
    const onDragLeave = (event) => {
      dragDepth = Math.max(0, dragDepth - 1)
      const outside = event.clientX <= 0 || event.clientY <= 0 ||
        event.clientX >= window.innerWidth || event.clientY >= window.innerHeight
      if (dragDepth === 0 || outside) {
        dragDepth = 0
        showHint(false)
      }
    }
    const onDrop = async (event) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      event.stopPropagation()
      dragDepth = 0
      showHint(false)
      if (!isEnabled()) return
      const transfer = event.dataTransfer
      if (!transfer) return
      const snapshot = snapshotDrop(transfer)
      if (!snapshot.paths.length && !snapshot.dirs.length && !snapshot.entries.length) {
        if (onNone) onNone()
        return
      }
      const fromDirs = await expandDirs(snapshot.dirs, snapshot.entries)
      const candidates = [...snapshot.paths, ...fromDirs]
      const accepted = []
      const seen = new Set()
      let skipped = 0
      for (const path of candidates) {
        if (!isSupportedPath(path)) {
          skipped++
          continue
        }
        if (seen.has(path)) continue
        seen.add(path)
        accepted.push(path)
      }
      if (!accepted.length) {
        if (onNone) onNone()
        return
      }
      await onPaths(accepted, skipped)
    }

    document.addEventListener('dragenter', onDragEnter, true)
    document.addEventListener('dragover', onDragOver, true)
    document.addEventListener('dragleave', onDragLeave, true)
    document.addEventListener('drop', onDrop, true)
    window.addEventListener('blur', () => {
      dragDepth = 0
      showHint(false)
    })
  }

  window.FastImageImporter = { setup, supportedExtensions }
})()
