(() => {
  window.__PLUGIN_ID__ ||= 'fast-image'
  const host = window.hundun
  const text = window.fastImageText
  const nodePath = require('node:path')
  const supportedExtensions = new Set(['.pdf', '.jpg', '.jpeg', '.png'])
  const invalidNamePattern = /[\\/:*?"<>|\x00-\x1f]/

  const home = document.getElementById('home')
  const homeFooter = document.getElementById('homeFooter')
  const editorView = document.getElementById('editor')
  const grid = document.getElementById('fileGrid')
  const gridItems = document.createElement('div')
  gridItems.className = 'file-grid-items'
  grid.appendChild(gridItems)
  const search = document.getElementById('search')
  const openButton = document.getElementById('openBtn')
  const trashButton = document.getElementById('trashBtn')
  const folderButton = document.getElementById('folderBtn')
  const refreshButton = document.getElementById('refreshBtn')
  const footerButtons = [openButton, trashButton, folderButton, refreshButton]
  const trashZone = document.getElementById('trashZone')
  const shredderZone = document.getElementById('shredderZone')
  const emptyTrashButton = document.getElementById('emptyTrashBtn')
  const fileCount = document.getElementById('fileCount')
  const homeStatus = document.getElementById('homeStatus')
  const toast = document.getElementById('toast')
  const bookmarkToast = document.getElementById('bookmarkToast')
  const themeToggle = document.getElementById('themeToggle')
  const pinButton = document.getElementById('pinBtn')
  const confirmDialog = document.getElementById('confirmDialog')
  const confirmForm = document.getElementById('confirmForm')
  const confirmTitle = document.getElementById('confirmTitle')
  const confirmMessage = document.getElementById('confirmMessage')
  const confirmCancel = document.getElementById('confirmCancel')
  const confirmOk = document.getElementById('confirmOk')

  let toastTimer
  let bookmarkToastTimer
  let files = []
  let trash = []
  let libraryRoot = ''
  let view = 'active'
  let active = 0
  let selectedRow = 0
  let footerIndex = 0
  let opening = false
  let importing = false
  let pendingClose = null
  let renamingName = null
  let draggingName = null
  let confirmResolver = null
  let visibleFiles = []
  let fileColumns = 3
  let fileRowStep = 58
  let draggingIndex = -1
  let scrollFrame = null
  const cards = new Map()
  let themePreference = localStorage.getItem('fast-image-theme')
  let hostTheme = host.host.initialTheme || null
  let localThemeChanged = false

  async function call(method, ...args) {
    const result = await host.fastImage[method](...args)
    if (!result.ok) throw Object.assign(new Error(result.error), { code: result.error })
    return result.data
  }

  function isSupportedName(name) {
    return supportedExtensions.has(nodePath.extname(String(name || '')).toLowerCase())
  }

  function formatKind(name) {
    const extension = nodePath.extname(String(name || '')).toLowerCase()
    return extension === '.jpg' || extension === '.jpeg' ? 'jpeg' : extension.slice(1)
  }

  function showToast(label, values) {
    if (['bookmarkAdded', 'bookmarkExists', 'bookmarkFailed'].includes(label)) {
      clearTimeout(bookmarkToastTimer)
      bookmarkToast.classList.toggle('toast-success', label === 'bookmarkAdded')
      bookmarkToast.textContent = text(label, values)
      bookmarkToast.hidden = false
      bookmarkToastTimer = setTimeout(() => { bookmarkToast.hidden = true }, 3800)
      return
    }
    showToastMessage(text(label, values))
  }

  function showToastMessage(message) {
    clearTimeout(toastTimer)
    toast.hidden = false
    toast.classList.toggle('editor-toast', !editorView.hidden)
    toast.textContent = message
    toastTimer = setTimeout(() => { toast.hidden = true }, 3800)
  }

  function report(error, label, values) {
    if (error) console.warn('[FastImage]', error)
    if (['UNSUPPORTED_FORMAT', 'INVALID_FILE'].includes(error?.code) || error?.name === 'InvalidPDFException') label = 'badFile'
    showToast(label, values)
  }

  function playSound(name) {
    try {
      if (host.host && host.host.playSound) host.host.playSound(name).catch(() => {})
    } catch (_) {}
  }

  const editor = new window.FastImageEditor({ call, report, askConfirm, back: () => leaveEditor(false) })
  const preferencesReady = editor.loadPreferences().catch(error => console.warn('[FastImage]', error))

  function currentEntries() {
    return view === 'trash' ? trash : files
  }

  function filterEntries() {
    const filter = search.value.trim().toLowerCase()
    const entries = currentEntries()
    return filter ? entries.filter(file => file.searchName.includes(filter)) : entries
  }

  function indexEntries(entries) {
    return Array.isArray(entries) ? entries.map(file => ({ ...file, searchName: file.name.toLowerCase() })) : []
  }

  function formatLabel(file) {
    const format = String(file.format || nodePath.extname(file.name).slice(1)).toLowerCase()
    return format === 'jpeg' ? 'JPG' : format.toUpperCase()
  }

  function updateFooterFocus() {
    footerButtons.forEach((button, index) => {
      button.classList.toggle('btn-focused', selectedRow === 1 && index === footerIndex)
    })
  }

  function updateFooter() {
    const total = currentEntries().length
    fileCount.textContent = view === 'trash'
      ? text('footerDeleted', { count: total })
      : text('footerFiles', { count: total })
    trashButton.classList.toggle('active', view === 'trash')
    const trashTitle = view === 'trash' ? text('backToFiles') : text('showDeleted')
    trashButton.title = trashTitle
    trashButton.setAttribute('aria-label', trashTitle)
    trashZone.hidden = view === 'trash'
    shredderZone.hidden = view !== 'trash'
    emptyTrashButton.hidden = view !== 'trash'
    updateFooterFocus()
  }

  function renderEmptyState() {
    const empty = document.createElement('div')
    empty.className = 'empty-state'
    if (search.value.trim()) {
      const icon = document.createElement('div')
      icon.className = 'empty-icon'
      icon.textContent = '⌕'
      const label = document.createElement('div')
      label.className = 'empty-text'
      label.textContent = text('noMatch')
      empty.append(icon, label)
      return empty
    }
    const icon = document.createElement('div')
    icon.className = 'empty-icon'
    icon.textContent = view === 'trash' ? '🗑️' : '🖼️'
    const label = document.createElement('div')
    label.className = 'empty-text'
    label.textContent = view === 'trash' ? text('emptyTrash') : text('emptyImages')
    const hint = document.createElement('div')
    hint.className = 'empty-hint'
    hint.textContent = view === 'trash' ? text('emptyTrashHint') : text('emptyHint')
    empty.append(icon, label, hint)
    if (view === 'active') {
      empty.classList.add('empty-action')
      empty.title = text('importTitle')
      empty.addEventListener('click', () => openPicker())
    }
    return empty
  }

  function renderFiles(list = filterEntries()) {
    visibleFiles = list
    active = window.FastImageModel.clamp(active, 0, Math.max(0, visibleFiles.length - 1))
    cards.clear()
    gridItems.replaceChildren()

    if (!visibleFiles.length) gridItems.appendChild(renderEmptyState())
    updateGridLayout()
    updateFooter()
  }

  function createCard(file, index) {
    const card = document.createElement('div')
    card.className = 'file-card'
    card.dataset.fileName = file.name
    card.dataset.index = index
    card.draggable = true
    card.setAttribute('role', 'button')
    card.tabIndex = -1
    card.classList.toggle('selected', selectedRow === 0 && index === active)
    card.classList.toggle('dragging', draggingName === file.name)
    card.classList.toggle('is-deleted', view === 'trash')
    card.title = file.path

    const format = document.createElement('strong')
    format.className = 'file-format'
    format.textContent = formatLabel(file)
    const label = document.createElement('span')
    label.className = 'file-name'
    label.textContent = file.name
    card.append(format, label)

    if (view === 'trash') {
      const badge = document.createElement('span')
      badge.className = 'file-deleted-badge'
      badge.textContent = text('deletedBadge')
      card.appendChild(badge)
    } else {
      const renameButton = document.createElement('button')
      renameButton.type = 'button'
      renameButton.className = 'file-rename-btn'
      renameButton.title = text('rename')
      renameButton.setAttribute('aria-label', text('rename'))
      renameButton.textContent = '✎'
      renameButton.addEventListener('click', event => {
        event.preventDefault()
        event.stopPropagation()
        startRename(file)
      })
      card.appendChild(renameButton)
    }

    card.addEventListener('click', () => {
      if (renamingName) return
      selectCard(index)
      if (view === 'trash') restoreFile(file)
      else openLibraryFile(file.path)
    })
    card.addEventListener('focus', () => selectCard(index))
    card.addEventListener('dragstart', event => {
      if (renamingName) {
        event.preventDefault()
        return
      }
      draggingName = file.name
      draggingIndex = index
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', file.name)
        event.dataTransfer.setData('application/x-fastimage-file', file.name)
      }
      card.classList.add('dragging')
    })
    card.addEventListener('dragend', () => {
      clearDrag()
      trashZone.classList.remove('drag-over')
      shredderZone.classList.remove('drag-over')
    })
    return card
  }

  function clearDrag() {
    cards.get(draggingIndex)?.classList.remove('dragging')
    draggingName = null
    draggingIndex = -1
  }

  function positionCard(card, index) {
    card.style.setProperty('--row', Math.floor(index / fileColumns))
    card.style.setProperty('--column', index % fileColumns)
  }

  function updateGridLayout() {
    if (home.hidden) return
    const style = getComputedStyle(grid)
    const columns = Number(style.getPropertyValue('--file-columns'))
    const height = parseFloat(style.getPropertyValue('--file-row-height'))
    const fileGap = parseFloat(style.getPropertyValue('--file-gap'))
    fileRowStep = height + fileGap
    if (fileColumns !== columns) {
      fileColumns = columns
      for (const [index, card] of cards) positionCard(card, index)
    }
    const rows = Math.ceil(visibleFiles.length / fileColumns)
    gridItems.style.height = rows ? `${rows * fileRowStep - fileGap}px` : ''
    renderGridWindow()
  }

  function renderGridWindow() {
    if (!visibleFiles.length || home.hidden) return
    const firstRow = Math.max(0, Math.floor(grid.scrollTop / fileRowStep) - 2)
    const lastRow = Math.ceil((grid.scrollTop + grid.clientHeight) / fileRowStep) + 2
    const start = firstRow * fileColumns
    const end = Math.min(lastRow * fileColumns, visibleFiles.length)
    const focused = Number(document.activeElement?.closest('.file-card')?.dataset.index)
    for (const [index, card] of cards) {
      if ((index >= start && index < end) || index === focused || index === draggingIndex) continue
      card.remove()
      cards.delete(index)
    }
    let next = null
    for (const [index, card] of cards) {
      if (index >= end && (!next || index < Number(next.dataset.index))) next = card
    }
    for (let index = end - 1; index >= start; index--) {
      let card = cards.get(index)
      if (!card) {
        card = createCard(visibleFiles[index], index)
        positionCard(card, index)
        cards.set(index, card)
        gridItems.insertBefore(card, next)
      }
      next = card
    }
  }

  function selectCard(index, focus = false) {
    if (!visibleFiles.length) return
    const previous = cards.get(active)
    selectedRow = 0
    active = window.FastImageModel.clamp(index, 0, visibleFiles.length - 1)
    if (focus && !cards.has(active)) {
      grid.scrollTop = Math.floor(active / fileColumns) * fileRowStep
      renderGridWindow()
    }
    const card = cards.get(active)
    if (previous !== card) previous?.classList.remove('selected')
    card?.classList.add('selected')
    updateFooterFocus()
    if (focus) card?.focus()
  }

  function focusFooterButton(index, focusDom = true) {
    selectedRow = 1
    footerIndex = window.FastImageModel.clamp(index, 0, footerButtons.length - 1)
    cards.get(active)?.classList.remove('selected')
    updateFooterFocus()
    if (focusDom) {
      const button = footerButtons[footerIndex]
      if (button && !button.disabled) button.focus()
    }
  }

  async function refreshLibrary({ preserveSelection = true, selectName = null } = {}) {
    try {
      const previous = selectName || (preserveSelection ? visibleFiles[active]?.name : null)
      const data = await call('library')
      files = indexEntries(data.files)
      trash = indexEntries(data.trash)
      libraryRoot = data.root || ''
      const list = filterEntries()
      const nextIndex = previous ? list.findIndex(file => file.name === previous) : -1
      active = nextIndex >= 0 ? nextIndex : Math.min(active, Math.max(0, list.length - 1))
      renderFiles()
      return data
    } catch (error) {
      report(error, 'openFailed')
      return null
    }
  }

  function setBusy(busy) {
    openButton.disabled = busy
    trashButton.disabled = busy
    folderButton.disabled = busy
    refreshButton.disabled = busy
  }

  async function importPaths(paths, { skipped = 0, autoOpenSingle = true } = {}) {
    if (opening || importing || !Array.isArray(paths) || !paths.length) return
    importing = true
    setBusy(true)
    homeStatus.textContent = text('importing')
    const imported = []
    let failed = 0
    let retained = 0
    let openTarget = null
    try {
      if (!libraryRoot) await refreshLibrary({ preserveSelection: false })
      if (!libraryRoot) {
        showToast('importFailed', { count: paths.length })
        return
      }
      const seen = new Set()
      for (const source of paths) {
        if (typeof source !== 'string' || !source || seen.has(source)) continue
        seen.add(source)
        const resolved = nodePath.resolve(source)
        if (!nodePath.relative(libraryRoot, nodePath.dirname(resolved))) {
          imported.push({ name: nodePath.basename(resolved), path: resolved })
          continue
        }
        let result = null
        try {
          if (host.imports && host.imports.importFile) result = await host.imports.importFile(resolved, '')
        } catch (error) {
          console.warn('[FastImage] import failed:', error)
        }
        if (result && result.ok && result.name) {
          imported.push({ name: result.name, path: nodePath.join(libraryRoot, result.name) })
          if (result.sourceRetained) retained++
        } else {
          failed++
        }
      }

      if (imported.length) {
        view = 'active'
        search.value = ''
        await refreshLibrary({ preserveSelection: false, selectName: imported[0].name })
      } else {
        await refreshLibrary()
      }
      const messages = []
      if (imported.length) messages.push(text('imported', { count: imported.length }))
      if (failed) messages.push(text('importFailed', { count: failed }))
      if (skipped) messages.push(text('importSkipped', { count: skipped }))
      if (retained) messages.push(text('importSourceRetained', { count: retained }))
      if (messages.length) showToastMessage(messages.join(' · '))
      if (imported.length === 1 && autoOpenSingle) openTarget = imported[0].path
    } finally {
      importing = false
      setBusy(false)
      homeStatus.textContent = ''
    }
    if (openTarget) await openLibraryFile(openTarget)
  }

  async function openPicker() {
    if (opening || importing) return
    let picked
    try {
      picked = await call('pick')
    } catch (error) {
      report(error, 'openFailed')
      return
    }
    const paths = Array.isArray(picked) ? picked : (picked ? [picked] : [])
    if (!paths.length) return
    const accepted = []
    let skipped = 0
    for (const filePath of paths) {
      if (isSupportedName(filePath)) accepted.push(filePath)
      else skipped++
    }
    if (!accepted.length) {
      showToast('importNone')
      return
    }
    await importPaths(accepted, { skipped, autoOpenSingle: true })
  }

  async function openLibraryFile(filePath) {
    if (opening || importing || editor.document) return
    opening = true
    setBusy(true)
    homeStatus.textContent = text('opening')
    let file
    let documentModel
    try {
      if (host.host.setEditing && !(await host.host.setEditing(true))) return
      file = await call('open', filePath)
      documentModel = new window.FastImageModel.ImageDocument(file, {
        getAsset: id => call('assetRead', id)
      })
      await documentModel.load(() => call('pdfAssets'))
      await preferencesReady
      home.hidden = true
      homeFooter.hidden = true
      editorView.hidden = false
      editor.open(documentModel)
      if (file.archived) report(null, 'archived')
    } catch (error) {
      if (documentModel) await documentModel.dispose().catch(() => {})
      if (file) await call('close', file.id).catch(() => {})
      home.hidden = false
      homeFooter.hidden = false
      editorView.hidden = true
      report(error, 'openFailed')
      await refreshLibrary()
    } finally {
      opening = false
      setBusy(false)
      homeStatus.textContent = ''
      if (!editor.document) {
        await host.host.setEditing?.(false)
        renderFiles()
      }
      if (pendingClose) {
        const { nativeClose } = pendingClose
        pendingClose = null
        await leaveEditor(true, nativeClose)
      }
    }
  }

  async function leaveEditor(closeWindow, nativeClose = false, { allowRecovery = true } = {}) {
    if (opening) {
      if (closeWindow) pendingClose = { nativeClose: nativeClose || Boolean(pendingClose?.nativeClose) }
      return
    }
    if (editor.document && (confirmDialog.open || !(await editor.close({ allowRecovery })))) return
    await host.host.setEditing?.(false)
    home.hidden = false
    homeFooter.hidden = false
    editorView.hidden = true
    if (nativeClose) {
      await call('closeWindow')
    } else {
      await refreshLibrary()
      if (closeWindow) await host.host.returnToParent()
    }
  }

  async function toggleTrashView() {
    if (opening || importing) return
    await refreshLibrary()
    view = view === 'trash' ? 'active' : 'trash'
    active = 0
    search.value = ''
    search.blur()
    renderFiles()
    playSound('click')
  }

  async function openFolder() {
    if (opening || importing) return
    try {
      await call('openFolder')
      playSound('click')
    } catch (error) {
      report(error, 'openFolderFailed')
    }
  }

  function startRename(file) {
    if (renamingName || view !== 'active' || opening || importing) return
    const index = visibleFiles.indexOf(file)
    if (index < 0) return
    if (!cards.has(index)) selectCard(index, true)
    const card = cards.get(index)
    const nameElement = card?.querySelector('.file-name')
    if (!nameElement) return
    playSound('click')
    renamingName = file.name
    const input = document.createElement('input')
    input.type = 'text'
    input.className = 'file-rename-input'
    input.value = file.name
    nameElement.textContent = ''
    nameElement.appendChild(input)
    input.focus()
    const extensionStart = input.value.lastIndexOf('.')
    input.setSelectionRange(0, extensionStart > 0 ? extensionStart : input.value.length)

    input.addEventListener('click', event => event.stopPropagation())
    input.addEventListener('keydown', event => {
      event.stopPropagation()
      if (event.key === 'Enter') {
        event.preventDefault()
        finishRename(file.name, input.value)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        cancelRename()
      }
    })
    input.addEventListener('blur', () => {
      setTimeout(() => {
        if (renamingName === file.name) finishRename(file.name, input.value)
      }, 100)
    })
  }

  function cancelRename() {
    renamingName = null
    renderFiles()
  }

  async function finishRename(oldName, rawName) {
    if (renamingName !== oldName) return
    renamingName = null
    const newName = String(rawName || '').trim()
    if (!newName || newName === oldName) {
      renderFiles()
      return
    }
    if (invalidNamePattern.test(newName) || newName === '.' || newName === '..') {
      renderFiles()
      showToast('renameInvalid')
      return
    }
    if (!isSupportedName(newName)) {
      renderFiles()
      showToast('renameUnsupported')
      return
    }
    if (formatKind(newName) !== formatKind(oldName)) {
      renderFiles()
      showToast('renameFormat')
      return
    }
    if (files.some(file => file.name !== oldName && file.name.toLowerCase() === newName.toLowerCase())) {
      renderFiles()
      showToast('renameExists', { name: newName })
      return
    }
    try {
      await call('rename', oldName, newName)
      await refreshLibrary({ preserveSelection: false, selectName: newName })
      playSound('OK')
    } catch (error) {
      renderFiles()
      if (error.code === 'EXISTS') showToast('renameExists', { name: newName })
      else if (error.code === 'UNSUPPORTED_FORMAT') showToast('renameUnsupported')
      else if (error.code === 'FORMAT_MISMATCH') showToast('renameFormat')
      else if (error.code === 'INVALID_NAME') showToast('renameInvalid')
      else showToast('renameDiskError', { name: oldName })
    }
  }

  async function moveFileToTrash(name) {
    if (opening || importing || !files.some(file => file.name === name)) return
    try {
      await call('trash', name)
      await refreshLibrary({ preserveSelection: false })
      playSound('exit')
    } catch (error) {
      report(error, 'trashFailed')
    }
  }

  async function restoreFile(file) {
    if (opening || importing) return
    try {
      await call('restore', file.name)
      await refreshLibrary({ preserveSelection: false })
      playSound('OK')
    } catch (error) {
      report(error, 'restoreFailed')
    }
  }

  async function shredFile(name) {
    if (opening || importing || !trash.some(file => file.name === name)) return
    try {
      await call('shred', name)
      await refreshLibrary({ preserveSelection: false })
      playSound('error')
    } catch (error) {
      report(error, 'shredFailed')
    }
  }

  function askConfirm(title, message, confirmLabel) {
    return new Promise(resolve => {
      confirmResolver = resolve
      confirmTitle.textContent = title
      confirmMessage.textContent = message
      confirmOk.textContent = confirmLabel
      confirmDialog.returnValue = 'cancel'
      confirmDialog.showModal()
    })
  }

  async function emptyTrash() {
    if (opening || importing) return
    if (!trash.length) {
      showToast('emptyTrash')
      return
    }
    const confirmed = await askConfirm(
      text('shredAll'),
      text('shredConfirm', { count: trash.length }),
      text('shredBtn')
    )
    if (!confirmed) return
    try {
      await call('shredAll')
      await refreshLibrary({ preserveSelection: false })
      playSound('error')
    } catch (error) {
      report(error, 'shredFailed')
    }
  }

  function setupInternalDrag() {
    trashZone.addEventListener('dragover', event => {
      if (view !== 'active' || !draggingName || opening || importing) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
      trashZone.classList.add('drag-over')
    })
    trashZone.addEventListener('dragleave', () => trashZone.classList.remove('drag-over'))
    trashZone.addEventListener('drop', async event => {
      if (view !== 'active' || opening || importing) return
      const name = draggingName || event.dataTransfer?.getData('text/plain')
      if (!name || !files.some(file => file.name === name)) return
      event.preventDefault()
      event.stopPropagation()
      clearDrag()
      trashZone.classList.remove('drag-over')
      await moveFileToTrash(name)
    })

    shredderZone.addEventListener('dragover', event => {
      if (view !== 'trash' || !draggingName || opening || importing) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
      shredderZone.classList.add('drag-over')
    })
    shredderZone.addEventListener('dragleave', () => shredderZone.classList.remove('drag-over'))
    shredderZone.addEventListener('drop', async event => {
      if (view !== 'trash' || opening || importing) return
      const name = draggingName || event.dataTransfer?.getData('text/plain')
      if (!name || !trash.some(file => file.name === name)) return
      event.preventDefault()
      event.stopPropagation()
      clearDrag()
      shredderZone.classList.remove('drag-over')
      await shredFile(name)
    })

    grid.addEventListener('dragover', event => {
      if (!draggingName) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    })
    grid.addEventListener('drop', async event => {
      const name = draggingName || event.dataTransfer?.getData('application/x-fastimage-file') ||
        event.dataTransfer?.getData('text/plain')
      if (!name || search.value.trim()) return
      const list = currentEntries()
      const sourceIndex = list.findIndex(file => file.name === name)
      if (sourceIndex < 0) return
      event.preventDefault()
      clearDrag()
      renderGridWindow()
      const targets = [...gridItems.children]
      if (targets.length < 2) return
      const remaining = list.map(file => file.name).filter(item => item !== name)
      let insertion = remaining.length
      let bestDistance = Infinity
      for (const card of targets) {
        const index = Number(card.dataset.index)
        if (index === sourceIndex) continue
        const rect = card.getBoundingClientRect()
        const centerX = rect.left + rect.width / 2
        const centerY = rect.top + rect.height / 2
        const distance = Math.hypot(event.clientX - centerX, event.clientY - centerY)
        if (distance < bestDistance) {
          bestDistance = distance
          const targetIndex = index > sourceIndex ? index - 1 : index
          const before = event.clientY < centerY - 2 ||
            (Math.abs(event.clientY - centerY) <= rect.height / 2 && event.clientX < centerX)
          insertion = before ? targetIndex : targetIndex + 1
        }
      }
      remaining.splice(insertion, 0, name)
      try {
        await call('reorder', view, remaining)
        await refreshLibrary({ preserveSelection: false, selectName: name })
        playSound('click')
      } catch (error) {
        report(error, 'openFailed')
      }
    })
  }

  function setupConfirmDialog() {
    confirmForm.addEventListener('submit', event => {
      event.preventDefault()
      confirmDialog.close('confirm')
    })
    confirmCancel.addEventListener('click', () => confirmDialog.close('cancel'))
    confirmDialog.addEventListener('close', () => {
      const resolve = confirmResolver
      confirmResolver = null
      if (resolve) resolve(confirmDialog.returnValue === 'confirm')
    })
  }

  function applyTheme(theme) {
    const light = theme === 'light'
    document.body.classList.toggle('light-mode', light)
    themeToggle.setAttribute('aria-checked', light)
  }

  themeToggle.addEventListener('click', () => {
    localThemeChanged = true
    themePreference = document.body.classList.contains('light-mode') ? 'dark' : 'light'
    localStorage.setItem('fast-image-theme', themePreference)
    applyTheme(themePreference)
  })
  pinButton.addEventListener('click', async () => {
    const pinned = pinButton.getAttribute('aria-pressed') !== 'true'
    await host.window.setAlwaysOnTop(pinned)
    pinButton.setAttribute('aria-pressed', pinned)
  })
  document.getElementById('minBtn').addEventListener('click', () => host.window.minimize())
  document.getElementById('closeBtn').addEventListener('click', () => leaveEditor(true))

  openButton.addEventListener('click', () => {
    focusFooterButton(0, false)
    openPicker()
  })
  trashButton.addEventListener('click', () => {
    focusFooterButton(1, false)
    toggleTrashView()
  })
  folderButton.addEventListener('click', () => {
    focusFooterButton(2, false)
    openFolder()
  })
  refreshButton.addEventListener('click', async () => {
    focusFooterButton(3, false)
    if (opening || importing) return
    await refreshLibrary()
    playSound('click')
  })
  emptyTrashButton.addEventListener('click', emptyTrash)
  search.addEventListener('focus', () => {
    if (renamingName) cancelRename()
    selectedRow = 0
    updateFooterFocus()
  })
  search.addEventListener('input', () => {
    const previous = active
    active = 0
    grid.scrollTop = 0
    const list = filterEntries()
    if (list.length && list.length === visibleFiles.length &&
        list.every((file, index) => file === visibleFiles[index])) {
      if (previous !== active) cards.get(previous)?.classList.remove('selected')
      renderGridWindow()
      cards.get(active)?.classList.toggle('selected', selectedRow === 0)
    } else {
      renderFiles(list)
    }
  })
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (search.value) {
        search.value = ''
        active = 0
        renderFiles()
      } else {
        search.blur()
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      search.blur()
      const file = visibleFiles[active] || visibleFiles[0]
      if (file) {
        if (view === 'trash') restoreFile(file)
        else openLibraryFile(file.path)
      }
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      search.blur()
      selectCard(0, true)
    }
  })

  grid.addEventListener('scroll', () => {
    if (scrollFrame !== null) return
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = null
      renderGridWindow()
    })
  }, { passive: true })
  new ResizeObserver(updateGridLayout).observe(grid)

  setupConfirmDialog()
  setupInternalDrag()
  window.FastImageImporter.setup({
    isEnabled: () => !editor.document && !opening && !importing && !confirmDialog.open && !renamingName,
    onPaths: (paths, skipped) => importPaths(paths, { skipped, autoOpenSingle: true }),
    onNone: () => showToast('importNone'),
    onBusy: () => { if (!editor.document) showToast('importBusy') }
  })

  document.addEventListener('keydown', event => {
    if (editor.document || opening || importing || confirmDialog.open) return
    const key = event.key.toLowerCase()
    if ((event.ctrlKey || event.metaKey) && key === 'w') {
      event.preventDefault()
      return
    }
    const target = event.target
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
    if (typing) return
    if ((event.ctrlKey || event.metaKey) && key === 'o') {
      event.preventDefault()
      openPicker()
      return
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (document.activeElement?.closest('.footer-buttons') && (key === 'enter' || key === ' ')) return

    if (key === 'escape') {
      event.preventDefault()
      if (view === 'trash') {
        view = 'active'
        active = 0
        search.value = ''
        renderFiles()
        playSound('exit')
      } else {
        leaveEditor(true)
      }
      return
    }
    if (key === 'm' && selectedRow === 0 && view === 'active') {
      const file = visibleFiles[active]
      if (file) {
        event.preventDefault()
        startRename(file)
      }
      return
    }
    if ((key === 'delete' || key === 'backspace') && selectedRow === 0 && view === 'active') {
      const file = visibleFiles[active]
      if (file) {
        event.preventDefault()
        moveFileToTrash(file.name)
      }
      return
    }
    if (selectedRow === 1 && (key === 'enter' || key === ' ')) {
      event.preventDefault()
      footerButtons[footerIndex]?.click()
      return
    }
    if (key === 'enter') {
      event.preventDefault()
      const list = visibleFiles
      const file = list[active]
      if (file) {
        if (view === 'trash') restoreFile(file)
        else openLibraryFile(file.path)
      } else if (view === 'active') {
        openPicker()
      }
      return
    }

    const columns = fileColumns
    const list = visibleFiles
    const up = key === 'w' || key === 'arrowup'
    const down = key === 's' || key === 'arrowdown'
    const left = key === 'a' || key === 'arrowleft'
    const right = key === 'd' || key === 'arrowright'
    if (!up && !down && !left && !right) return

    if (selectedRow === 1) {
      event.preventDefault()
      if (left) {
        focusFooterButton(footerIndex - 1)
        playSound('click')
      } else if (right) {
        focusFooterButton(footerIndex + 1)
        playSound('click')
      } else if (up) {
        if (list.length) {
          selectCard(active, true)
        } else {
          selectedRow = 0
          updateFooterFocus()
          search.focus()
        }
        playSound('click')
      }
      return
    }

    event.preventDefault()
    if (up) {
      if (!list.length || active < columns) {
        search.focus()
      } else {
        selectCard(active - columns, true)
      }
      playSound('click')
      return
    }
    if (down) {
      if (!list.length) {
        focusFooterButton(0)
        playSound('click')
        return
      }
      const lastRowStart = Math.floor((list.length - 1) / columns) * columns
      if (active >= lastRowStart) {
        focusFooterButton(Math.min(active - lastRowStart, footerButtons.length - 1))
      } else {
        selectCard(Math.min(active + columns, list.length - 1), true)
      }
      playSound('click')
      return
    }
    if (list.length) {
      selectCard(active + (left ? -1 : 1), true)
      playSound('click')
    }
  })

  applyTheme(hostTheme || themePreference || 'dark')
  if (!hostTheme && !themePreference) {
    host.host.getTheme().then(theme => {
      if (!localThemeChanged && !hostTheme) applyTheme(theme)
    }).catch(error => console.warn('[FastImage]', error))
  }
  host.host.onThemeChange(theme => {
    hostTheme = theme === 'light' ? 'light' : 'dark'
    localThemeChanged = false
    applyTheme(hostTheme)
  })
  host.fastImage.onCloseRequest(() => leaveEditor(true, true))
  if (host.host.onSyncPrepare) {
    host.host.onSyncPrepare(async () => {
      if (opening || importing) return { ok: false, message: text('opening') }
      if (editor.document) await leaveEditor(false, false, { allowRecovery: false })
      if (editor.document) return { ok: false, message: text('syncSaveFailed') }
      return { ok: true }
    })
  }
  host.host.onSyncRefresh?.(() => {
    if (!editor.document && !opening && !importing) refreshLibrary()
  })
  renderFiles()
  refreshLibrary()
})()
