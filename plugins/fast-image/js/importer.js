(() => {
  const supportedExtensions = ['.pdf', '.jpg', '.jpeg', '.png']
  const importsApi = () => (window.hundun && window.hundun.imports) || null
  const fs = require('node:fs/promises')
  const path = require('node:path')
  const { fileURLToPath } = require('node:url')
  const uriTypes = ['text/uri-list', 'x-special/gnome-copied-files', 'text/x-moz-url']
  const internalType = 'application/x-fastimage-file'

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

  const uriToPath = (value) => {
    try {
      const text = String(value || '').trim()
      if (!text || text.startsWith('#')) return null
      if (/^file:\/\//i.test(text)) return fileURLToPath(text)
      return path.isAbsolute(text) ? text : null
    } catch (_) {
      return null
    }
  }

  const pathsFromText = (transfer) => {
    const paths = []
    for (const type of [...uriTypes, 'text/plain']) {
      let value = ''
      try { value = transfer.getData(type) || '' } catch (_) { continue }
      for (const line of String(value).split(/[\r\n]+/)) {
        const path = uriToPath(line)
        if (path) paths.push(path)
      }
    }
    return paths
  }

  const walkEntry = (entry, output, depth) => new Promise(resolve => {
    if (!entry || depth > 4 || output.size >= 2000 || entry.name?.startsWith('.')) { resolve(); return }
    if (entry.isFile) {
      entry.file(file => {
        const target = filePathOf(file)
        if (target && isSupportedPath(target)) output.add(path.resolve(target))
        resolve()
      }, () => resolve())
    } else if (entry.isDirectory) {
      const reader = entry.createReader()
      const readBatch = () => reader.readEntries(async batch => {
        if (!batch?.length || output.size >= 2000) { resolve(); return }
        for (const child of batch) await walkEntry(child, output, depth + 1)
        readBatch()
      }, () => resolve())
      readBatch()
    } else {
      resolve()
    }
  })

  const snapshotDrop = (transfer) => {
    const paths = new Set(pathsFromText(transfer))
    const entries = []
    for (const file of transfer.files || []) {
      const target = filePathOf(file)
      if (target) paths.add(target)
    }
    for (const item of transfer.items || []) {
      if (item.kind !== 'file') continue
      const target = filePathOf(item.getAsFile?.())
      if (target) {
        paths.add(target)
      } else {
        const entry = item.webkitGetAsEntry?.()
        if (entry) entries.push(entry)
      }
    }
    return { paths, entries }
  }

  const expandPaths = async ({ paths, entries }) => {
    const api = importsApi()
    const output = new Set()
    for (const target of paths) {
      const normalized = path.resolve(target)
      const stat = await fs.stat(normalized).catch(() => null)
      if (stat?.isDirectory()) {
        try {
          const found = await api?.scanFolder(normalized)
          if (Array.isArray(found)) for (const file of found) output.add(file)
        } catch (error) {
          console.warn('[FastImage] folder scan failed:', error)
        }
      } else if (!stat || stat.isFile()) {
        output.add(normalized)
      }
    }
    for (const entry of entries) await walkEntry(entry, output, 0)
    return output
  }

  function setup({ isEnabled, onPaths, onNone, onBusy }) {
    let dragDepth = 0
    let processingDrop = false
    const hint = document.getElementById('importDropHint')
    const showHint = (visible) => {
      if (hint) hint.hidden = !visible
    }
    const hasFiles = (event) => {
      const transfer = event.dataTransfer
      if (!transfer) return false
      const types = Array.from(transfer.types || [], type => type.toLowerCase())
      return !types.includes(internalType) && (types.includes('files') ||
        types.some(type => uriTypes.includes(type)) ||
        Boolean(transfer.files?.length) || Array.from(transfer.items || []).some(item => item.kind === 'file'))
    }

    const onDragEnter = (event) => {
      event.preventDefault()
      if (!hasFiles(event) || processingDrop || !isEnabled()) return
      dragDepth++
      showHint(true)
    }
    const onDragOver = (event) => {
      event.preventDefault()
      if (!hasFiles(event)) return
      if (processingDrop || !isEnabled()) {
        try { event.dataTransfer.dropEffect = 'none' } catch (_) {}
        return
      }
      try {
        const transfer = event.dataTransfer
        transfer.dropEffect = ['move', 'linkMove'].includes(transfer.effectAllowed) ? 'move' : 'copy'
      } catch (_) {}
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
      dragDepth = 0
      showHint(false)
      event.preventDefault()
      event.stopPropagation()
      if (processingDrop || !isEnabled()) {
        onBusy?.()
        return
      }
      processingDrop = true
      try {
        const candidates = await expandPaths(snapshotDrop(event.dataTransfer))
        const accepted = []
        let skipped = 0
        for (const target of candidates) {
          if (isSupportedPath(target)) accepted.push(target)
          else skipped++
        }
        if (!isEnabled()) {
          onBusy?.()
          return
        }
        if (accepted.length) await onPaths(accepted, skipped)
        else onNone?.()
      } finally {
        processingDrop = false
      }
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
