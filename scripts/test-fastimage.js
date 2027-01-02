const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const { app, BrowserWindow, ipcMain, nativeImage, clipboard } = require('electron')
const { PDFDocument, PDFString, StandardFonts, degrees, rgb } = require('pdf-lib')
const { PluginManager } = require('../src/main/plugin-manager')
const { registerFastImageIPC } = require('../src/main/fast-image-ipc')
const { FastImageService } = require('../src/main/fast-image-service')
const { registerImportIPC } = require('../src/main/plugin-import')
const { registerSoundSettingsIPC } = require('../src/main/sound-settings')

async function until(label, predicate) {
  const deadline = Date.now() + 10000
  while (Date.now() < deadline) {
    if (await predicate()) return
    await delay(40)
  }
  throw new Error(`Timed out: ${label}`)
}

async function untilPreferencesHydrated(evaluate) {
  await until('editor preferences hydrated', async () => {
    const state = await evaluate(`(async () => {
      const stored = await window.hundun.storage.get('editorSettings')
      const pen = stored?.tools?.pen
      const swatches = [...document.querySelectorAll('.swatch')]
      return {
        expectedColor: pen?.color ?? 0,
        expectedWidth: pen?.width ?? 3,
        color: swatches.findIndex(button => button.getAttribute('aria-pressed') === 'true'),
        width: Number(document.querySelector('#thicknessSlider')?.value ?? 0)
      }
    })()`)
    return state.expectedColor === state.color && state.expectedWidth === state.width
  })
}

async function verifyBookmarks(manager, libraryDir) {
  const fixture = await PDFDocument.create()
  for (const _page of [1, 2, 3]) fixture.addPage([180, 760])
  const bytes = Buffer.from(await fixture.save())
  const file = path.join(libraryDir, 'bookmarks.pdf')
  await fs.mkdir(libraryDir, { recursive: true })
  await fs.writeFile(file, bytes)
  const window = await manager.startPlugin('fast-image')
  const evaluate = script => window.webContents.executeJavaScript(script, true)
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const key = (key, options = {}) => evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const readScroll = () => evaluate('document.querySelector("#viewport").scrollTop')
  const seek = page => evaluate(`(() => {
    const viewport = document.getElementById('viewport')
    const target = document.querySelector('.page[data-page="${page}"]')
    viewport.scrollTop += target.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 10
  })()`)
  const card = '.bookmark-card[data-page="1"]'
  const target = `${card} .bookmark-target`
  const longMouseName = '重点：子网掩码、网络地址和可用 IP 范围'
  const longKeyboardName = 'IPv4SubnetMaskAndNetworkPrefixWithNoSpaces1234567890'
  const rename = label => evaluate(`
    document.querySelector('#bookmarkName').value = ${JSON.stringify(label)};
    document.querySelector('#bookmarkRenameForm').requestSubmit()
  `)
  const wrapsInCard = (label, shortHeight) => evaluate(`(() => {
    const button = document.querySelector('${target}')
    const card = button.closest('.bookmark-card')
    const edit = card.querySelector('.bookmark-edit')
    const range = document.createRange()
    range.selectNode(button.firstChild)
    const lines = [...range.getClientRects()]
    const bounds = button.getBoundingClientRect()
    const page = button.querySelector('span').getBoundingClientRect()
    return button.firstChild.textContent === ${JSON.stringify(label)} &&
      lines.length > 1 && card.getBoundingClientRect().height > ${shortHeight} &&
      lines.every(line => line.left >= bounds.left && line.right <= bounds.right + 1 && line.bottom <= page.top + 1) &&
      !edit.hidden && edit.getBoundingClientRect().left >= bounds.right - 1 &&
      document.querySelector('#bookmarksList').scrollWidth === document.querySelector('#bookmarksList').clientWidth
  })()`)
  const open = async () => {
    await until('bookmark fixture listed', () => evaluate(`!!document.querySelector('[data-file-name="bookmarks.pdf"]')`))
    await click('[data-file-name="bookmarks.pdf"]')
    await until('bookmark PDF ready', () => evaluate('!document.querySelector("#bookmarkAdd").hidden'))
  }
  window.webContents.setBackgroundThrottling(false)
  await open()
  await until('bookmark panel docked', () => evaluate(
    'document.querySelector("#bookmarksPanel").classList.contains("shown") && document.querySelector("#bookmarksToggle").hidden'
  ))
  await seek(1)
  await until('target page selected', () => evaluate('document.querySelector(".focused-page")?.dataset.page === "1"'))
  await click('#bookmarkAdd')
  await until('page bookmarked', () => evaluate(`!!document.querySelector('${card}')`))
  assert.equal(await evaluate(`(() => {
    const toast = document.querySelector('#bookmarkToast')
    const bounds = toast.getBoundingClientRect()
    const viewport = document.querySelector('#viewport').getBoundingClientRect()
    const zoom = document.querySelector('#zoomLevel').getBoundingClientRect()
    return !toast.hidden && toast.classList.contains('toast-success') &&
      toast.textContent === fastImageText('bookmarkAdded') &&
      viewport.right - bounds.right === 16 &&
      bounds.bottom < zoom.top && Math.abs(viewport.bottom - bounds.bottom - 52) <= 1 &&
      getComputedStyle(toast).pointerEvents === 'none'
  })()`), true)
  await click('#bookmarkAdd')
  assert.equal(await evaluate('document.querySelectorAll(".bookmark-card").length'), 1)
  assert.equal(await evaluate(`(() => {
    const toast = document.querySelector('#bookmarkToast')
    return !toast.hidden && !toast.classList.contains('toast-success') &&
      toast.textContent === fastImageText('bookmarkExists')
  })()`), true)
  await seek(0)
  await click(target)
  assert.ok((await readScroll()) < 5)
  assert.equal(await evaluate(`document.querySelector('${card} .bookmark-edit').hidden`), false)
  const shortHeight = await evaluate(`document.querySelector('${card}').getBoundingClientRect().height`)
  await click(`${card} .bookmark-edit`)
  assert.equal(await evaluate('document.querySelector("#bookmarkRenameDialog").open'), true)
  assert.ok((await readScroll()) < 5)
  await rename(longMouseName)
  await until('long bookmark wraps in docked panel', () => wrapsInCard(longMouseName, shortHeight))
  await evaluate(`(() => {
    const viewport = document.querySelector('#viewport')
    const original = viewport.scrollTo.bind(viewport)
    viewport.scrollTo = (...args) => { viewport.dataset.scrollBehavior = args[0]?.behavior || ''; original(...args) }
  })()`)
  await click(target)
  assert.equal(await evaluate('document.querySelector("#viewport").dataset.scrollBehavior'), 'smooth')
  await until('bookmark scroll reaches page', async () => (await readScroll()) > 600)

  window.setSize(420, 540)
  await until('bookmark panel switches to drawer', () => evaluate('!document.querySelector("#bookmarksToggle").hidden'))
  assert.equal(window.getMinimumSize()[0], 420)
  assert.ok(await evaluate('document.querySelector("#thicknessSlider").getBoundingClientRect().width >= 120'))
  const narrowColumns = await evaluate('getComputedStyle(document.querySelector("#palette")).gridTemplateColumns')
  await evaluate('document.querySelector("#viewport").focus()')
  for (let attempt = 0; attempt < 5; attempt++) {
    if (await evaluate('document.activeElement.id') === 'bookmarksPanel') break
    await key('Tab', { ctrlKey: true })
  }
  assert.equal(await evaluate('document.activeElement.id'), 'bookmarksPanel')
  assert.equal(await evaluate('document.querySelector("#bookmarksToggle").ariaExpanded'), 'true')
  await key('m')
  await rename(longKeyboardName)
  await until('unbroken bookmark wraps in drawer', () => wrapsInCard(longKeyboardName, shortHeight))
  await key('Enter')
  assert.equal(await evaluate('document.querySelector("#bookmarksToggle").ariaExpanded'), 'false')
  await click('#backBtn')
  await until('closed bookmark PDF', () => evaluate('!document.querySelector("#home").hidden'))
  assert.deepEqual(await fs.readFile(file), bytes)
  await open()
  assert.equal(await evaluate(`document.querySelector('${target}').firstChild.textContent`), longKeyboardName)
  await click('#bookmarksToggle')
  assert.equal(await evaluate(`document.querySelector('${card} .bookmark-edit').hidden`), true)
  await click(target)
  assert.ok((await readScroll()) < 5)
  window.setSize(800, 540)
  await until('toolbar reflows wider', () => evaluate(
    `getComputedStyle(document.querySelector('#palette')).gridTemplateColumns !== ${JSON.stringify(narrowColumns)}`
  ))
  await click('[data-tool="pageLength"]')
  await evaluate(`(() => {
    const slider = document.querySelector('#heightSlider')
    slider.value = '0'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await click('#confirmOk')
  await until('bookmark follows original page after previous page is removed', () => evaluate(
    `document.querySelector('.page[data-page="0"]').hidden &&
      document.querySelector('${target} span').textContent === window.fastImageText('bookmarkPage', { number: 1 })`
  ))
  await key('z', { ctrlKey: true })
  await until('bookmark page number is restored by undo', () => evaluate(
    `document.querySelector('${target} span').textContent === window.fastImageText('bookmarkPage', { number: 2 })`
  ))
  await seek(1)
  await until('bookmarked page selected', () => evaluate('document.querySelector(".focused-page")?.dataset.page === "1"'))
  await evaluate(`(() => {
    const slider = document.querySelector('#heightSlider')
    slider.value = '0'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await click('#confirmOk')
  await until('bookmark hidden when its page is deleted', () => evaluate(`!document.querySelector('${card}')`))
  await key('z', { ctrlKey: true })
  await until('bookmark restored by undo', () => evaluate(`!!document.querySelector('${card}')`))
  await click(target)
  await key('Delete')
  await until('bookmark removed', () => evaluate(`!document.querySelector('${card}')`))
  window.close()
  await until('bookmark fixture closed', () => window.isDestroyed())
  await fs.unlink(file)
  console.log('PASS PDF bookmarks: wrapping in panel and drawer, mouse/keyboard rename, smooth jump, persistence, and delete/undo')
}

function png(color, height = 360) {
  const width = 180
  const bitmap = Buffer.alloc(width * height * 4)
  for (let offset = 0; offset < bitmap.length; offset += 4) {
    bitmap.writeUInt32LE(color, offset)
  }
  return nativeImage.createFromBitmap(bitmap, { width, height }).toPNG()
}

function layeredPng(width, height, background, blocks = []) {
  const bitmap = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const block = blocks.find(item =>
        x >= item.x && x < item.x + item.width && y >= item.y && y < item.y + item.height)
      bitmap.writeUInt32LE(block ? block.color : background, (y * width + x) * 4)
    }
  }
  return nativeImage.createFromBitmap(bitmap, { width, height }).toPNG()
}

async function verifyRecovery(root, original) {
  const file = path.join(root, 'recover.png')
  const storage = path.join(root, 'store')
  const update = png(0xffff22aa)
  await fs.writeFile(file, original)
  const first = new FastImageService(storage)
  const opened = await first.open(1, file)
  const history = { actions: [{ kind: 'move-pixels', page: 0, dx: 2, dy: 1 }], cursor: 1 }
  await first.stage(1, opened.id, 1, history)
  assert.deepEqual(await fs.readFile(file), original)
  const second = new FastImageService(storage)
  const recovered = await second.open(2, file)
  assert.deepEqual(recovered.history, history)
  assert.equal(recovered.revision, 1)
  assert.equal(recovered.savedRevision, 0)
  await second.write(2, recovered.id, 1, update)
  assert.deepEqual(await fs.readFile(file), update)
  const reopened = await first.open(3, file)
  assert.deepEqual(reopened.bytes, original)
  assert.equal(reopened.savedRevision, 1)
  await first.stage(3, reopened.id, 2, { ...history, cursor: 0 })
  await fs.writeFile(file, png(0xff354278))
  await assert.rejects(first.write(3, reopened.id, 2, original), { code: 'SOURCE_CHANGED' })
  console.log('PASS recovery, original replacement, and concurrent file protection')
}

async function verifyTransientRenameRetry(root) {
  const target = path.join(root, 'rename-retry.png')
  const storage = path.join(root, 'rename-retry-store')
  const original = png(0xff00aa11)
  const update = png(0xff1122aa)
  await fs.writeFile(target, original)
  const service = new FastImageService(storage)
  const opened = await service.open(1, target)
  await service.stage(1, opened.id, 1, { actions: [{ kind: 'move-pixels', page: 0, dx: 1, dy: 0 }], cursor: 1 })
  const rename = fs.rename
  let attempts = 0
  fs.rename = async (source, destination) => {
    if (destination === target && attempts++ === 0) throw Object.assign(new Error('busy'), { code: 'EPERM' })
    return rename(source, destination)
  }
  try {
    assert.deepEqual(await service.write(1, opened.id, 1, update), { savedRevision: 1 })
  } finally {
    fs.rename = rename
  }
  assert.equal(attempts, 2)
  assert.deepEqual(await fs.readFile(target), update)
  console.log('PASS transient Windows rename conflicts retry and save')
}

async function verifySaveTransaction(root) {
  const source = path.join(root, 'confirm.png')
  const storage = path.join(root, 'confirm-store')
  const original = png(0xff993300)
  const first = png(0xff00bb33)
  const second = png(0xff003399)
  const history = { actions: [{ kind: 'move-pixels', page: 0, dx: 1, dy: 0 }], cursor: 1 }
  await fs.writeFile(source, original)
  const service = new FastImageService(storage)
  const opened = await service.open(1, source)
  const stateFile = service.document(1, opened.id).stateFile
  await service.stage(1, opened.id, 1, history)
  const rename = fs.rename
  let replacements = 0
  let blockConfirm = true
  let changeDuringRetry = false
  fs.rename = async (temporary, target) => {
    if (target === source) {
      replacements++
      if (changeDuringRetry) {
        await fs.writeFile(source, second)
        throw Object.assign(new Error('File in use'), { code: 'EBUSY' })
      }
    }
    if (target === stateFile && blockConfirm) {
      const state = JSON.parse(await fs.readFile(temporary, 'utf8'))
      if (state.savedRevision === 1 && !state.inFlight) {
        throw Object.assign(new Error('Disk full'), { code: 'ENOSPC' })
      }
    }
    return rename(temporary, target)
  }
  try {
    await assert.rejects(service.write(1, opened.id, 1, first), {
      code: 'ENOSPC', fastImagePhase: 'confirm-write'
    })
    assert.deepEqual(await fs.readFile(source), first)
    await assert.rejects(service.write(1, opened.id, 1, first), { code: 'ENOSPC' })
    assert.equal(replacements, 1)
    blockConfirm = false
    assert.deepEqual(await service.write(1, opened.id, 1, first), { savedRevision: 1 })
    const saved = JSON.parse(await fs.readFile(stateFile, 'utf8'))
    assert.equal(saved.savedRevision, 1)
    assert.equal(saved.inFlight, null)
    assert.equal(replacements, 1)
    await service.stage(1, opened.id, 2, { ...history, cursor: 0 })
    changeDuringRetry = true
    await assert.rejects(service.write(1, opened.id, 2, original), { code: 'SOURCE_CHANGED' })
    assert.equal(replacements, 2)
    assert.deepEqual(await fs.readFile(source), second)
  } finally {
    fs.rename = rename
  }
  console.log('PASS save confirmation retries without rewriting and rename retries preserve external changes')
}

function editScript(steps, page = 0) {
  return `(() => {
    const send = (type, horizontal, vertical, shiftKey = false) => {
      const canvas = document.querySelector('.page[data-page="${page}"] canvas')
      const box = canvas.getBoundingClientRect()
      const event = new PointerEvent(type, {
        pointerId: 1, button: 0, bubbles: true, cancelable: true, shiftKey,
        clientX: box.left + horizontal * box.width / canvas.width,
        clientY: box.top + vertical * box.height / canvas.height
      })
      canvas.dispatchEvent(event)
    }
    for (const [type, x, y, shiftKey] of ${JSON.stringify(steps)}) send(type, x, y, shiftKey)
    return true
  })()`
}

function selectionInfoScript() {
  return `(() => {
    const element = document.querySelector('.selection')
    if (!element || element.hidden) return { hidden: true }
    const canvas = element.parentElement.querySelector('canvas')
    const canvasBox = canvas.getBoundingClientRect()
    const scale = canvasBox.width / canvas.width
    const style = element.style
    const rotate = (style.transform || '').match(/rotate\\(([-0-9.]+)deg\\)/)
    return {
      hidden: false,
      x: parseFloat(style.left) / scale,
      y: parseFloat(style.top) / scale,
      width: parseFloat(style.width) / scale,
      height: parseFloat(style.height) / scale,
      rotation: rotate ? parseFloat(rotate[1]) : 0,
      scale
    }
  })()`
}

function dragSelectionHandleScript(corner, dx, dy) {
  return `(() => {
    const handle = document.querySelector('.selection-handle[data-corner="${corner}"]')
    const box = handle.getBoundingClientRect()
    const fire = (type, moveX, moveY) => handle.dispatchEvent(new PointerEvent(type, {
      pointerId: 21, button: 0, bubbles: true, cancelable: true,
      clientX: box.left + box.width / 2 + moveX,
      clientY: box.top + box.height / 2 + moveY
    }))
    fire('pointerdown', 0, 0)
    fire('pointermove', ${dx}, ${dy})
    fire('pointerup', ${dx}, ${dy})
  })()`
}

function rotateSelectionHandleScript(degrees, shiftKey = false) {
  return `(() => {
    const handle = document.querySelector('.selection-rotate')
    const selection = document.querySelector('.selection')
    const canvas = selection.parentElement.querySelector('canvas')
    const scale = canvas.getBoundingClientRect().width / canvas.width
    const handleBox = handle.getBoundingClientRect()
    const selectionBox = selection.getBoundingClientRect()
    const centerX = selectionBox.left + selectionBox.width / 2
    const centerY = selectionBox.top + selectionBox.height / 2
    const startX = handleBox.left + handleBox.width / 2
    const startY = handleBox.top + handleBox.height / 2
    const radius = Math.hypot(startX - centerX, startY - centerY)
    const start = Math.atan2(startY - centerY, startX - centerX)
    const end = start + ${degrees} * Math.PI / 180
    const fire = (type, angle) => handle.dispatchEvent(new PointerEvent(type, {
      pointerId: 31, button: 0, bubbles: true, cancelable: true, shiftKey: ${shiftKey},
      clientX: centerX + Math.cos(angle) * radius,
      clientY: centerY + Math.sin(angle) * radius
    }))
    fire('pointerdown', start)
    fire('pointermove', end)
    fire('pointerup', end)
    return scale
  })()`
}

function rotateTextHandleScript(degrees, shiftKey = false) {
  return `(() => {
    const handle = document.querySelector('.text-rotate')
    const frame = document.querySelector('.text-frame')
    const handleBox = handle.getBoundingClientRect()
    const frameBox = frame.getBoundingClientRect()
    const centerX = frameBox.left + frameBox.width / 2
    const centerY = frameBox.top + frameBox.height / 2
    const startX = handleBox.left + handleBox.width / 2
    const startY = handleBox.top + handleBox.height / 2
    const radius = Math.hypot(startX - centerX, startY - centerY)
    const start = Math.atan2(startY - centerY, startX - centerX)
    const end = start + ${degrees} * Math.PI / 180
    const fire = (type, angle) => handle.dispatchEvent(new PointerEvent(type, {
      pointerId: 32, button: 0, bubbles: true, cancelable: true, shiftKey: ${shiftKey},
      clientX: centerX + Math.cos(angle) * radius,
      clientY: centerY + Math.sin(angle) * radius
    }))
    fire('pointerdown', start)
    fire('pointermove', end)
    fire('pointerup', end)
  })()`
}

function dropImageScript(base64, name, x, y, page = 0) {
  return `(() => {
    const canvas = document.querySelector('.page[data-page="${page}"] canvas')
    const box = canvas.getBoundingClientRect()
    const transfer = new DataTransfer()
    const binary = atob(${JSON.stringify(base64)})
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0))
    transfer.items.add(new File([bytes], ${JSON.stringify(name)}, { type: 'image/png' }))
    canvas.dispatchEvent(new DragEvent('drop', {
      dataTransfer: transfer, bubbles: true, cancelable: true,
      clientX: box.left + ${x} * box.width / canvas.width,
      clientY: box.top + ${y} * box.height / canvas.height
    }))
    return true
  })()`
}

async function verifyEditor(window, chooseFile, files, libraryDir, openFolderCalls) {
  const evaluate = async (source) => {
    try {
      return await window.webContents.executeJavaScript(source, true)
    } catch (error) {
      throw new Error(`Renderer evaluation failed: ${source}`, { cause: error })
    }
  }
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const key = (key, options = {}) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const pixel = (horizontal, vertical) => evaluate(`Array.from(document.querySelector('.page[data-page="0"] canvas').getContext('2d').getImageData(${horizontal}, ${vertical}, 1, 1).data)`)
  const pixelsAt = (points) => evaluate(`(() => {
    const context = document.querySelector('.page[data-page="0"] canvas').getContext('2d')
    return ${JSON.stringify(points)}.map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data))
  })()`)
  const paletteColors = () => evaluate(`[...document.querySelectorAll('.swatch')].map(button =>
    button.classList.contains('empty') ? null : button.style.getPropertyValue('--swatch')
  )`)
  const waitPage = (count) => until('visible page', () => evaluate(
    `document.querySelectorAll('.page').length === ${count} && document.querySelector('.page canvas')?.width > 1`
  ))
  const edit = (from, to, mid, shift = false, page = 0) => evaluate(editScript([
    ['pointerdown', ...from, shift], ...(mid ? [['pointermove', ...mid, shift]] : []), ['pointerup', ...to, shift]
  ], page))
  const saved = (file, before) => until('write to original', async () => !(await fs.readFile(file)).equals(before))
  const savedIdle = () => until('autosave idle', () => evaluate(
    `document.querySelector('#saveStatus').textContent === fastImageText('saved')`
  ))

  const homeChrome = await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('#footerButtons .footer-btn')]
    return {
      ids: buttons.map(button => button.id),
      round: buttons.every(button => {
        const rect = button.getBoundingClientRect()
        return rect.width === 40 && rect.height === 40 && getComputedStyle(button).borderRadius === '50%'
      }),
      footerHeight: document.querySelector('#homeFooter').getBoundingClientRect().height,
      count: document.querySelector('#fileCount').textContent,
      expectedCount: fastImageText('footerFiles', { count: 0 })
    }
  })()`)
  assert.deepEqual(homeChrome.ids, ['openBtn', 'trashBtn', 'folderBtn', 'refreshBtn'])
  assert.equal(homeChrome.round, true)
  assert.equal(homeChrome.footerHeight, 50)
  assert.equal(homeChrome.count, homeChrome.expectedCount)

  assert.equal(await evaluate('document.querySelectorAll(".tool:not([hidden])").length'), 6)
  assert.equal(await evaluate(`['#f ff', '25, 25 ，25', '( 128，4, 9 )', '256, 0, 0'].map(FastImageModel.parseColor).join('|')`),
    '#ffffff|#191919|#800409|')
  const snapped = await evaluate(`(() => {
    const page = { width: 180, height: 360 }
    const start = [90, 180]
    const edgeStart = [10, 10]
    const { snapLineEnd } = FastImageModel
    const angle = (from, to) => Number((Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI).toFixed(6))
    const endpoints = [[150, 188], [140, 153], [55, 150], [65, 230], [98, 215], [88, 130]]
    const edgeEnd = snapLineEnd(edgeStart, [31, 0], page)
    return {
      angles: endpoints.map(end => angle(start, snapLineEnd(start, end, page))),
      dot: snapLineEnd(start, start, page),
      edgeAngle: angle(edgeStart, edgeEnd),
      reachesTop: Math.abs(edgeEnd[1]) < 1e-6
    }
  })()`)
  assert.deepEqual(snapped, {
    angles: [0, -30, -135, 120, 75, -90],
    dot: [90, 180],
    edgeAngle: -30,
    reachesTop: true
  })
  await click('#themeToggle')
  const lightChrome = await evaluate(`(() => {
    const color = (selector, property = 'color', pseudo = null) =>
      getComputedStyle(document.querySelector(selector), pseudo)[property]
    return [
      document.body.classList.contains('light-mode'),
      color('.logo'),
      color('.logo', 'textShadow'),
      color('.theme-toggle', 'backgroundColor', '::before'),
      color('.search'),
      color('.empty-icon'),
      color('#openBtn .btn-icon'),
      color('#refreshBtn .btn-icon')
    ]
  })()`)
  assert.deepEqual(lightChrome, [
    true,
    'rgb(195, 39, 43)',
    'rgb(195, 39, 43) 0px 0px 10px',
    'rgb(195, 39, 43)',
    'rgb(195, 39, 43)',
    'rgb(195, 39, 43)',
    'rgb(195, 39, 43)',
    'rgb(195, 39, 43)'
  ])
  chooseFile(files.image)
  const beforePng = await fs.readFile(files.image)
  await click('#openBtn')
  await waitPage(1)
  const libraryImage = path.join(libraryDir, path.basename(files.image))
  await assert.rejects(fs.access(files.image))
  assert.ok(await fs.stat(libraryImage))
  const editorLayout = await evaluate(`(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect()
    const tools = rect('#tools')
    const thickness = rect('#thicknessRegion')
    const palette = rect('#paletteRegion')
    const hint = rect('#editorHint')
    const label = rect('.thickness-label')
    const slider = rect('#thicknessSlider')
    const output = rect('#thicknessValue')
    const viewport = rect('#viewport')
    const zoom = rect('#zoomLevel')
    const center = innerWidth / 2
    return {
      horizontal: tools.right <= thickness.left + 1 && thickness.right <= palette.left + 1,
      equalWidths: Math.abs(tools.width - thickness.width) <= 1 && Math.abs(palette.width - thickness.width) <= 1,
      padded: ['#tools', '#thicknessRegion', '#paletteRegion'].every(selector => {
        const style = getComputedStyle(document.querySelector(selector))
        return parseFloat(style.paddingLeft) >= 16 && style.paddingLeft === style.paddingRight
      }),
      inlineDrawers: ['tools', 'palette'].every(name => {
        const button = document.getElementById(name + 'Toggle')
        const drawer = rect('#' + button.getAttribute('aria-controls'))
        const region = rect(name === 'tools' ? '#tools' : '#paletteRegion')
        const toggle = button.getBoundingClientRect()
        return drawer.height === region.height && drawer.top === region.top &&
          button.getAttribute('aria-label') === fastImageText(name) &&
          (button.hidden || (toggle.top === drawer.top && toggle.bottom === drawer.bottom && toggle.left >= drawer.right))
      }),
      zoomInCorner: viewport.right - zoom.right === 18 && viewport.bottom - zoom.bottom === 18 &&
        getComputedStyle(document.querySelector('#zoomLevel')).pointerEvents === 'none',
      center: Math.abs((thickness.left + thickness.width / 2) - center) <= 1 &&
        Math.abs((hint.left + hint.width / 2) - center) <= 1 &&
        Math.abs(((label.left + output.right) / 2) - center) <= 1,
      sliderInside: slider.left >= thickness.left && slider.right <= thickness.right,
      hintAlign: getComputedStyle(document.querySelector('#editorHint')).textAlign,
      visible: !document.querySelector('#thicknessControl').hidden,
      width: document.querySelector('#thicknessSlider').value,
      value: document.querySelector('#thicknessValue').textContent
    }
  })()`)
  assert.deepEqual(editorLayout, {
    horizontal: true,
    equalWidths: true,
    padded: true,
    inlineDrawers: true,
    zoomInCorner: true,
    center: true,
    sliderInside: true,
    hintAlign: 'center',
    visible: true,
    width: '3',
    value: '3px'
  })
  window.setSize(550, 540)
  await until('narrow toolbar reflows', () => evaluate(
    `getComputedStyle(document.querySelector('#toolDrawer .tool:nth-child(5)')).visibility === 'hidden'`
  ))
  const toolbar = await evaluate(`(async () => {
    const buttons = [...document.querySelectorAll('#tools .tool:not([hidden])')]
    const visible = buttons.filter(button => getComputedStyle(button).visibility === 'visible')
    const bounds = visible.map(button => button.getBoundingClientRect())
    const images = buttons.filter(button => button.dataset.tool !== 'pageLength').map(button => {
      const mask = getComputedStyle(button, '::before').webkitMaskImage
      const image = new Image()
      image.src = mask.slice(5, -2)
      return image.decode()
    })
    await Promise.all(images)
    return {
      row: bounds.every((rect, index) => rect.top === bounds[0].top &&
        (!index || rect.left >= bounds[index - 1].right)),
      count: [visible.length, buttons.length],
      labels: buttons.every(button => !button.textContent && button.title === fastImageText(button.dataset.tool) &&
        button.getAttribute('aria-label') === button.title)
    }
  })()`)
  assert.deepEqual(toolbar, { row: true, count: [4, 6], labels: true })
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.tool[aria-pressed="true"]')).color`), 'rgb(195, 39, 43)')
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.viewport')).borderTopColor`), 'rgb(195, 39, 43)')
  assert.deepEqual(await paletteColors(), [
    '#ff0000', '#0000ff', '#008000', '#000000', '#ffffff', '#fff8e8', '#0a0a0a', ...Array(9).fill(null)
  ])
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.swatch:nth-child(5)')).visibility`), 'hidden')
  await key('Tab', { ctrlKey: true })
  assert.equal(await evaluate(`document.activeElement.id`), 'tools')
  assert.equal(await evaluate(`document.querySelector('#toolsToggle').getAttribute('aria-expanded')`), 'true')
  await key('s')
  assert.equal(await evaluate(`document.querySelector('.tool[aria-pressed="true"]').dataset.tool`), 'pixels')
  await key('w')
  assert.equal(await evaluate(`document.querySelector('.tool[aria-pressed="true"]').dataset.tool`), 'pen')
  window.setSize(800, 540)
  await key('d')
  assert.equal(await evaluate(`document.querySelector('.tool[aria-pressed="true"]').dataset.tool`), 'highlighter')
  assert.deepEqual(await paletteColors(), ['#ffff00', '#00bfff', ...Array(14).fill(null)])
  assert.equal(await evaluate(`document.querySelector('.swatch[aria-pressed="true"]').title === fastImageText('fluorescentYellow')`), true)
  assert.equal(await evaluate(`document.querySelector('.swatch:nth-child(2)').title === fastImageText('fluorescentBlue')`), true)
  assert.deepEqual(await evaluate(`({
    width: document.querySelector('#thicknessSlider').value,
    value: document.querySelector('#thicknessValue').textContent
  })`), { width: '14', value: '14px' })
  await key('Tab', { ctrlKey: true })
  assert.deepEqual(await evaluate(`({
    active: document.activeElement.id,
    region: document.querySelector('#thicknessRegion').classList.contains('region-active'),
    hint: document.querySelector('#editorHint').textContent === fastImageText('thicknessKeys'),
    paletteOpen: document.querySelector('#paletteToggle').getAttribute('aria-expanded')
  })`), { active: 'thicknessSlider', region: true, hint: true, paletteOpen: 'false' })
  await key('s')
  await key('ArrowDown')
  assert.equal(await evaluate(`document.querySelector('#thicknessSlider').value`), '14')
  await key('a')
  assert.equal(await evaluate(`document.querySelector('#thicknessSlider').value`), '13')
  await key('ArrowLeft')
  assert.equal(await evaluate(`document.querySelector('#thicknessSlider').value`), '12')
  await key('d')
  assert.equal(await evaluate(`document.querySelector('#thicknessSlider').value`), '13')
  await key('ArrowRight')
  assert.equal(await evaluate(`document.querySelector('#thicknessSlider').value`), '14')
  await key('Tab', { ctrlKey: true })
  assert.equal(await evaluate(`document.activeElement.id`), 'paletteRegion')
  assert.equal(await evaluate(`document.querySelector('#paletteToggle').getAttribute('aria-expanded')`), 'true')
  await key('Tab', { ctrlKey: true })
  assert.equal(await evaluate(`document.activeElement.id`), 'viewport')
  await key('Tab', { ctrlKey: true, shiftKey: true })
  assert.equal(await evaluate(`document.activeElement.id`), 'paletteRegion')
  await key('Tab', { ctrlKey: true, shiftKey: true })
  assert.deepEqual(await evaluate(`({
    active: document.activeElement.id,
    region: document.querySelector('#thicknessRegion').classList.contains('region-active'),
    hint: document.querySelector('#editorHint').textContent === fastImageText('thicknessKeys')
  })`), { active: 'thicknessSlider', region: true, hint: true })
  await key('Tab', { ctrlKey: true })
  assert.equal(await evaluate(`document.querySelector('#paletteToggle').getAttribute('aria-expanded')`), 'true')
  assert.equal(await evaluate(`(() => {
    const bounds = document.querySelector('#paletteToggle').getBoundingClientRect()
    return document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2).id
  })()`), 'paletteToggle')
  await key('d')
  await key('d')
  await key('d')
  await key('Enter')
  await evaluate(`(() => {
    document.querySelector('#colorInput').value = '#f 00'
    document.querySelector('#colorForm').requestSubmit()
  })()`)
  const highlighterPalette = await evaluate(`(() => {
    const swatches = [...document.querySelectorAll('.swatch')]
    return {
      selected: swatches.findIndex(button => button.getAttribute('aria-pressed') === 'true'),
      changed: swatches[3].style.getPropertyValue('--swatch'),
      label: swatches[3].title,
      width: document.querySelector('#thicknessSlider').value
    }
  })()`)
  assert.deepEqual(highlighterPalette, {
    selected: 3,
    changed: '#ff0000',
    label: '#ff0000',
    width: '14'
  })
  await click('[data-tool="pen"]')
  const penIndependent = await evaluate(`(() => {
    const swatches = [...document.querySelectorAll('.swatch')]
    return {
      selected: swatches.findIndex(button => button.getAttribute('aria-pressed') === 'true'),
      slot: swatches[3].style.getPropertyValue('--swatch'),
      width: document.querySelector('#thicknessSlider').value
    }
  })()`)
  assert.deepEqual(penIndependent, { selected: 0, slot: '#000000', width: '3' })
  await evaluate(editScript([
    ['pointerdown', 20, 20, true], ['pointermove', 55, 40, true], ['pointermove', 90, 28, true]
  ]))
  await until('pen preview snaps to horizontal', async () => (await pixel(55, 20))[1] === 0)
  assert.deepEqual(await pixel(55, 24), [255, 255, 255, 255])
  await evaluate(editScript([['pointerup', 90, 28, true]]))
  await saved(libraryImage, beforePng)
  const savedBitmap = nativeImage.createFromBuffer(await fs.readFile(libraryImage)).toBitmap()
  assert.equal(savedBitmap.readUInt32LE((20 * 180 + 55) * 4), 0xffff0000)
  assert.equal(savedBitmap.readUInt32LE((24 * 180 + 55) * 4), 0xffffffff)
  assert.deepEqual(await pixel(55, 40), [255, 255, 255, 255])
  await click('[data-tool="highlighter"]')
  await click('.swatch:nth-child(1)')
  await edit([105, 45], [127, 45])
  await until('yellow highlighter blends with white', async () => {
    const [red, green, blue] = await pixel(115, 45)
    return red === 255 && green === 255 && Math.abs(blue - 166) <= 2
  })
  await click('.swatch:nth-child(2)')
  await evaluate(editScript([['pointerdown', 171, 20], ['pointerup', 131, 121, true]]))
  await until('blue highlighter snaps to mirrored 75 degrees', async () => {
    const [red, green, blue] = await pixel(149, 100)
    return Math.abs(red - 166) <= 2 && Math.abs(green - 233) <= 2 && blue === 255
  })
  assert.deepEqual(await pixel(139, 100), [255, 255, 255, 255])
  await click('[data-tool="pen"]')
  await evaluate(`(() => {
    const slider = document.querySelector('#thicknessSlider')
    slider.value = '9'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await edit([20, 300], [80, 300], [50, 320])
  await until('pen thickness applied to a freehand stroke', async () => {
    const [core, outside] = await pixelsAt([[50, 323], [50, 300]])
    return core[0] === 255 && core[1] === 0 && outside[0] === 255 && outside[1] === 255
  })
  await evaluate(`(() => {
    const slider = document.querySelector('#thicknessSlider')
    slider.value = '3'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  console.log('PASS toolbar, thickness, palettes, Shift angle snapping, freehand strokes, and PNG autosave')

  await click('#backBtn')
  await until('recent files', () => evaluate(`!document.querySelector('#home').hidden && !!document.querySelector('.file-card')`))
  await click('#folderBtn')
  await until('open library folder', () => Promise.resolve(openFolderCalls.length > 0))
  assert.equal(openFolderCalls.at(-1), libraryDir)
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'w', bubbles: true, cancelable: true
  }))`)
  const lightCard = await evaluate(`(() => {
    const card = document.querySelector('.file-card.selected')
    card.style.transition = 'none'
    const surface = document.createElement('canvas')
    const context = surface.getContext('2d', { willReadFrequently: true })
    context.fillStyle = getComputedStyle(card).backgroundColor
    context.fillRect(0, 0, 1, 1)
    return [
      getComputedStyle(card).borderTopColor,
      getComputedStyle(card.querySelector('strong')).color,
      Array.from(context.getImageData(0, 0, 1, 1).data)
    ]
  })()`)
  assert.equal(lightCard[0], 'rgb(195, 39, 43)')
  assert.equal(lightCard[1], 'rgb(195, 39, 43)')
  const cardTint = lightCard[2]
  assert.ok(cardTint[0] > cardTint[1] && cardTint[0] > cardTint[2])
  await click('.file-card')
  await waitPage(1)
  await click('[data-tool="text"]')
  assert.deepEqual(await paletteColors(), [
    '#000000', '#ff0000', '#0000ff', '#ffffff', '#008000', '#fff8e8', '#0a0a0a', ...Array(9).fill(null)
  ])
  assert.equal(await evaluate(`document.querySelector('#thicknessControl').hidden`), true)
  await key('Tab', { ctrlKey: true })
  assert.equal(await evaluate(`document.activeElement.id`), 'paletteRegion')
  assert.equal(await evaluate(`document.querySelector('#paletteToggle').getAttribute('aria-expanded')`), 'true')
  await key('Tab', { ctrlKey: true, shiftKey: true })
  assert.equal(await evaluate(`document.activeElement.id`), 'tools')
  assert.equal(await evaluate(`document.querySelector('#paletteToggle').getAttribute('aria-expanded')`), 'false')
  await click('[data-tool="annotations"]')
  assert.equal(await evaluate(`document.querySelector('#thicknessControl').hidden`), true)
  await click('[data-tool="pixels"]')
  assert.equal(await evaluate(`document.querySelector('#thicknessControl').hidden`), true)
  await click('[data-tool="pen"]')
  assert.equal(await evaluate(`document.querySelector('#thicknessControl').hidden`), false)
  assert.equal(await evaluate(`document.querySelector('#thicknessSlider').value`), '3')
  await click('[data-tool="annotations"]')
  await edit([50, 17], [60, 23])
  await edit([55, 20], [55, 60])
  await until('move whole reopened annotation', async () => (await pixel(25, 60))[1] === 0)
  await key('z', { ctrlKey: true })
  await until('undo annotation movement', async () => (await pixel(25, 20))[1] === 0)
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo annotation movement', async () => (await pixel(25, 60))[1] === 0)

  await edit([48, 55], [62, 65])
  await evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(true)))')
  assert.equal(await evaluate(`!!document.querySelector('.selection:not([hidden])')`), true)
  await savedIdle()
  const beforeAnnotationDelete = await fs.readFile(libraryImage)
  await key('Delete')
  await until('Delete removes the whole selected annotation', async () =>
    (await pixelsAt([[25, 60], [55, 60], [80, 60]])).every(([r, g, b, a]) =>
      r === 255 && g === 255 && b === 255 && a === 255))
  assert.equal(await evaluate(`document.querySelector('.selection').hidden`), true)
  await until('annotation deletion autosaved', async () =>
    !(await fs.readFile(libraryImage)).equals(beforeAnnotationDelete))
  await key('z', { ctrlKey: true })
  await until('undo annotation deletion', async () =>
    (await pixelsAt([[25, 60], [55, 60], [80, 60]])).every(([r, g, b, a]) =>
      r === 255 && g === 0 && b === 0 && a === 255))
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo annotation deletion', async () =>
    (await pixelsAt([[25, 60], [55, 60], [80, 60]])).every(([r, g, b, a]) =>
      r === 255 && g === 255 && b === 255 && a === 255))
  await key('z', { ctrlKey: true })
  await until('restore annotation for pixel selection', async () =>
    (await pixelsAt([[25, 60], [55, 60], [80, 60]])).every(([r, g, b, a]) =>
      r === 255 && g === 0 && b === 0 && a === 255))

  await click('[data-tool="pixels"]')
  await edit([46, 52], [66, 68])
  await edit([55, 60], [55, 100])
  await until('transparent PNG cutout', async () => (await pixel(55, 60))[3] === 0)
  assert.deepEqual(await pixel(55, 100), [255, 0, 0, 255])
  assert.deepEqual(await pixel(25, 60), [255, 0, 0, 255])
  await click('[data-tool="annotations"]')
  await edit([21, 55], [30, 64])
  await edit([25, 60], [25, 85])
  await until('move remaining parts of a cut annotation', async () => (await pixel(25, 85))[1] === 0)
  assert.deepEqual(await pixel(55, 85), [255, 255, 255, 255])
  assert.deepEqual(await pixel(55, 100), [255, 0, 0, 255])
  await click('[data-tool="pen"]')
  await edit([102, 150], [160, 211], undefined, true)
  await until('diagonal pen stroke', async () => (await pixel(132, 180))[1] === 0)
  await click('[data-tool="annotations"]')
  await edit([110, 199], [118, 206])
  await evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(true)))')
  assert.equal(await evaluate(`!!document.querySelector('.selection:not([hidden])')`), false)

  await click('[data-tool="pixels"]')
  assert.equal(await evaluate(`document.querySelector('#thicknessControl').hidden`), true)
  await edit([126, 173], [138, 187])
  await evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(true)))')
  assert.equal(await evaluate(`!!document.querySelector('.selection:not([hidden])')`), true)
  assert.deepEqual(await pixel(132, 180), [255, 0, 0, 255])
  await savedIdle()
  const beforePixelDelete = await fs.readFile(libraryImage)
  await key('Backspace')
  await until('Backspace clears selected pixels and truncates crossing annotations', async () => {
    const [inside, outside] = await pixelsAt([[132, 180], [110, 158]])
    return inside[3] === 0 && outside[0] === 255 && outside[1] === 0 && outside[3] === 255
  })
  assert.equal(await evaluate(`document.querySelector('.selection').hidden`), true)
  await until('pixel deletion autosaved', async () =>
    !(await fs.readFile(libraryImage)).equals(beforePixelDelete))
  await key('z', { ctrlKey: true })
  await until('undo pixel deletion', async () => {
    const [restored] = await pixelsAt([[132, 180]])
    return restored[0] === 255 && restored[1] === 0 && restored[2] === 0 && restored[3] === 255
  })
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo pixel deletion', async () => (await pixel(132, 180))[3] === 0)
  await key('z', { ctrlKey: true })
  await until('restore pixels for text editing', async () => (await pixel(132, 180))[3] === 255)
  console.log('PASS annotation/pixel selection, Delete/Backspace removal, and undo/redo')

  await click('[data-tool="text"]')
  await edit([15, 130], [15, 130])
  assert.equal(await evaluate(`document.querySelector('.text-box').style.color`), 'rgb(0, 0, 0)')
  const grew = await evaluate(`(() => {
    const box = document.querySelector('.text-box')
    const before = parseFloat(box.style.fontSize)
    box.value = 'FastImage'
    box.dispatchEvent(new Event('input'))
    box.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -100 }))
    return parseFloat(box.style.fontSize) > before
  })()`)
  assert.equal(grew, true)
  await key('Tab', { ctrlKey: true })
  assert.equal(await evaluate(`document.activeElement.className`), 'text-box')
  await key('Enter', { ctrlKey: true })
  assert.equal(await evaluate(`!!document.querySelector('.text-box')`), false)
  await click('#backBtn')
  await until('return to home', () => evaluate(`!document.querySelector('#home').hidden`))

  const jpegBefore = await fs.readFile(files.jpeg)
  const debuggerApi = window.webContents.debugger
  debuggerApi.attach('1.3')
  try {
    for (const type of ['dragEnter', 'dragOver', 'drop']) {
      await debuggerApi.sendCommand('Input.dispatchDragEvent', {
        type, x: 320, y: 240, data: { items: [], files: [files.jpeg], dragOperationsMask: 16 }
      })
    }
  } finally {
    debuggerApi.detach()
  }
  await waitPage(1)
  const libraryJpeg = path.join(libraryDir, path.basename(files.jpeg))
  await assert.rejects(fs.access(files.jpeg))
  assert.ok(await fs.stat(libraryJpeg))
  await key('s')
  await until('long image scrolls down', () => evaluate(`document.querySelector('#viewport').scrollTop > 0`))
  await key('w')
  const zoomed = await evaluate(`(() => {
    const canvas = document.querySelector('.page canvas')
    const before = canvas.getBoundingClientRect().width
    const position = canvas.getBoundingClientRect()
    canvas.dispatchEvent(new WheelEvent('wheel', {
      bubbles: true, cancelable: true, ctrlKey: true, deltaY: -100, clientX: position.left + 20, clientY: position.top + 20
    }))
    return canvas.getBoundingClientRect().width > before
  })()`)
  assert.equal(zoomed, true)
  await click('[data-tool="pen"]')
  await edit([25, 35], [90, 35])
  await key('s', { ctrlKey: true })
  await saved(libraryJpeg, jpegBefore)
  assert.equal((await fs.readFile(libraryJpeg)).subarray(0, 2).toString('hex'), 'ffd8')
  const jpegBeforeDelete = await fs.readFile(libraryJpeg)
  await click('[data-tool="pixels"]')
  await edit([30, 30], [50, 42])
  await key('Delete')
  await saved(libraryJpeg, jpegBeforeDelete)
  const jpegBitmap = nativeImage.createFromBuffer(await fs.readFile(libraryJpeg)).toBitmap()
  const jpegOffset = (35 * 180 + 40) * 4
  assert.ok(jpegBitmap[jpegOffset] >= 250 && jpegBitmap[jpegOffset + 1] >= 250 && jpegBitmap[jpegOffset + 2] >= 250)
  await click('#backBtn')
  await until('return from JPEG', () => evaluate(`!document.querySelector('#home').hidden`))
  await click('#themeToggle')
  assert.equal(await evaluate(`document.body.classList.contains('light-mode')`), false)
  console.log('PASS JPEG drop, long image movement, Ctrl+wheel zoom, text size, deletion fill, and manual save')

  chooseFile(files.pdf)
  let previousPdf = await fs.readFile(files.pdf)
  await click('#openBtn')
  await waitPage(2)
  const libraryPdf = path.join(libraryDir, path.basename(files.pdf))
  await assert.rejects(fs.access(files.pdf))
  assert.ok(await fs.stat(libraryPdf))
  await click('[data-tool="pen"]')
  await edit([20, 20], [100, 20])
  await saved(libraryPdf, previousPdf)
  const inspectPdf = () => evaluate(`(async () => {
    const paths = (await window.hundun.fastImage.pdfAssets()).data
    const engine = await import(paths.engine)
    const data = new Uint8Array(require('node:fs').readFileSync(${JSON.stringify(libraryPdf)}))
    const loading = engine.getDocument({ data })
    try {
      const pdf = await loading.promise
      const results = []
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index)
        const viewport = page.getViewport({ scale: 2 })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        const context = canvas.getContext('2d')
        await page.render({ canvasContext: context, viewport }).promise
        results.push({
          text: (await page.getTextContent()).items.map(item => item.str).join(''),
          urls: (await page.getAnnotations()).map(item => item.url),
          size: [viewport.width, viewport.height],
          pixel: Array.from(context.getImageData(70, 20, 1, 1).data)
        })
      }
      return results
    } finally {
      await loading.destroy()
    }
  })()`)
  const firstEdited = await inspectPdf()
  assert.equal(firstEdited[0].text, '')
  assert.deepEqual(firstEdited[0].urls, [])
  assert.equal(firstEdited[1].text, 'Second PDF page')
  await evaluate(`document.querySelector('.page[data-page="1"]').scrollIntoView()`)
  await until('rotated page rendered', () => evaluate(`document.querySelector('.page[data-page="1"] canvas').width > 1`))
  previousPdf = await fs.readFile(libraryPdf)
  await edit([20, 20], [100, 20], undefined, false, 1)
  await saved(libraryPdf, previousPdf)
  const pages = await inspectPdf()
  assert.deepEqual(pages.map(page => page.text), ['', ''])
  assert.deepEqual(pages.map(page => page.urls), [[], []])
  assert.deepEqual(pages.map(page => page.size), [[360, 760], [600, 300]])
  assert.deepEqual(pages.map(page => page.pixel), [[255, 0, 0, 255], [255, 0, 0, 255]])
  previousPdf = await fs.readFile(libraryPdf)
  await evaluate(`document.querySelector('#viewport').scrollTo(0, 0)`)
  await until('first PDF page re-rendered', () => evaluate(`document.querySelector('.page[data-page="0"] canvas').width > 1`))
  await click('[data-tool="pixels"]')
  await edit([12, 12], [45, 35])
  await edit([20, 20], [70, 45])
  await saved(libraryPdf, previousPdf)
  const flattened = await inspectPdf()
  assert.deepEqual(flattened[0].text, '')
  assert.deepEqual(flattened[0].urls, [])
  assert.deepEqual(flattened[0].size, pages[0].size)
  assert.deepEqual(flattened[1], pages[1])
  console.log('PASS PDF modified pages flatten to images while untouched pages keep original PDF content')

  await evaluate(`document.querySelector('.page[data-page="1"]').scrollIntoView()`)
  await until('second PDF page ready for pixel deletion', () => evaluate(
    `document.querySelector('.page[data-page="1"] canvas').width > 1`
  ))
  previousPdf = await fs.readFile(libraryPdf)
  await click('[data-tool="pixels"]')
  await edit([12, 12], [115, 35], undefined, false, 1)
  await key('Delete')
  await saved(libraryPdf, previousPdf)
  const deletedPdf = await inspectPdf()
  assert.deepEqual(deletedPdf[0], flattened[0])
  assert.equal(deletedPdf[1].text, '')
  assert.deepEqual(deletedPdf[1].urls, [])
  assert.deepEqual(deletedPdf[1].size, pages[1].size)
  assert.deepEqual(deletedPdf[1].pixel, [255, 255, 255, 255])
  await evaluate(`document.querySelector('.page[data-page="0"]').scrollIntoView()`)
  await until('first PDF page restored for text editing', () => evaluate(
    `document.querySelector('.page[data-page="0"] canvas').width > 1`
  ))
  console.log('PASS PDF pixel deletion flattens only the edited page and writes back to the original PDF')

  await click('[data-tool="text"]')
  await edit([20, 180], [20, 180])
  await evaluate(`document.querySelector('.text-box').value = 'Save on close'`)
}

async function verifyRendererCrash(manager, root, sourceFile, original, chooseFile) {
  const libraryFile = path.join(root, 'plugins', 'fast-image', 'file', path.basename(sourceFile))
  const window = await manager.startPlugin('fast-image')
  const evaluate = source => window.webContents.executeJavaScript(source, true)
  const editDir = path.join(root, 'plugins', 'fast-image')
  chooseFile(sourceFile)
  await evaluate(`document.querySelector('#openBtn').click()`)
  const ready = `document.querySelector('.page canvas')?.width > 1`
  await until('crash fixture opened', () => evaluate(ready))
  await assert.rejects(fs.access(sourceFile))
  await untilPreferencesHydrated(evaluate)
  await evaluate(`document.querySelector('.swatch:nth-child(2)').click()`)
  await evaluate(`window.hundun.fastImage.write = () => new Promise(() => {}); true`)
  await evaluate(editScript([['pointerdown', 20, 40], ['pointerup', 110, 40]]))
  const recent = JSON.parse(await fs.readFile(path.join(editDir, 'recent.json'), 'utf8'))
  const { id } = recent.find(entry => entry.path === libraryFile)
  const statePath = path.join(editDir, 'edits', id, 'state.json')
  await until('edit recovery record written', async () => {
    const state = await fs.readFile(statePath, 'utf8').then(JSON.parse, () => null)
    return state?.revision === 1 && state.savedRevision === 0
  })
  assert.deepEqual(await fs.readFile(libraryFile), original)
  window.webContents.forcefullyCrashRenderer()
  await until('crashed renderer window closes', () => window.isDestroyed())

  chooseFile(libraryFile)
  const restarted = await manager.startPlugin('fast-image')
  await restarted.webContents.executeJavaScript(`document.querySelector('#openBtn').click()`, true)
  await until('recovery flush after reopening', async () => !(await fs.readFile(libraryFile)).equals(original))
  const pixel = nativeImage.createFromBuffer(await fs.readFile(libraryFile)).toBitmap().readUInt32LE((40 * 180 + 55) * 4)
  assert.equal(pixel, 0xff0000ff)
  restarted.close()
  await until('reopened window closes', () => restarted.isDestroyed())
  console.log('PASS forced renderer crash preserves pending edits and writes them to the same file on reopen')
}

async function verifyToolPreferences(manager, root) {
  const legacyPalette = [
    '#ffffff', '#000000', '#ff0000', '#0000ff', '#008000', '#fff8e8', '#0a0a0a', ...Array(9).fill(null)
  ]
  const penPalette = legacyPalette.slice()
  penPalette[8] = '#123456'
  const highlighterPalette = legacyPalette.slice()
  highlighterPalette[4] = '#f8a'
  manager.database.set('fast-image', 'editorSettings', {
    version: 1,
    tools: {
      pen: { palette: penPalette, color: 3, width: 6 },
      highlighter: { palette: highlighterPalette, color: 1, width: 17 },
      text: { palette: legacyPalette, color: 0 }
    }
  }, true)
  const first = await manager.startPlugin('fast-image')
  first.webContents.setBackgroundThrottling(false)
  const setup = source => first.webContents.executeJavaScript(source, true)
  await until('FastImage preference window ready', () => !first.webContents.isLoading())
  await until('FastImage preference controls ready', () => setup(
    `!!document.querySelector('[data-tool="pen"]') && !document.querySelector('#home').hidden`
  ))
  const readSettings = () => setup(`window.hundun.storage.get('editorSettings')`)
  await until('legacy palette upgraded', async () => (await readSettings())?.version === 2)
  await untilPreferencesHydrated(setup)
  const { tools: migrated } = await readSettings()
  assert.deepEqual(migrated.pen, {
    palette: ['#ff0000', '#0000ff', '#008000', '#000000', '#ffffff', '#fff8e8', '#0a0a0a', null,
      '#123456', ...Array(7).fill(null)],
    color: 1,
    width: 6
  })
  assert.deepEqual(migrated.highlighter, {
    palette: ['#ffff00', '#00bfff', '#000000', null, '#ff88aa', ...Array(11).fill(null)],
    color: 2,
    width: 17
  })
  assert.equal(migrated.text.color, 0)
  assert.equal(migrated.text.palette[0], '#000000')
  await setup(`(() => {
    const slider = document.querySelector('#thicknessSlider')
    const swatches = () => [...document.querySelectorAll('.swatch')]
    document.querySelector('[data-tool="pen"]').click()
    slider.value = '7'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    swatches()[7].click()
    swatches()[7].dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    document.querySelector('#colorInput').value = '(25, 25, 25)'
    document.querySelector('#colorForm').requestSubmit()
    document.querySelector('[data-tool="highlighter"]').click()
    slider.value = '19'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    swatches()[1].click()
    document.querySelector('[data-tool="text"]').click()
    swatches()[4].click()
    document.querySelector('[data-tool="annotations"]').click()
    swatches()[5].click()
    return true
  })()`)
  await until('per-tool preferences stored', async () => {
    const stored = await readSettings()
    return stored?.tools?.pen?.width === 7 &&
      stored.tools.pen.color === 7 &&
      stored.tools.pen.palette?.[7] === '#191919' &&
      stored.tools.highlighter?.width === 19 &&
      stored.tools.highlighter?.color === 1 &&
      stored.tools.highlighter?.palette?.[7] === null &&
      stored.tools.text?.color === 4 &&
      stored.tools.annotations?.color === 5 &&
      stored.tools.pixels?.color === 0
  })
  const dataFile = path.join(root, 'hundundesktop-data', 'fast-image.json')
  await until('per-tool preferences persisted to disk', async () => {
    try {
      const stored = JSON.parse(await fs.readFile(dataFile, 'utf8'))
      return stored?.editorSettings?.tools?.pen?.width === 7 &&
        stored.editorSettings.tools.pen.palette?.[7] === '#191919' &&
        stored.editorSettings.tools.highlighter?.width === 19
    } catch {
      return false
    }
  })
  first.close()
  await until('preference setup window closed', () => first.isDestroyed())

  const second = await manager.startPlugin('fast-image')
  second.webContents.setBackgroundThrottling(false)
  const check = source => second.webContents.executeJavaScript(source, true)
  await until('restored preference window loaded', () => !second.webContents.isLoading())
  await until('persisted tool preferences restored', () => check(
    `document.querySelector('#thicknessSlider')?.value === '7'`
  ))
  const restored = await check(`(() => {
    const swatches = () => [...document.querySelectorAll('.swatch')]
    const read = () => ({
      width: document.querySelector('#thicknessSlider').value,
      hidden: document.querySelector('#thicknessControl').hidden,
      selected: swatches().findIndex(button => button.getAttribute('aria-pressed') === 'true'),
      slot5: swatches()[5].style.getPropertyValue('--swatch'),
      slot7: swatches()[7].style.getPropertyValue('--swatch')
    })
    const states = {}
    for (const tool of ['pen', 'highlighter', 'text', 'annotations', 'pixels']) {
      document.querySelector('[data-tool="' + tool + '"]').click()
      states[tool] = read()
    }
    return states
  })()`)
  assert.deepEqual(restored.pen, {
    width: '7', hidden: false, selected: 7, slot5: '#fff8e8', slot7: '#191919'
  })
  assert.deepEqual(restored.highlighter, {
    width: '19', hidden: false, selected: 1, slot5: 'var(--well)', slot7: 'var(--well)'
  })
  assert.equal(restored.text.hidden, true)
  assert.equal(restored.text.selected, 4)
  assert.equal(restored.annotations.hidden, true)
  assert.equal(restored.annotations.selected, 5)
  assert.equal(restored.pixels.hidden, true)
  assert.equal(restored.pixels.selected, 0)
  second.close()
  await until('restored preference window closed', () => second.isDestroyed())
  console.log('PASS legacy palette migration and per-tool preferences persist across FastImage windows')
}

async function verifyHomeOperations(manager, root) {
  const libraryDir = path.join(root, 'plugins', 'fast-image', 'file')
  const trashDir = path.join(libraryDir, '.trash')
  const window = await manager.startPlugin('fast-image')
  window.webContents.setBackgroundThrottling(false)
  await until('FastImage home loaded for library operations', () => !window.webContents.isLoading())
  const evaluate = source => window.webContents.executeJavaScript(source, true)
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const key = (key, options = {}) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const exists = async target => {
    try { await fs.access(target); return true } catch { return false }
  }
  const focusCard = name => evaluate(`(() => {
    const card = [...document.querySelectorAll('.file-card')]
      .find(item => item.dataset.fileName === ${JSON.stringify(name)})
    if (!card) return false
    card.focus()
    card.dispatchEvent(new FocusEvent('focus'))
    return true
  })()`)

  await until('library files listed', () => evaluate(`!document.querySelector('#home').hidden &&
    document.querySelectorAll('.file-card').length === 4`))

  await evaluate(`document.querySelector('.file-card').focus()`)
  await key('s')
  await key('s')
  assert.equal(await evaluate(`document.querySelector('.btn-focused')?.id`), 'openBtn')
  await key('d')
  assert.equal(await evaluate(`document.querySelector('.btn-focused')?.id`), 'trashBtn')
  await key('a')
  assert.equal(await evaluate(`document.querySelector('.btn-focused')?.id`), 'openBtn')
  await key('w')
  assert.equal(await evaluate(`document.activeElement?.classList.contains('file-card')`), true)
  await key('w')
  await key('w')
  assert.equal(await evaluate(`document.activeElement?.id`), 'search')
  await evaluate(`document.querySelector('#search').dispatchEvent(new KeyboardEvent('keydown', {
    key: 'ArrowDown', bubbles: true, cancelable: true
  }))`)
  assert.equal(await evaluate(`document.activeElement?.classList.contains('file-card')`), true)

  assert.equal(await focusCard('原图.png'), true)
  await key('m')
  const renameState = await evaluate(`(() => {
    const input = document.querySelector('.file-rename-input')
    return input ? { value: input.value, start: input.selectionStart, end: input.selectionEnd } : null
  })()`)
  assert.equal(renameState.value, '原图.png')
  assert.equal(renameState.start, 0)
  assert.equal(renameState.end, '原图.png'.lastIndexOf('.'))
  await evaluate(`(() => {
    const input = document.querySelector('.file-rename-input')
    input.value = '原图.jpg'
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })()`)
  await until('format mismatch rejected', () => evaluate(
    `document.querySelector('#toast').textContent === fastImageText('renameFormat')`
  ))
  assert.equal(await exists(path.join(libraryDir, '原图.png')), true)
  assert.equal(await exists(path.join(libraryDir, '原图.jpg')), false)

  assert.equal(await focusCard('原图.png'), true)
  await key('m')
  await evaluate(`(() => {
    const input = document.querySelector('.file-rename-input')
    input.value = '首页改名.png'
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })()`)
  await until('renamed card appears', () => evaluate(
    `!!document.querySelector('.file-card[data-file-name="首页改名.png"]')`
  ))
  assert.equal(await exists(path.join(libraryDir, '首页改名.png')), true)
  assert.equal(await exists(path.join(libraryDir, '原图.png')), false)

  assert.equal(await focusCard('首页改名.png'), true)
  await key('delete')
  await until('file moved to trash', () => exists(path.join(trashDir, '首页改名.png')))
  assert.equal(await evaluate(
    `!!document.querySelector('.file-card[data-file-name="首页改名.png"]')`
  ), false)
  await click('#trashBtn')
  await until('trash view shows deleted file', () => evaluate(
    `!!document.querySelector('.file-card.is-deleted[data-file-name="首页改名.png"]')`
  ))
  assert.equal(await evaluate(`document.querySelector('#fileCount').textContent`),
    await evaluate(`fastImageText('footerDeleted', { count: 1 })`))
  await evaluate(`document.querySelector('.file-card.is-deleted[data-file-name="首页改名.png"]').click()`)
  await until('file restored to library', () => exists(path.join(libraryDir, '首页改名.png')))
  await until('trash view empty after restore', () => evaluate(`!document.querySelector('.file-card')`))
  await click('#trashBtn')
  await until('active library restored', () => evaluate(
    `!!document.querySelector('.file-card[data-file-name="首页改名.png"]')`
  ))

  const beforeOrder = await evaluate(
    `[...document.querySelectorAll('.file-card')].map(card => card.dataset.fileName)`
  )
  await evaluate(`(() => {
    const cards = [...document.querySelectorAll('.file-card')]
    const source = cards[0]
    const target = cards[cards.length - 1]
    const rect = target.getBoundingClientRect()
    const transfer = new DataTransfer()
    source.dispatchEvent(new DragEvent('dragstart', {
      bubbles: true, cancelable: true, dataTransfer: transfer
    }))
    document.querySelector('#fileGrid').dispatchEvent(new DragEvent('drop', {
      bubbles: true, cancelable: true, dataTransfer: transfer,
      clientX: rect.left + rect.width * 0.75,
      clientY: rect.top + rect.height / 2
    }))
  })()`)
  const expectedOrder = [...beforeOrder.slice(1), beforeOrder[0]]
  await until('card drag reorder persisted', () => evaluate(
    `JSON.stringify([...document.querySelectorAll('.file-card')].map(card => card.dataset.fileName)) === ${
      JSON.stringify(JSON.stringify(expectedOrder))}`
  ))

  assert.equal(await focusCard('照片.jpg'), true)
  await key('delete')
  await until('second file moved to trash', () => exists(path.join(trashDir, '照片.jpg')))
  await click('#trashBtn')
  await until('trash card visible before shred', () => evaluate(
    `!!document.querySelector('.file-card.is-deleted[data-file-name="照片.jpg"]')`
  ))
  await click('#emptyTrashBtn')
  await until('shred confirmation opened', () => evaluate(`document.querySelector('#confirmDialog').open`))
  await click('#confirmOk')
  await until('trash permanently emptied', async () =>
    !(await exists(path.join(trashDir, '照片.jpg'))))
  await until('trash view empty after shred', () => evaluate(`!document.querySelector('.file-card')`))
  await click('#trashBtn')
  await until('three active files remain', () => evaluate(
    `document.querySelectorAll('.file-card').length === 3`
  ))
  await click('#refreshBtn')
  await delay(120)
  assert.equal(await evaluate(`document.querySelectorAll('.file-card').length`), 3)

  window.close()
  await until('home operations window closed', () => window.isDestroyed())
  console.log('PASS footer keyboard navigation, rename selection/format guard, drag reorder, trash restore, and shred confirm')
}

async function verifyLongFileList(manager, root) {
  const libraryDir = path.join(root, 'plugins', 'fast-image', 'file')
  const names = Array.from({ length: 500 }, (_, index) => `fixture-${String(index).padStart(3, '0')}.png`)
  await Promise.all(names.map(name => fs.writeFile(path.join(libraryDir, name), '')))
  const win = await manager.startPlugin('fast-image')
  win.webContents.setBackgroundThrottling(false)
  const evaluate = source => win.webContents.executeJavaScript(source, true)
  const fileCard = name => `document.querySelector('.file-card[data-file-name="${name}"]')`
  const scroll = offset => evaluate(`document.querySelector('#fileGrid').scrollTop = ${offset}`)
  await until('large file library listed', () => evaluate(`!!${fileCard(names[0])}`))
  assert.ok(await evaluate(`document.querySelectorAll('.file-card').length < 60`))

  await evaluate(`(() => {
    const search = document.querySelector('#search')
    search.focus()
    search.value = 'FiXtUrE-'
    search.dispatchEvent(new Event('input'))
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    for (let row = 0; row < 30; row++) {
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    }
  })()`)
  assert.equal(await evaluate(`document.activeElement.dataset.fileName`), 'fixture-090.png')
  assert.ok(await evaluate(`document.querySelector('#fileGrid').scrollTop > 1000`))
  assert.ok(await evaluate(`document.querySelectorAll('.file-card').length < 60`))

  await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))`)
  const renameInput = 'document.querySelector(".file-rename-input")'
  assert.equal(await evaluate(`${renameInput}.selectionEnd`), 'fixture-090'.length)
  await scroll('document.querySelector("#fileGrid").scrollHeight')
  await until('last file rendered across scroll', () => evaluate(`!!${fileCard(names.at(-1))}`))
  assert.equal(await evaluate(`document.activeElement === ${renameInput}`), true)
  await evaluate(`${renameInput}.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await evaluate(`(() => {
    const search = document.querySelector('#search')
    search.value = ''
    search.dispatchEvent(new Event('input'))
  })()`)
  await until('first file rendered again', () => evaluate(`!!${fileCard(names[0])}`))

  win.setSize(540, 540)
  await until('narrow layout reflows to two columns', () => evaluate(`(() => {
    const [first, second, third] = [...document.querySelectorAll('.file-card')].slice(0, 3)
      .map(card => card.getBoundingClientRect())
    return first && second && third && first.top === second.top && third.top > first.top
  })()`))
  await evaluate(`(() => {
    window.testDrag = new DataTransfer()
    ${fileCard(names[0])}.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: window.testDrag }))
  })()`)
  await scroll('document.querySelector("#fileGrid").scrollHeight')
  await until('last file rendered while dragging', () => evaluate(`!!${fileCard(names.at(-1))}`))
  await evaluate(`(() => {
    const source = ${fileCard(names[0])}
    const target = ${fileCard(names.at(-1))}
    const rect = target.getBoundingClientRect()
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.testDrag,
      clientX: rect.left + rect.width * 0.75, clientY: rect.top + rect.height / 2 }))
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true }))
    delete window.testDrag
  })()`)
  await until('drop on an offscreen page persists', async () => {
    const { active } = JSON.parse(await fs.readFile(path.join(libraryDir, '.order.json'), 'utf8'))
    return active.indexOf(names[0]) === active.indexOf(names.at(-1)) + 1
  })
  win.close()
  await until('large file library window closed', () => win.isDestroyed())
  await Promise.all(names.map(name => fs.unlink(path.join(libraryDir, name))))
  console.log('PASS bounded file cards, narrow grid, cross-viewport keyboard navigation, rename and drag reorder')
}

async function verifyPdfRasterCache(manager) {
  const pdf = await PDFDocument.create()
  for (let index = 0; index < 3; index++) pdf.addPage([60, 80])
  const input = Buffer.from(await pdf.save()).toString('base64')
  const win = await manager.startPlugin('fast-image')
  win.webContents.setBackgroundThrottling(false)
  const evaluate = source => win.webContents.executeJavaScript(source, true)
  await until('FastImage model loaded for PDF cache', () => evaluate(`!!window.FastImageModel`))
  const result = await evaluate(`(async () => {
    const assets = (await hundun.fastImage.pdfAssets()).data
    const model = new FastImageModel.ImageDocument({
      format: 'pdf', bytes: Buffer.from(${JSON.stringify(input)}, 'base64')
    })
    await model.load(async () => assets)
    const originalRasterize = model.rasterize.bind(model)
    const requests = []
    model.rasterize = (index, cache) => {
      requests.push(index)
      return originalRasterize(index, cache)
    }
    const stroke = (page, color) => ({ kind: 'add', page, annotation: {
      kind: 'pen', id: String(page), points: [[10, 20], [30, 20]], color, width: 8,
      bounds: { x: 6, y: 16, width: 28, height: 8 }
    } })
    const actions = [stroke(0, '#ff0000'), stroke(1, '#0000ff'), stroke(2, '#00ff00'), {
      kind: 'move-pixels', page: 0, toPage: 1,
      rect: { x: 6, y: 16, width: 28, height: 8 },
      target: { x: 6, y: 36, width: 28, height: 8 }
    }, { kind: 'delete-page', page: 0 }]
    const engine = await import(assets.engine)
    const results = []
    try {
      for (const cursor of [3, 4, 5, 3, 4, 4]) {
        const data = await model.encode({ actions, cursor })
        const rasterized = requests.splice(0).sort()
        const loading = engine.getDocument({ data })
        try {
          const output = await loading.promise
          const page = await output.getPage(cursor === 5 ? 1 : 2)
          const viewport = page.getViewport({ scale: 2 })
          const canvas = document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          const ctx = canvas.getContext('2d')
          await page.render({ canvasContext: ctx, viewport }).promise
          results.push({
            rasterized, count: output.numPages,
            pixel: Array.from(ctx.getImageData(20, 40, 1, 1).data)
          })
        } finally {
          await loading.destroy()
        }
      }
    } finally {
      await model.dispose()
    }
    return results
  })()`)
  assert.deepEqual(result.map(save => save.rasterized), [[0, 1, 2], [0, 1], [0, 1], [0, 1], [0, 1], []])
  assert.deepEqual(result.map(save => save.count), [3, 3, 2, 3, 3, 3])
  assert.deepEqual(result.map(save => save.pixel), [
    [255, 255, 255, 255], [255, 0, 0, 255], [255, 0, 0, 255],
    [255, 255, 255, 255], [255, 0, 0, 255], [255, 0, 0, 255]
  ])
  win.close()
  await until('PDF cache test window closed', () => win.isDestroyed())
  console.log('PASS PDF export reuses independent rasters and invalidates cross-page moves, deletion, undo and redo')
}

async function verifyThemeAndTransition(manager) {
  const launched = await manager.launchPluginWithTransition('fast-image', { theme: 'light' })
  assert.equal(launched?.success, true)
  const window = manager.getPluginWindow('fast-image')
  await until('FastImage page loaded for theme handoff', () => !window.webContents.isLoading())
  window.webContents.setBackgroundThrottling(false)
  const evaluate = source => window.webContents.executeJavaScript(source, true)
  await until('FastImage app root ready', () => evaluate(`!!document.querySelector('.fastimage-app')`))
  await until('opening CRT finished', () => evaluate(
    `!document.documentElement.classList.contains('hundun-crt-squashed') && document.querySelector('.fastimage-app').className === 'fastimage-app'`
  ))

  const initial = await evaluate(`(() => {
    const root = document.querySelector('.fastimage-app')
    return {
      light: document.body.classList.contains('light-mode'),
      hostTheme: window.hundun.host.initialTheme,
      background: getComputedStyle(root).backgroundColor,
      rootId: root.id
    }
  })()`)
  assert.deepEqual(initial, {
    light: true,
    hostTheme: 'light',
    background: 'rgb(255, 243, 214)',
    rootId: 'app'
  })

  await manager.returnToParent('fast-image')
  const closed = await evaluate(`(() => {
    const root = document.querySelector('.fastimage-app')
    const style = getComputedStyle(root)
    return {
      squashed: document.documentElement.classList.contains('hundun-crt-squashed'),
      classes: root.className,
      background: style.backgroundColor,
      opacity: Number(style.opacity),
      transform: style.transform
    }
  })()`)
  assert.equal(closed.squashed, true)
  assert.ok(closed.classes.includes('hundun-crt-off'))
  assert.ok(!closed.classes.includes('hundun-crt-on'))
  assert.equal(closed.background, 'rgb(255, 243, 214)')
  assert.ok(closed.opacity < 0.05)
  assert.notEqual(closed.transform, 'matrix(1, 0, 0, 1, 0, 0)')

  const expand = manager._crtExpandJs
  manager._crtExpandJs = () => 'throw new Error("Injected CRT expansion failure")'
  try {
    const relaunched = await manager.launchPluginWithTransition('fast-image', { theme: 'dark' })
    assert.equal(relaunched?.success, true)
  } finally {
    await until('failed CRT expansion is logged', async () => {
      const file = path.join(app.getPath('userData'), 'logs', 'diagnostics.jsonl')
      const entries = await fs.readFile(file, 'utf8').catch(error => {
        if (error.code !== 'ENOENT') throw error
        return ''
      })
      return entries.includes('"event":"plugin-expand"')
    })
    manager._crtExpandJs = expand
  }
  await until('reused FastImage window restored after CRT on', () => evaluate(
    `!document.documentElement.classList.contains('hundun-crt-squashed') && document.querySelector('.fastimage-app').className === 'fastimage-app'`
  ))
  assert.equal(window.getOpacity(), 1)
  const reopened = await evaluate(`({
    light: document.body.classList.contains('light-mode'),
    background: getComputedStyle(document.querySelector('.fastimage-app')).backgroundColor
  })`)
  assert.deepEqual(reopened, { light: false, background: 'rgb(20, 20, 20)' })
  console.log('PASS parent theme handoff, CRT off collapse, and fallback after failed CRT expansion')
}

async function verifyDrawersAndPageEditing(manager, root, chooseFile) {
  const imagePath = path.join(root, 'page-edit.png')
  const jpegPath = path.join(root, 'page-edit.jpg')
  const pdfPath = path.join(root, 'page-edit.pdf')
  await fs.writeFile(imagePath, png(0xffff0000, 120))
  await fs.writeFile(jpegPath, nativeImage.createFromBuffer(png(0xffffffff)).toJPEG(95))
  const originalPdf = await PDFDocument.create()
  originalPdf.addPage([180, 200])
  const rotated = originalPdf.addPage([120, 210])
  rotated.setRotation(degrees(90))
  rotated.setCropBox(10, 10, 100, 180)
  rotated.drawRectangle({ x: 18, y: 30, width: 60, height: 60 })
  await fs.writeFile(pdfPath, await originalPdf.save())
  const libraryFile = file => path.join(root, 'plugins', 'fast-image', 'file', path.basename(file))
  let window
  const evaluate = source => window.webContents.executeJavaScript(source, true)
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const key = (key, options = {}) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const height = value => evaluate(`(() => {
    const slider = document.getElementById('heightSlider')
    slider.focus()
    slider.value = ${JSON.stringify(String(value))}
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  const draw = (start, end, index = 0) => evaluate(editScript([
    ['pointerdown', ...start], ['pointerup', ...end]
  ], index))
  const drag = (selector, dx, dy) => evaluate(`(() => {
    const handle = document.querySelector(${JSON.stringify(selector)})
    const bounds = handle.getBoundingClientRect()
    for (const [type, moveX, moveY] of [['pointerdown', 0, 0], ['pointerup', ${dx}, ${dy}]]) {
      handle.dispatchEvent(new PointerEvent(type, {
        pointerId: 2, button: 0, bubbles: true, cancelable: true,
        clientX: bounds.left + bounds.width / 2 + moveX, clientY: bounds.top + bounds.height / 2 + moveY
      }))
    }
  })()`)
  const start = async () => {
    window = await manager.startPlugin('fast-image')
    window.webContents.setBackgroundThrottling(false)
    await until('page editing window loaded', () => !window.webContents.isLoading())
  }
  const open = async (file, imported = false) => {
    if (imported) await click(`.file-card[data-file-name="${path.basename(file)}"]`)
    else {
      chooseFile(file)
      await click('#openBtn')
    }
    await until('page rendered', () => evaluate(`document.querySelector('.page:not([hidden]) canvas')?.width > 1`))
  }
  const back = async () => {
    await click('#backBtn')
    await until('left page editor', () => evaluate(`!document.getElementById('home').hidden`))
  }
  const raster = async file => nativeImage.createFromBuffer(await fs.readFile(libraryFile(file)))
  const waitHeight = (file, expected) =>
    until(`original ${path.extname(file)} height ${expected}`, async () => (await raster(file)).getSize().height === expected)
  const pdf = () => fs.readFile(libraryFile(pdfPath)).then(bytes => PDFDocument.load(bytes))

  await start()
  await open(imagePath)
  await key('Tab', { ctrlKey: true })
  await key('ArrowRight', { shiftKey: true })
  assert.equal(await evaluate(`document.querySelector('#toolDrawer .tool:nth-child(2)').dataset.tool`), 'pen')
  assert.equal(await evaluate(`document.querySelector('#toolDrawer .tool[aria-pressed="true"]').dataset.tool`), 'pen')
  window.setSize(550, 540)
  await until('narrow palette reflows', () => evaluate('getComputedStyle(document.querySelector("#palette")).gridTemplateColumns.split(" ").length === 4'))
  await click('#paletteToggle')
  await click('.swatch:nth-child(5)')
  const swatches = () => evaluate(`Array.from(document.querySelectorAll('.swatch'), item => item.style.getPropertyValue('--swatch'))`)
  const before = await swatches()
  const selected = await evaluate(`Array.from(document.querySelectorAll('.swatch')).findIndex(item => item.ariaPressed === 'true')`)
  const columns = await evaluate(`getComputedStyle(document.querySelector('#palette')).gridTemplateColumns.split(' ').length`)
  if (selected < columns) await click(`.swatch:nth-child(${columns + 1})`)
  const source = Math.max(selected, columns)
  const sourceColor = before[source]
  await key('W', { shiftKey: true })
  assert.equal((await swatches())[source - columns], sourceColor)
  window.setSize(800, 540)

  await click('[data-tool="text"]')
  await draw([20, 15], [105, 55])
  const box = () => evaluate(`document.querySelector('.text-frame')?.style.cssText`)
  const initial = await box()
  await drag('.text-move', 8, 9)
  assert.notEqual(await box(), initial)
  await evaluate(`document.querySelector('.text-box').value = 'FastImage'`)
  await draw([160, 90], [160, 90])
  assert.equal(await box(), undefined)
  await click('[data-tool="annotations"]')
  await draw([28, 23], [116, 80])
  await key('Enter')
  assert.equal(await evaluate(`document.querySelector('.text-box').value`), 'FastImage')
  const beforeResize = await box()
  await drag('.text-resize', 15, 10)
  assert.notEqual(await box(), beforeResize)
  await click('.swatch:nth-child(2)')
  assert.equal(await evaluate(`document.querySelector('.text-box').style.color`), 'rgb(255, 0, 0)')
  const originalFont = await evaluate(`parseFloat(document.querySelector('.text-box').style.fontSize)`)
  await evaluate(`document.querySelector('.text-box').value = 'Updated text'`)
  await key('Enter', { ctrlKey: true })
  const selectionRect = () => evaluate(`document.querySelector('.selection').style.cssText`)
  const beforeScale = await selectionRect()
  await drag('.selection-handle[data-corner="se"]', 15, 12)
  await until('scaled text selection', async () => await selectionRect() !== beforeScale)
  await key('Enter')
  assert.equal(await evaluate(`document.querySelector('.text-box').value`), 'Updated text')
  assert.ok(await evaluate(`parseFloat(document.querySelector('.text-box').style.fontSize)`) > originalFont)
  await key('Escape')
  await click('[data-tool="pixels"]')
  await draw([5, 70], [28, 90])
  await until('pixel scale handles visible', () => evaluate(`!document.querySelector('.selection').hidden`))
  const beforePixelScale = await selectionRect()
  await drag('.selection-handle[data-corner="se"]', 28, 22)
  await until('scaled pixel selection', async () => await selectionRect() !== beforePixelScale)

  await click('[data-tool="pageLength"]')
  assert.equal(await evaluate(`Number(document.querySelector('#heightSlider').max)`), 255)
  await height(70)
  await waitHeight(imagePath, 70)
  await height(80)
  await waitHeight(imagePath, 80)
  await evaluate(`document.querySelector('#viewport').focus()`)
  await key('z', { ctrlKey: true })
  await waitHeight(imagePath, 120)
  await key('y', { ctrlKey: true })
  await waitHeight(imagePath, 80)
  window.close()
  await until('page editing window closed', () => window.isDestroyed())
  await start()
  await open(imagePath, true)
  assert.equal(await evaluate(`document.querySelector('#toolDrawer .tool:nth-child(2)').dataset.tool`), 'pen')
  assert.equal((await swatches())[source - columns], sourceColor)
  await click('[data-tool="pageLength"]')
  await height(255)
  await waitHeight(imagePath, 255)
  const restored = (await raster(imagePath)).toBitmap()
  assert.deepEqual([...restored.subarray(110 * 180 * 4, 110 * 180 * 4 + 4)], [0, 0, 255, 255])
  assert.deepEqual([...restored.subarray(200 * 180 * 4, 200 * 180 * 4 + 4)], [255, 255, 255, 255])
  await height(0)
  assert.equal(await evaluate(`document.querySelector('#confirmDialog').open`), false)
  assert.equal(await evaluate(`document.querySelector('#heightSlider').value`), '255')
  await back()
  await open(jpegPath)
  await click('[data-tool="pageLength"]')
  assert.equal(await evaluate(`Number(document.querySelector('#heightSlider').max)`), 720)
  await height(390)
  await waitHeight(jpegPath, 390)
  await back()
  await open(jpegPath, true)
  await key('z', { ctrlKey: true })
  await waitHeight(jpegPath, 360)
  await back()

  await open(pdfPath)
  await click('[data-tool="pageLength"]')
  await evaluate(`document.querySelector('.page[data-page="1"]').scrollIntoView()`)
  await until('scroll updates focused page', () => evaluate(`document.querySelector('.focused-page')?.dataset.page === '1'`))
  await height(100)
  await until('rotated PDF page cropped along visual height', async () => {
    const current = (await pdf()).getPage(1)
    return current.getRotation().angle === 90 && current.getCropBox().width === 50 && current.getCropBox().height === 180
  })
  await height(0)
  assert.equal(await evaluate(`document.querySelector('#confirmDialog').open`), true)
  await click('#confirmCancel')
  await until('restored height after cancelling deletion', () => evaluate(`(() => {
    const slider = document.querySelector('#heightSlider')
    return !slider.disabled && slider.value === '100'
  })()`))
  await height(0)
  assert.equal(await evaluate(`document.querySelector('#confirmDialog').open`), true)
  await click('#confirmOk')
  await until('page removed from original PDF', async () => (await pdf()).getPageCount() === 1)
  assert.equal(await evaluate(`document.querySelector('.focused-page').dataset.page`), '0')
  await key('z', { ctrlKey: true })
  await until('undo restored deleted PDF page', async () => (await pdf()).getPageCount() === 2)
  await key('z', { ctrlKey: true })
  await until('undo restored the full rotated PDF page', async () => (await pdf()).getPage(1).getCropBox().width === 100)
  window.close()
  await until('page editing window closed after saving PDF', () => window.isDestroyed())
  console.log('PASS persistent drawer swaps, editable text, proportional selections, and live raster/PDF page operations')
}

async function verifyCrossPageEditing(manager, root, chooseFile) {
  const pdfPath = path.join(root, 'cross-page.pdf')
  const fixture = await PDFDocument.create()
  const first = fixture.addPage([70, 90])
  first.drawRectangle({ x: 10, y: 10, width: 25, height: 20, color: rgb(0, 0, 1) })
  fixture.addPage([60, 80])
  await fs.writeFile(pdfPath, await fixture.save())
  const libraryFile = path.join(root, 'plugins', 'fast-image', 'file', 'cross-page.pdf')
  const window = await manager.startPlugin('fast-image')
  window.webContents.setBackgroundThrottling(false)
  await until('cross-page window loaded', () => !window.webContents.isLoading())
  const evaluate = source => window.webContents.executeJavaScript(source, true)
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const key = (key, options = {}) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const edit = (steps, page = 0) => evaluate(editScript(steps, page))
  const savedIdle = () => until('cross-page autosave idle', () => evaluate(
    `document.querySelector('#saveStatus').textContent === fastImageText('saved')`
  ))
  const waitPages = () => until('both cross-page PDF pages rendered', () => evaluate(`(() => {
    const canvases = [...document.querySelectorAll('.page canvas')]
    return canvases.length === 2 && canvases.every(canvas => canvas.width > 1)
  })()`))
  const selectSwatch = color => evaluate(`(() => {
    const button = [...document.querySelectorAll('.swatch')]
      .find(item => item.style.getPropertyValue('--swatch') === ${JSON.stringify(color)})
    if (!button) return false
    button.click()
    return true
  })()`)
  const canvasInspect = queries => evaluate(`(() => {
    const queries = ${JSON.stringify(queries)}
    return queries.map(query => {
      const canvas = document.querySelector('.page[data-page="' + query.page + '"] canvas')
      const context = canvas.getContext('2d')
      if (query.point) return Array.from(context.getImageData(query.point[0], query.point[1], 1, 1).data)
      const [x, y, width, height] = query.rect
      const data = context.getImageData(x, y, width, height).data
      let dark = 0
      for (let offset = 0; offset < data.length; offset += 4) {
        if (data[offset + 3] > 100 && data[offset] < 100 && data[offset + 1] < 100 && data[offset + 2] < 100) dark++
      }
      return dark
    })
  })()`)
  const pdfInspect = queries => evaluate(`(async () => {
    const paths = (await window.hundun.fastImage.pdfAssets()).data
    const engine = await import(paths.engine)
    const data = new Uint8Array(require('node:fs').readFileSync(${JSON.stringify(libraryFile)}))
    const loading = engine.getDocument({ data })
    try {
      const pdf = await loading.promise
      const surfaces = new Map()
      const queries = ${JSON.stringify(queries)}
      const results = []
      for (const query of queries) {
        if (!surfaces.has(query.page)) {
          const page = await pdf.getPage(query.page + 1)
          const viewport = page.getViewport({ scale: 2 })
          const surface = document.createElement('canvas')
          surface.width = viewport.width
          surface.height = viewport.height
          const context = surface.getContext('2d')
          await page.render({ canvasContext: context, viewport }).promise
          surfaces.set(query.page, surface)
        }
        const context = surfaces.get(query.page).getContext('2d')
        if (query.point) {
          results.push(Array.from(context.getImageData(query.point[0], query.point[1], 1, 1).data))
          continue
        }
        const [x, y, width, height] = query.rect
        const pixels = context.getImageData(x, y, width, height).data
        let dark = 0
        for (let offset = 0; offset < pixels.length; offset += 4) {
          if (pixels[offset + 3] > 100 && pixels[offset] < 100 && pixels[offset + 1] < 100 && pixels[offset + 2] < 100) dark++
        }
        results.push(dark)
      }
      return results
    } finally {
      await loading.destroy()
    }
  })()`)
  const moveTextBox = (page, x, y) => evaluate(`(() => {
    const frame = document.querySelector('.text-frame')
    const fromCanvas = frame.closest('.page').querySelector('canvas')
    const handle = frame.querySelector('.text-move')
    const fromCanvasBox = fromCanvas.getBoundingClientRect()
    const fromBox = frame.getBoundingClientRect()
    const handleBox = handle.getBoundingClientRect()
    const fromScale = fromCanvasBox.width / fromCanvas.width
    const framePage = [(fromBox.left - fromCanvasBox.left) / fromScale, (fromBox.top - fromCanvasBox.top) / fromScale]
    const handlePage = [
      (handleBox.left + handleBox.width / 2 - fromCanvasBox.left) / fromScale,
      (handleBox.top + handleBox.height / 2 - fromCanvasBox.top) / fromScale
    ]
    const targetCanvas = document.querySelector('.page[data-page="${page}"] canvas')
    const targetBox = targetCanvas.getBoundingClientRect()
    const targetScale = targetBox.width / targetCanvas.width
    const targetHandle = [
      ${x} + (handlePage[0] - framePage[0]),
      ${y} + (handlePage[1] - framePage[1])
    ]
    const clientX = targetBox.left + targetHandle[0] * targetScale
    const clientY = targetBox.top + targetHandle[1] * targetScale
    const startX = handleBox.left + handleBox.width / 2
    const startY = handleBox.top + handleBox.height / 2
    const fire = (type, px, py) => handle.dispatchEvent(new PointerEvent(type, {
      pointerId: 5, button: 0, bubbles: true, cancelable: true, clientX: px, clientY: py
    }))
    fire('pointerdown', startX, startY)
    fire('pointermove', clientX, clientY)
    fire('pointerup', clientX, clientY)
    return {
      page: frame.closest('.page').dataset.page,
      left: frame.style.left,
      top: frame.style.top
    }
  })()`)
  const dragSelection = (fromPage, fromPoint, toPage, toPoint) => evaluate(`(() => {
    const fromCanvas = document.querySelector('.page[data-page="${fromPage}"] canvas')
    const toCanvas = document.querySelector('.page[data-page="${toPage}"] canvas')
    const project = (canvas, point) => {
      const box = canvas.getBoundingClientRect()
      return [box.left + point[0] * box.width / canvas.width, box.top + point[1] * box.height / canvas.height]
    }
    const start = project(fromCanvas, ${JSON.stringify(fromPoint)})
    const end = project(toCanvas, ${JSON.stringify(toPoint)})
    const fire = (type, point) => fromCanvas.dispatchEvent(new PointerEvent(type, {
      pointerId: 6, button: 0, bubbles: true, cancelable: true, clientX: point[0], clientY: point[1]
    }))
    fire('pointerdown', start)
    fire('pointermove', end)
    fire('pointerup', end)
    return true
  })()`)
  const red = pixel => pixel[0] > 180 && pixel[1] < 80 && pixel[2] < 80 && pixel[3] > 100
  const blue = pixel => pixel[2] > 180 && pixel[0] < 80 && pixel[1] < 80 && pixel[3] > 100
  const white = pixel => pixel[0] > 240 && pixel[1] > 240 && pixel[2] > 240 && pixel[3] > 200

  chooseFile(pdfPath)
  await click('#openBtn')
  await waitPages()

  await click('[data-tool="text"]')
  assert.equal(await selectSwatch('#000000'), true)
  await edit([['pointerdown', 10, 10], ['pointerup', 100, 40]], 0)
  await until('text frame created on first page', () => evaluate(
    `!!document.querySelector('.page[data-page="0"] .text-frame')`
  ))
  const movedNewText = await moveTextBox(1, 10, 30)
  assert.equal(movedNewText.page, '1')
  assert.equal(await evaluate(`!!document.querySelector('.page[data-page="1"] .text-frame')`), true)
  await evaluate(`document.querySelector('.text-box').value = 'Cross page'`)
  await key('Enter', { ctrlKey: true })
  await until('new text frame closed', () => evaluate(`!document.querySelector('.text-frame')`))
  await savedIdle()
  await until('new text appears on second page', async () => {
    const [firstCount, secondCount] = await canvasInspect([
      { page: 0, rect: [10, 10, 90, 30] },
      { page: 1, rect: [10, 30, 90, 30] }
    ])
    return firstCount === 0 && secondCount > 0
  })

  await click('[data-tool="annotations"]')
  await edit([['pointerdown', 10, 30], ['pointerup', 100, 60]], 1)
  await evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(true)))')
  assert.equal(await evaluate(`!document.querySelector('.selection').hidden`), true)
  await key('Enter')
  assert.equal(await evaluate(`document.querySelector('.text-box')?.value`), 'Cross page')
  const movedExistingText = await moveTextBox(0, 10, 10)
  assert.equal(movedExistingText.page, '0')
  await evaluate(`document.querySelector('.text-box').value = 'Moved back'`)
  await key('Enter', { ctrlKey: true })
  await until('edited text committed back on first page', async () => {
    const [firstCount, secondCount] = await canvasInspect([
      { page: 0, rect: [10, 10, 90, 30] },
      { page: 1, rect: [10, 30, 90, 30] }
    ])
    return firstCount > 0 && secondCount === 0
  })
  await savedIdle()
  await key('z', { ctrlKey: true })
  await until('undo returns text to second page', async () => {
    const [firstCount, secondCount] = await canvasInspect([
      { page: 0, rect: [10, 10, 90, 30] },
      { page: 1, rect: [10, 30, 90, 30] }
    ])
    return firstCount === 0 && secondCount > 0
  })
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo moves text back to first page', async () => {
    const [firstCount, secondCount] = await canvasInspect([
      { page: 0, rect: [10, 10, 90, 30] },
      { page: 1, rect: [10, 30, 90, 30] }
    ])
    return firstCount > 0 && secondCount === 0
  })
  await savedIdle()
  console.log('PASS cross-page text box move, existing text edit, and undo/redo')

  await click('[data-tool="pen"]')
  assert.equal(await selectSwatch('#ff0000'), true)
  await edit([['pointerdown', 20, 70], ['pointerup', 80, 70]], 0)
  await until('red pen stroke on first page', async () => {
    const [pixel] = await canvasInspect([{ page: 0, point: [50, 70] }])
    return red(pixel)
  })
  await savedIdle()

  await click('[data-tool="annotations"]')
  await edit([['pointerdown', 15, 62], ['pointerup', 85, 78]], 0)
  await evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(true)))')
  assert.equal(await evaluate(`!document.querySelector('.selection').hidden`), true)
  await dragSelection(0, [50, 70], 1, [50, 30])
  await until('annotation moved to second page', async () => {
    const [source, target] = await canvasInspect([
      { page: 0, point: [50, 70] },
      { page: 1, point: [50, 30] }
    ])
    return !red(source) && red(target)
  })
  await savedIdle()
  await key('z', { ctrlKey: true })
  await until('undo returns annotation to first page', async () => {
    const [source, target] = await canvasInspect([
      { page: 0, point: [50, 70] },
      { page: 1, point: [50, 30] }
    ])
    return red(source) && !red(target)
  })
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo moves annotation back to second page', async () => {
    const [source, target] = await canvasInspect([
      { page: 0, point: [50, 70] },
      { page: 1, point: [50, 30] }
    ])
    return !red(source) && red(target)
  })
  await savedIdle()
  console.log('PASS cross-page annotation selection move and undo/redo')

  await click('[data-tool="pixels"]')
  assert.equal(blue((await canvasInspect([{ page: 0, point: [45, 140] }]))[0]), true)
  await edit([['pointerdown', 15, 115], ['pointerup', 75, 165]], 0)
  await evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(true)))')
  assert.equal(await evaluate(`!document.querySelector('.selection').hidden`), true)
  await dragSelection(0, [45, 140], 1, [50, 120])
  await until('pixel selection moved to second page', async () => {
    const [source, target] = await canvasInspect([
      { page: 0, point: [45, 140] },
      { page: 1, point: [50, 120] }
    ])
    return white(source) && blue(target)
  })
  await savedIdle()
  await key('z', { ctrlKey: true })
  await until('undo returns pixels to first page', async () => {
    const [source, target] = await canvasInspect([
      { page: 0, point: [45, 140] },
      { page: 1, point: [50, 120] }
    ])
    return blue(source) && !blue(target)
  })
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo moves pixels back to second page', async () => {
    const [source, target] = await canvasInspect([
      { page: 0, point: [45, 140] },
      { page: 1, point: [50, 120] }
    ])
    return white(source) && blue(target)
  })
  await savedIdle()
  console.log('PASS cross-page pixel selection move and undo/redo')

  const pdfState = await pdfInspect([
    { page: 0, rect: [10, 10, 90, 30] },
    { page: 1, rect: [10, 30, 90, 30] },
    { page: 0, point: [50, 70] },
    { page: 1, point: [50, 30] },
    { page: 0, point: [45, 140] },
    { page: 1, point: [50, 120] }
  ])
  assert.ok(pdfState[0] > 0)
  assert.equal(pdfState[1], 0)
  assert.equal(red(pdfState[2]), false)
  assert.equal(red(pdfState[3]), true)
  assert.equal(white(pdfState[4]), true)
  assert.equal(blue(pdfState[5]), true)
  console.log('PASS cross-page edits written back to the original PDF')

  await click('#backBtn')
  await until('left cross-page editor', () => evaluate(`!document.getElementById('home').hidden`))
  await click('.file-card[data-file-name="cross-page.pdf"]')
  await waitPages()
  const reopened = await canvasInspect([
    { page: 0, rect: [10, 10, 90, 30] },
    { page: 1, rect: [10, 30, 90, 30] },
    { page: 0, point: [50, 70] },
    { page: 1, point: [50, 30] },
    { page: 0, point: [45, 140] },
    { page: 1, point: [50, 120] }
  ])
  assert.ok(reopened[0] > 0)
  assert.equal(reopened[1], 0)
  assert.equal(red(reopened[2]), false)
  assert.equal(red(reopened[3]), true)
  assert.equal(white(reopened[4]), true)
  assert.equal(blue(reopened[5]), true)
  window.close()
  await until('cross-page window closed', () => window.isDestroyed())
  console.log('PASS cross-page edits persist after reopening the PDF')
}

async function verifyImageLayersAndRotation(manager, root, chooseFile) {
  const basePath = path.join(root, 'layers.png')
  const redPath = path.join(root, 'overlay-red.png')
  const bluePath = path.join(root, 'overlay-blue.png')
  const redBytes = layeredPng(80, 40, 0xffff0000)
  const blueBytes = layeredPng(40, 20, 0xff0000ff)
  await fs.writeFile(basePath, png(0xffffffff, 360))
  await fs.writeFile(redPath, redBytes)
  await fs.writeFile(bluePath, blueBytes)
  const libraryDir = path.join(root, 'plugins', 'fast-image', 'file')
  const libraryBase = path.join(libraryDir, 'layers.png')
  let window
  const evaluate = async source => {
    try {
      return await window.webContents.executeJavaScript(source, true)
    } catch (error) {
      throw new Error(`Renderer evaluation failed: ${source}`, { cause: error })
    }
  }
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const key = (key, options = {}) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const edit = (steps, page = 0) => evaluate(editScript(steps, page))
  const pixelAt = (x, y, page = 0) => evaluate(`(() => {
    const canvas = document.querySelector('.page[data-page="${page}"] canvas')
    return Array.from(canvas.getContext('2d').getImageData(${x}, ${y}, 1, 1).data)
  })()`)
  const selectSwatch = color => evaluate(`(() => {
    const button = [...document.querySelectorAll('.swatch')]
      .find(item => item.style.getPropertyValue('--swatch') === ${JSON.stringify(color)})
    if (!button) return false
    button.click()
    return true
  })()`)
  const selection = () => evaluate(selectionInfoScript())
  const savedIdle = () => until('image layer autosave idle', () => evaluate(
    `document.querySelector('#saveStatus').textContent === fastImageText('saved')`
  ))
  const isRed = pixel => pixel[0] > 180 && pixel[1] < 80 && pixel[2] < 80 && pixel[3] > 100
  const isBlue = pixel => pixel[2] > 180 && pixel[0] < 80 && pixel[1] < 80 && pixel[3] > 100
  const isGreen = pixel => pixel[1] > 60 && pixel[0] < 120 && pixel[2] < 120 && pixel[3] > 100
  const isWhite = pixel => pixel[0] > 240 && pixel[1] > 240 && pixel[2] > 240 && pixel[3] > 200
  const start = async () => {
    window = await manager.startPlugin('fast-image')
    window.webContents.setBackgroundThrottling(false)
    await until('image layer window loaded', () => !window.webContents.isLoading())
  }
  const openCard = async name => {
    await click(`.file-card[data-file-name="${name}"]`)
    await until('image layer document rendered', () => evaluate(
      `document.querySelector('.page:not([hidden]) canvas')?.width > 1`
    ))
  }

  await start()
  chooseFile(basePath)
  await click('#openBtn')
  await until('image layer document rendered', () => evaluate(`document.querySelector('.page canvas')?.width > 1`))

  clipboard.writeImage(nativeImage.createFromBuffer(redBytes))
  await evaluate(`document.body.focus(); document.querySelector('#viewport').focus(); true`)
  window.webContents.paste()
  await until('clipboard red image inserted', async () => {
    const info = await selection()
    return !info.hidden && isRed(await pixelAt(90, 180))
  })
  const pasted = await selection()
  assert.deepEqual(
    [pasted.x, pasted.y, pasted.width, pasted.height].map(value => Math.round(value)),
    [50, 160, 80, 40]
  )
  assert.equal(await evaluate(`document.querySelector('.tool[aria-pressed="true"]').dataset.tool`), 'annotations')
  await savedIdle()

  clipboard.writeImage(nativeImage.createFromBuffer(blueBytes))
  window.webContents.paste()
  await until('image paste blocked by selection', () => evaluate(
    `!document.querySelector('#toast').hidden &&
      document.querySelector('#toast').textContent === fastImageText('selectionBlocksImage')`
  ))
  assert.equal(isRed(await pixelAt(90, 180)), true)
  await key('Escape')
  await until('selection cleared before drop', async () => (await selection()).hidden)

  await evaluate(dropImageScript(blueBytes.toString('base64'), 'overlay-blue.png', 90, 180))
  await until('dropped blue image inserted above red', async () => {
    const info = await selection()
    return !info.hidden && isBlue(await pixelAt(90, 180))
  })
  const dropped = await selection()
  assert.deepEqual(
    [dropped.x, dropped.y, dropped.width, dropped.height].map(value => Math.round(value)),
    [70, 170, 40, 20]
  )
  await savedIdle()

  await key('ArrowDown')
  await until('blue image moved below red', async () => isRed(await pixelAt(90, 180)))
  await key('ArrowUp')
  await until('blue image moved above red', async () => isBlue(await pixelAt(90, 180)))
  await key('ArrowDown')
  await until('blue image moved below red again', async () => isRed(await pixelAt(90, 180)))
  assert.equal(await key('w', { ctrlKey: true }), false)
  await until('Ctrl+W moves selected image layer up', async () => isBlue(await pixelAt(90, 180)))
  assert.equal(window.isDestroyed(), false)
  await key('s', { ctrlKey: true })
  await until('Ctrl+S moves selected image layer down', async () => isRed(await pixelAt(90, 180)))
  await key('w', { ctrlKey: true })
  await until('Ctrl+W restores top image layer', async () => isBlue(await pixelAt(90, 180)))
  await savedIdle()

  await evaluate(dragSelectionHandleScript('se', 20, 10))
  await until('selected image scaled proportionally', async () => {
    const info = await selection()
    return Math.abs(info.width - 60) < 1 && Math.abs(info.height - 30) < 1
  })
  assert.equal(isWhite(await pixelAt(131, 191)), true)
  await evaluate(rotateSelectionHandleScript(37))
  await until('selected image rotated freely', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.rotation - 37) < 0.5
  })
  await until('rotated image reaches outside unrotated box', async () => isBlue(await pixelAt(131, 191)))
  await evaluate(rotateSelectionHandleScript(20, true))
  await until('Shift rotation snaps image to 15 degree steps', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.rotation - 60) < 0.5
  })
  await evaluate(`document.querySelector('.selection-rotate').dispatchEvent(
    new MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 })
  )`)
  await until('double-click resets selection rotation', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.rotation) < 0.5
  })
  await key('z', { ctrlKey: true })
  await until('undo restores snapped rotation in one step', async () => isBlue(await pixelAt(113, 207)))
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo resets rotation in one step', async () => isWhite(await pixelAt(113, 207)))
  await savedIdle()

  await click('[data-tool="pen"]')
  await evaluate(`(() => {
    const slider = document.getElementById('thicknessSlider')
    slider.value = '3'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  assert.equal(await selectSwatch('#008000'), true)
  await edit([['pointerdown', 40, 185], ['pointermove', 90, 185], ['pointerup', 140, 185]])
  await until('green annotation stroke visible', async () => isGreen(await pixelAt(45, 185)))
  await click('[data-tool="annotations"]')
  await edit([['pointerdown', 35, 155], ['pointermove', 90, 180], ['pointerup', 145, 205]])
  await until('annotation selection spans images and stroke', async () => {
    const info = await selection()
    return !info.hidden && info.width > 95 && Math.abs(info.height - 40) < 1
  })
  await edit([['pointerdown', 90, 180], ['pointermove', 90, 200], ['pointerup', 90, 220]])
  await until('multi-layer selection moved together', async () =>
    isBlue(await pixelAt(90, 235)) && isWhite(await pixelAt(90, 180)))
  assert.equal(isGreen(await pixelAt(45, 225)), true)
  await savedIdle()

  await evaluate(dragSelectionHandleScript('se', 150, 60))
  await until('multi-layer selection scaled proportionally', async () => {
    const info = await selection()
    return Math.abs(info.width - 141.5) < 1 && Math.abs(info.height - 55) < 1
  })
  await until('scaled blue image and green stroke visible', async () =>
    isBlue(await pixelAt(123, 240)) && isGreen(await pixelAt(60, 234)))
  assert.equal(isBlue(await pixelAt(161, 252)), true)
  await evaluate(rotateSelectionHandleScript(20))
  await until('multi-layer selection rotated away from old corner', async () =>
    !isBlue(await pixelAt(161, 252)))
  await key('z', { ctrlKey: true })
  await until('undo restores multi-layer rotation', async () => isBlue(await pixelAt(161, 252)))
  await savedIdle()

  const saved = nativeImage.createFromBuffer(await fs.readFile(libraryBase)).toBitmap()
  const bitmapPixel = (x, y) => [...saved.subarray((y * 180 + x) * 4, (y * 180 + x) * 4 + 4)]
  assert.deepEqual(bitmapPixel(124, 240), [255, 0, 0, 255])
  assert.ok(bitmapPixel(60, 234)[1] > 60)
  window.close()
  await until('image layer window closed', () => window.isDestroyed())

  await start()
  await openCard('layers.png')
  await until('image layers persist after reopen', async () =>
    isBlue(await pixelAt(123, 240)) && isGreen(await pixelAt(60, 234)) && isRed(await pixelAt(60, 210)))
  await until('green stroke restored on top of red layer', async () => isGreen(await pixelAt(60, 234)))
  window.close()
  await until('image layer reopen window closed', () => window.isDestroyed())
  console.log('PASS clipboard/drop image layers, z-order shortcuts, scale/rotate snap, multi-layer transforms, and reopen')
}

async function verifyRotatedImageMoveAndScale(manager, root, chooseFile) {
  const basePath = path.join(root, 'rotated-move.png')
  await fs.writeFile(basePath, png(0xffffffff, 360))
  let window
  const evaluate = async source => {
    try {
      return await window.webContents.executeJavaScript(source, true)
    } catch (error) {
      throw new Error(`Renderer evaluation failed: ${source}`, { cause: error })
    }
  }
  const key = (key, options = {}) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const selection = () => evaluate(selectionInfoScript())
  const blueBox = () => evaluate(`(() => {
    const canvas = document.querySelector('.page canvas')
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    let minX = canvas.width
    let minY = canvas.height
    let maxX = -1
    let maxY = -1
    let count = 0
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const offset = (y * canvas.width + x) * 4
        if (data[offset + 2] > 180 && data[offset] < 80 && data[offset + 1] < 80 && data[offset + 3] > 100) {
          count++
          minX = Math.min(minX, x)
          minY = Math.min(minY, y)
          maxX = Math.max(maxX, x)
          maxY = Math.max(maxY, y)
        }
      }
    }
    return { count, minX, minY, maxX, maxY }
  })()`)
  const savedIdle = () => until('rotated image autosave idle', () => evaluate(
    `document.querySelector('#saveStatus').textContent === fastImageText('saved')`
  ))

  window = await manager.startPlugin('fast-image')
  window.webContents.setBackgroundThrottling(false)
  await until('rotated image window loaded', () => !window.webContents.isLoading())
  chooseFile(basePath)
  await evaluate(`document.querySelector('#openBtn').click()`)
  await until('rotated image document rendered', () => evaluate(`document.querySelector('.page canvas')?.width > 1`))

  const width = 80
  const height = 40
  const bitmap = Buffer.alloc(width * height * 4)
  for (let offset = 0; offset < bitmap.length; offset += 4) bitmap.writeUInt32LE(0xff0000ff, offset)
  clipboard.writeImage(nativeImage.createFromBitmap(bitmap, { width, height }))
  await evaluate(`document.body.focus(); document.querySelector('#viewport').focus(); true`)
  window.webContents.paste()
  await until('rotated image pasted and selected', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.x - 50) < 1 && Math.abs(info.y - 160) < 1
  })
  const initialBox = await blueBox()
  assert.equal(initialBox.count > 0, true)

  await evaluate(rotateSelectionHandleScript(37))
  await until('image ready to move after rotation', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.rotation - 37) < 0.5
  })
  const rotatedBox = await blueBox()
  assert.ok(rotatedBox.minX < initialBox.minX && rotatedBox.minY < initialBox.minY)

  await evaluate(`(() => {
    const info = ${selectionInfoScript()}
    const canvas = document.querySelector('.page canvas')
    const box = canvas.getBoundingClientRect()
    const scale = box.width / canvas.width
    const startX = box.left + (info.x + info.width / 2) * scale
    const startY = box.top + (info.y + info.height / 2) * scale
    const fire = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerId: 41, button: 0, bubbles: true, cancelable: true, clientX: x, clientY: y
    }))
    fire('pointerdown', startX, startY)
    fire('pointermove', startX + 12 * scale, startY + 18 * scale)
    fire('pointerup', startX + 12 * scale, startY + 18 * scale)
  })()`)
  await until('rotated image moved by dragging', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.x - 62) < 1 && Math.abs(info.y - 178) < 1 &&
      Math.abs(info.rotation - 37) < 0.5
  })
  const movedBox = await blueBox()
  assert.ok(Math.abs(movedBox.minX - rotatedBox.minX - 12) <= 1)
  assert.ok(Math.abs(movedBox.minY - rotatedBox.minY - 18) <= 1)

  await evaluate(dragSelectionHandleScript('se', 20, 0))
  await until('rotated image scaled by corner handle', async () => {
    const info = await selection()
    return !info.hidden && info.width > 85 && Math.abs(info.width / info.height - 2) < 0.05 &&
      Math.abs(info.rotation - 37) < 0.5
  })
  const scaledBox = await blueBox()
  assert.ok(scaledBox.maxX - scaledBox.minX > movedBox.maxX - movedBox.minX)
  assert.ok(scaledBox.maxY - scaledBox.minY > movedBox.maxY - movedBox.minY)
  await savedIdle()

  await key('z', { ctrlKey: true })
  await until('undo removes rotated image scale', async () => {
    const box = await blueBox()
    return Math.abs((box.maxX - box.minX) - (movedBox.maxX - movedBox.minX)) <= 2
  })
  await key('z', { ctrlKey: true })
  await until('undo removes rotated image move', async () => {
    const box = await blueBox()
    return Math.abs(box.minX - rotatedBox.minX) <= 1 && Math.abs(box.minY - rotatedBox.minY) <= 1
  })
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo restores rotated image move', async () => {
    const box = await blueBox()
    return Math.abs(box.minX - movedBox.minX) <= 1 && Math.abs(box.minY - movedBox.minY) <= 1
  })
  await key('y', { ctrlKey: true })
  await until('redo restores rotated image scale', async () => {
    const box = await blueBox()
    return Math.abs((box.maxX - box.minX) - (scaledBox.maxX - scaledBox.minX)) <= 2
  })
  await savedIdle()

  window.close()
  await until('rotated image window closed', () => window.isDestroyed())
  console.log('PASS rotated image moves, scales proportionally with its angle kept, and undoes/redoes')
}

async function verifyTextAndPixelRotation(manager, root, chooseFile) {
  const sourcePath = path.join(root, 'rotate-source.png')
  await fs.writeFile(sourcePath, layeredPng(180, 360, 0xffffffff, [
    { x: 40, y: 80, width: 60, height: 40, color: 0xffff0000 }
  ]))
  const libraryPath = path.join(root, 'plugins', 'fast-image', 'file', 'rotate-source.png')
  const window = await manager.startPlugin('fast-image')
  window.webContents.setBackgroundThrottling(false)
  await until('rotation window loaded', () => !window.webContents.isLoading())
  const evaluate = async source => {
    try {
      return await window.webContents.executeJavaScript(source, true)
    } catch (error) {
      throw new Error(`Renderer evaluation failed: ${source}`, { cause: error })
    }
  }
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const key = (key, options = {}) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const edit = steps => evaluate(editScript(steps))
  const pixelAt = (x, y) => evaluate(`(() => {
    const canvas = document.querySelector('.page canvas')
    return Array.from(canvas.getContext('2d').getImageData(${x}, ${y}, 1, 1).data)
  })()`)
  const selection = () => evaluate(selectionInfoScript())
  const textFrame = () => evaluate(`(() => {
    const frame = document.querySelector('.text-frame')
    if (!frame) return null
    const rotate = (frame.style.transform || '').match(/rotate\\(([-0-9.]+)deg\\)/)
    return {
      value: frame.querySelector('.text-box')?.value,
      rotation: rotate ? parseFloat(rotate[1]) : 0
    }
  })()`)
  const savedIdle = () => until('rotation autosave idle', () => evaluate(
    `document.querySelector('#saveStatus').textContent === fastImageText('saved')`
  ))
  const isRed = pixel => pixel[0] > 180 && pixel[1] < 80 && pixel[2] < 80 && pixel[3] > 100
  const isWhite = pixel => pixel[0] > 240 && pixel[1] > 240 && pixel[2] > 240 && pixel[3] > 200

  chooseFile(sourcePath)
  await click('#openBtn')
  await until('rotation document rendered', () => evaluate(`document.querySelector('.page canvas')?.width > 1`))

  await click('[data-tool="text"]')
  await edit([['pointerdown', 20, 270], ['pointerup', 100, 320]])
  await until('text frame opened', () => evaluate(`!!document.querySelector('.text-box')`))
  await evaluate(`document.querySelector('.text-box').value = 'Rotated text'`)
  await evaluate(rotateTextHandleScript(45))
  await until('text frame follows rotation', async () => {
    const frame = await textFrame()
    return frame && Math.abs(frame.rotation - 45) < 0.5
  })
  await key('Enter', { ctrlKey: true })
  await until('rotated text committed', () => evaluate(`!document.querySelector('.text-frame')`))
  await savedIdle()

  await click('[data-tool="annotations"]')
  await edit([['pointerdown', 5, 245], ['pointermove', 60, 295], ['pointerup', 115, 345]])
  await until('rotated text selected', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.rotation - 45) < 0.5
  })
  await key('Enter')
  await until('selected rotated text opens for editing', async () => {
    const frame = await textFrame()
    return frame?.value === 'Rotated text' && Math.abs(frame.rotation - 45) < 0.5
  })
  await evaluate(`document.querySelector('.text-box').value = 'Rotated edited'`)
  await edit([['pointerdown', 160, 340], ['pointerup', 160, 340]])
  await until('clicking outside confirms text edit', () => evaluate(`!document.querySelector('.text-frame')`))
  await savedIdle()
  await edit([['pointerdown', 5, 245], ['pointermove', 60, 295], ['pointerup', 115, 345]])
  await until('updated rotated text selected', async () => !(await selection()).hidden)
  await key('Enter')
  await until('updated text keeps angle on re-edit', async () => {
    const frame = await textFrame()
    return frame?.value === 'Rotated edited' && Math.abs(frame.rotation - 45) < 0.5
  })
  await evaluate(`document.querySelector('.text-rotate').dispatchEvent(
    new MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 })
  )`)
  await until('text rotation handle double-click resets angle', async () => {
    const frame = await textFrame()
    return frame && Math.abs(frame.rotation) < 0.5
  })
  await key('Escape')
  await until('cancelled text edit closes frame', () => evaluate(`!document.querySelector('.text-frame')`))
  await key('Enter')
  await until('cancelled reset keeps original text angle', async () => {
    const frame = await textFrame()
    return frame?.value === 'Rotated edited' && Math.abs(frame.rotation - 45) < 0.5
  })
  await key('Escape')
  await key('Escape')
  await until('selection cleared before pixel rotation', async () => (await selection()).hidden)

  await click('[data-tool="pixels"]')
  await edit([['pointerdown', 40, 80], ['pointermove', 70, 100], ['pointerup', 100, 120]])
  await until('pixel selection ready for rotation', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.width - 60) < 1 && Math.abs(info.height - 40) < 1
  })
  assert.equal(isRed(await pixelAt(44, 100)), true)
  await evaluate(rotateSelectionHandleScript(90))
  await until('pixel selection rotated to axis-aligned bounds', async () => {
    const info = await selection()
    return !info.hidden && Math.abs(info.width - 40) < 0.6 && Math.abs(info.height - 60) < 0.6 &&
      Math.abs(info.rotation) < 0.5
  })
  assert.equal(isRed(await pixelAt(44, 100)), false)
  assert.equal(isRed(await pixelAt(70, 75)), true)
  assert.equal(isRed(await pixelAt(70, 100)), true)
  await savedIdle()
  const rotatedBitmap = nativeImage.createFromBuffer(await fs.readFile(libraryPath)).toBitmap()
  const bitmapPixel = (x, y) => [...rotatedBitmap.subarray((y * 180 + x) * 4, (y * 180 + x) * 4 + 4)]
  assert.equal(bitmapPixel(44, 100)[3], 0)
  assert.deepEqual(bitmapPixel(70, 75), [0, 0, 255, 255])
  await key('z', { ctrlKey: true })
  await until('undo restores pre-rotation pixels', async () =>
    isRed(await pixelAt(44, 100)) && isWhite(await pixelAt(70, 75)))
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo repeats pixel rotation', async () =>
    !isRed(await pixelAt(44, 100)) && isRed(await pixelAt(70, 75)))
  window.close()
  await until('rotation window closed', () => window.isDestroyed())
  console.log('PASS rotated text box keeps angle on edit, click-outside confirm, pixel rotation bounds, and undo/redo')
}

async function verifyPdfDualVersion(manager, root, chooseFile) {
  const sourcePdf = path.join(root, 'dual.pdf')
  const fixture = await PDFDocument.create()
  const font = await fixture.embedFont(StandardFonts.Helvetica)
  for (const [index, text, url] of [
    [0, 'Layer page', 'https://example.com/one'],
    [1, 'Untouched page', 'https://example.com/two']
  ]) {
    const page = fixture.addPage([180, 200])
    page.drawText(text, { x: 16, y: 160, font, size: 12 })
    page.node.addAnnot(fixture.context.register(fixture.context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: [12, 152, 140, 176], Border: [0, 0, 0],
      A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) }
    })))
    void index
  }
  await fs.writeFile(sourcePdf, await fixture.save())
  const libraryDir = path.join(root, 'plugins', 'fast-image', 'file')
  const libraryPdf = path.join(libraryDir, 'dual.pdf')
  const renamedPdf = path.join(libraryDir, 'dual-renamed.pdf')
  const copySource = path.join(root, 'dual-copy.pdf')
  const copyLibrary = path.join(libraryDir, 'dual-copy.pdf')
  let window
  const evaluate = async source => {
    try {
      return await window.webContents.executeJavaScript(source, true)
    } catch (error) {
      throw new Error(`Renderer evaluation failed: ${source}`, { cause: error })
    }
  }
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const key = (key, options = {}) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', ${
    JSON.stringify({ key, ...options, bubbles: true, cancelable: true })
  }))`)
  const edit = (steps, page = 0) => evaluate(editScript(steps, page))
  const pixelAt = (x, y, page = 0) => evaluate(`(() => {
    const canvas = document.querySelector('.page[data-page="${page}"] canvas')
    return Array.from(canvas.getContext('2d').getImageData(${x}, ${y}, 1, 1).data)
  })()`)
  const selectSwatch = color => evaluate(`(() => {
    const button = [...document.querySelectorAll('.swatch')]
      .find(item => item.style.getPropertyValue('--swatch') === ${JSON.stringify(color)})
    if (!button) return false
    button.click()
    return true
  })()`)
  const savedIdle = () => until('dual-version autosave idle', () => evaluate(
    `document.querySelector('#saveStatus').textContent === fastImageText('saved')`
  ))
  const isRed = pixel => pixel[0] > 180 && pixel[1] < 80 && pixel[2] < 80 && pixel[3] > 100
  const waitPages = () => until('dual-version pages rendered', () => evaluate(`(() => {
    const canvases = [...document.querySelectorAll('.page canvas')]
    return canvases.length === 2 && canvases.every(canvas => canvas.width > 1)
  })()`))
  const inspectPdf = filePath => evaluate(`(async () => {
    const paths = (await window.hundun.fastImage.pdfAssets()).data
    const engine = await import(paths.engine)
    const data = new Uint8Array(require('node:fs').readFileSync(${JSON.stringify(filePath)}))
    const loading = engine.getDocument({ data })
    try {
      const pdf = await loading.promise
      const results = []
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index)
        results.push({
          text: (await page.getTextContent()).items.map(item => item.str).join(''),
          urls: (await page.getAnnotations()).map(item => item.url)
        })
      }
      return results
    } finally {
      await loading.destroy()
    }
  })()`)
  const start = async () => {
    window = await manager.startPlugin('fast-image')
    window.webContents.setBackgroundThrottling(false)
    await until('dual-version window loaded', () => !window.webContents.isLoading())
  }
  const openCard = async name => {
    await click(`.file-card[data-file-name="${name}"]`)
    await waitPages()
  }
  const back = async () => {
    await click('#backBtn')
    await until('dual-version back to home', () => evaluate(`!document.getElementById('home').hidden`))
  }

  await start()
  chooseFile(sourcePdf)
  await click('#openBtn')
  await waitPages()
  await click('[data-tool="pen"]')
  assert.equal(await selectSwatch('#ff0000'), true)
  await edit([['pointerdown', 20, 40], ['pointermove', 80, 40], ['pointerup', 140, 40]], 0)
  await until('red annotation on first PDF page', async () => isRed(await pixelAt(80, 40, 0)))
  await savedIdle()
  const visibleBytes = await fs.readFile(libraryPdf)
  const marker = visibleBytes.toString('latin1').match(/\/FastImageWorkspace\s*\(([0-9a-fA-F-]{36})\)/)
  assert.ok(marker)
  const modified = await inspectPdf(libraryPdf)
  assert.equal(modified[0].text, '')
  assert.deepEqual(modified[0].urls, [])
  assert.equal(modified[1].text, 'Untouched page')
  assert.deepEqual(modified[1].urls, ['https://example.com/two'])
  window.close()
  await until('dual-version window closed', () => window.isDestroyed())

  await start()
  await openCard('dual.pdf')
  await until('reopened PDF restores layered annotation', async () => isRed(await pixelAt(80, 40, 0)))
  await key('z', { ctrlKey: true })
  await until('undo removes layered annotation after reopen', async () => !isRed(await pixelAt(80, 40, 0)))
  await savedIdle()
  const reverted = await inspectPdf(libraryPdf)
  assert.equal(reverted[0].text, 'Layer page')
  assert.deepEqual(reverted[0].urls, ['https://example.com/one'])
  assert.equal(reverted[1].text, 'Untouched page')
  assert.deepEqual(reverted[1].urls, ['https://example.com/two'])
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('redo restores layered annotation after reopen', async () => isRed(await pixelAt(80, 40, 0)))
  await savedIdle()
  await back()

  const rename = await evaluate(`window.hundun.fastImage.rename('dual.pdf', 'dual-renamed.pdf')`)
  assert.equal(rename.ok, true)
  await click('#refreshBtn')
  await until('renamed PDF card appears', () => evaluate(
    `!!document.querySelector('.file-card[data-file-name="dual-renamed.pdf"]')`
  ))
  const editRoot = path.join(root, 'plugins', 'fast-image', 'edits')
  const folders = await fs.readdir(editRoot, { withFileTypes: true })
  let workspaceState = null
  for (const folder of folders) {
    if (!folder.isDirectory()) continue
    const state = JSON.parse(await fs.readFile(path.join(editRoot, folder.name, 'state.json'), 'utf8'))
    if (state.workspaceId === marker[1].toLowerCase()) workspaceState = state
  }
  assert.ok(workspaceState)
  assert.equal(workspaceState.path, 'file/dual-renamed.pdf')
  await openCard('dual-renamed.pdf')
  await until('renamed PDF reconnects layered workspace', async () => isRed(await pixelAt(80, 40, 0)))
  await key('z', { ctrlKey: true })
  await until('renamed PDF undo removes annotation', async () => !isRed(await pixelAt(80, 40, 0)))
  await savedIdle()
  const renamedInspect = await inspectPdf(renamedPdf)
  assert.equal(renamedInspect[0].text, 'Layer page')
  assert.equal(renamedInspect[1].text, 'Untouched page')
  await key('z', { ctrlKey: true, shiftKey: true })
  await until('renamed PDF redo restores annotation', async () => isRed(await pixelAt(80, 40, 0)))
  await savedIdle()
  await back()

  const renamedBytes = await fs.readFile(renamedPdf)
  assert.ok(/\/FastImageWorkspace\s*\([0-9a-fA-F-]{36}\)/.test(renamedBytes.toString('latin1')))
  await fs.writeFile(copySource, renamedBytes)
  chooseFile(copySource)
  await click('#openBtn')
  await waitPages()
  const copied = await inspectPdf(copyLibrary)
  assert.equal(copied[0].text, '')
  assert.equal(copied[1].text, 'Untouched page')
  assert.deepEqual(copied[1].urls, ['https://example.com/two'])
  assert.equal(isRed(await pixelAt(80, 40, 0)), true)
  await key('z', { ctrlKey: true })
  await delay(300)
  assert.equal(isRed(await pixelAt(80, 40, 0)), true)
  await back()
  await openCard('dual-renamed.pdf')
  assert.equal(isRed(await pixelAt(80, 40, 0)), true)
  await key('z', { ctrlKey: true })
  await until('original workspace remains bound after copy', async () => !isRed(await pixelAt(80, 40, 0)))
  window.close()
  await until('dual-version final window closed', () => window.isDestroyed())
  console.log('PASS PDF hidden/visible dual versions, workspace marker, rename reconnect, and copy isolation')
}

async function verifyScannedPdf(manager, libraryDir) {
  const filename = 'scanned-shared-image.pdf'
  const pdf = await PDFDocument.create()
  const image = await pdf.embedJpg(nativeImage.createFromBuffer(png(0xffff0000)).toJPEG(90))
  for (let index = 0; index < 4; index++) {
    const page = pdf.addPage([180, 500])
    page.drawImage(image, { x: 0, y: 0, width: 180, height: 500 })
  }
  await fs.writeFile(path.join(libraryDir, filename), await pdf.save())
  const win = await manager.startPlugin('fast-image')
  win.webContents.setBackgroundThrottling(false)
  const evaluate = code => win.webContents.executeJavaScript(code)
  const selector = `[data-file-name="${filename}"]`
  await until('scanned PDF is listed', () => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`))
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  for (const index of [0, 3, 1]) {
    const page = `.page[data-page="${index}"]`
    await until(`scanned page ${index} exists`, () => evaluate(`!!document.querySelector(${JSON.stringify(page)})`))
    await evaluate(`document.querySelector(${JSON.stringify(page)}).scrollIntoView({ block: 'center' })`)
    await until(`scanned page ${index} contains its image`, () => evaluate(`(() => {
      const canvas = document.querySelector(${JSON.stringify(`${page} canvas`)})
      if (canvas.width <= 1) return false
      const pixel = canvas.getContext('2d').getImageData(40, 40, 1, 1).data
      return pixel[0] > 230 && pixel[1] < 20 && pixel[2] < 20
    })()`))
  }
  win.close()
  await until('scanned PDF window closed', () => win.isDestroyed())
  await fs.unlink(path.join(libraryDir, filename))
  console.log('PASS shared JPEGs render on multiple pages of a scanned PDF')
}

async function verifySyncPreparation(manager, libraryDir, image) {
  const filename = 'sync-prepare.png'
  const file = path.join(libraryDir, filename)
  await fs.writeFile(file, image)
  const window = await manager.startPlugin('fast-image')
  window.webContents.setBackgroundThrottling(false)
  const evaluate = code => window.webContents.executeJavaScript(code, true)
  const selector = JSON.stringify(`[data-file-name="${filename}"]`)
  await until('sync fixture is listed', () => evaluate(`!!document.querySelector(${selector})`))
  await evaluate(`document.querySelector(${selector}).click()`)
  await until('sync fixture is open', () => evaluate('document.querySelector(".page canvas")?.width > 1'))
  assert.deepEqual(manager.getEditingPlugins(), ['fast-image'])
  await evaluate(editScript([['pointerdown', 30, 30], ['pointermove', 80, 80], ['pointerup', 80, 80]]))
  manager.syncInProgress = true
  try {
    assert.deepEqual(await manager.preparePluginsForSync(), { ok: true, prepared: ['fast-image'] })
    assert.ok(await evaluate('document.querySelector("#editor").hidden'))
    assert.notDeepEqual(await fs.readFile(file), image)
    assert.equal(await evaluate('window.hundun.host.setEditing(true)'), false)
  } finally {
    manager.syncInProgress = false
  }
  assert.equal(await evaluate('window.hundun.host.setEditing(true)'), true)
  await evaluate(`(() => { require('electron').ipcRenderer.removeAllListeners('plugin:sync-prepare') })()`)
  const timedOut = await manager.preparePluginsForSync(1000)
  assert.equal(timedOut.ok, false)
  assert.equal(timedOut.code, 'PLUGIN_BUSY')
  assert.deepEqual(manager.getEditingPlugins(), ['fast-image'])
  window.close()
  await until('sync fixture window closes', () => window.isDestroyed())
  await fs.unlink(file)
  console.log('PASS sync preparation saves and closes the editor, rejects reopening during sync, and blocks on timeout')
}

async function verifySaveFailureExit(manager, libraryDir, image) {
  const filename = 'save-failure.png'
  const file = path.join(libraryDir, filename)
  await fs.writeFile(file, image)
  const source = await fs.realpath(file)
  const selector = JSON.stringify(`[data-file-name="${filename}"]`)
  const ready = 'document.querySelector(".page canvas")?.width > 1'
  const confirmOpen = 'document.querySelector("#confirmDialog").open'
  const window = await manager.startPlugin('fast-image')
  window.webContents.setBackgroundThrottling(false)
  const evaluate = code => window.webContents.executeJavaScript(code, true)
  await until('save failure fixture is listed', () => evaluate(`!!document.querySelector(${selector})`))
  await evaluate(`document.querySelector(${selector}).click()`)
  await until('save failure fixture is open', () => evaluate(ready))

  const rename = fs.rename
  let recoveryBlocked = true
  fs.rename = async (temporary, target) => {
    if (target === source) throw Object.assign(new Error('File in use'), { code: 'EBUSY' })
    if (recoveryBlocked && path.basename(target) === 'state.json') {
      throw Object.assign(new Error('Disk full'), { code: 'ENOSPC' })
    }
    return rename(temporary, target)
  }
  try {
    await evaluate(editScript([['pointerdown', 30, 30], ['pointermove', 80, 80], ['pointerup', 80, 80]]))
    await evaluate('document.querySelector("#backBtn").click()')
    await until('recovery write failure reported', () => evaluate(
      'document.querySelector("#saveStatus").textContent === fastImageText("recoveryWriteFailed")'
    ))
    assert.equal(await evaluate(confirmOpen), false)
    assert.equal(await evaluate('document.querySelector("#editor").hidden'), false)

    recoveryBlocked = false
    const syncResult = await manager.preparePluginsForSync()
    assert.equal(syncResult.ok, false)
    assert.equal(await evaluate(confirmOpen), false)
    assert.equal(await evaluate('document.querySelector("#editor").hidden'), false)

    await evaluate('document.querySelector("#backBtn").click()')
    await until('recovery exit dialog opens', () => evaluate(confirmOpen))
    assert.match(await evaluate('document.querySelector("#confirmMessage").textContent'), /EBUSY/)
    await evaluate(`new Promise(resolve => {
      document.querySelector("#confirmDialog").addEventListener("close", () => resolve(true), { once: true })
      document.querySelector("#confirmCancel").click()
    })`)
    assert.equal(await evaluate('document.querySelector("#editor").hidden'), false)
    assert.deepEqual(await fs.readFile(file), image)

    window.close()
    await until('native close offers recovery exit', () => evaluate(confirmOpen))
    await evaluate('document.querySelector("#confirmOk").click()')
    await until('window closes with recovery', () => window.isDestroyed())
    assert.deepEqual(await fs.readFile(file), image)
  } finally {
    fs.rename = rename
  }
  const log = await fs.readFile(path.join(app.getPath('userData'), 'logs', 'diagnostics.jsonl'), 'utf8')
  const entries = log.trim().split('\n').map(line => JSON.parse(line))
  assert.ok(entries.some(entry => entry.component === 'fast-image' && entry.event === 'stage' && entry.code === 'ENOSPC'))
  assert.ok(entries.some(entry => entry.component === 'fast-image' && entry.event === 'replace-original' && entry.code === 'EBUSY'))
  assert.ok(!log.includes(filename))

  const reopened = await manager.startPlugin('fast-image')
  const evaluateReopened = code => reopened.webContents.executeJavaScript(code, true)
  await until('recovery fixture is listed again', () => evaluateReopened(`!!document.querySelector(${selector})`))
  await evaluateReopened(`document.querySelector(${selector}).click()`)
  await until('recovered edits are written to the original', async () => !(await fs.readFile(file)).equals(image))
  reopened.close()
  await until('recovered fixture closes', () => reopened.isDestroyed())
  await fs.unlink(file)
  console.log('PASS save failure keeps unstaged edits open, offers recovery after staging, and restores edits on reopen')
}

app.on('window-all-closed', () => {})

let scratch
let manager

async function finish(exitCode) {
  try {
    for (const window of BrowserWindow.getAllWindows()) window.destroy()
    manager?.database.flush()
    if (scratch) await fs.rm(scratch, { recursive: true, force: true, maxRetries: 3 })
  } catch (error) {
    console.error('FastImage test cleanup failed:', error)
    exitCode = 1
  }
  app.exit(exitCode)
}

fs.mkdtemp(path.join(os.tmpdir(), 'fast-image-test-')).then(async root => {
  scratch = root
  app.setPath('userData', root)
  await app.whenReady()
  registerSoundSettingsIPC()
  const image = png(0xffffffff)
  const files = {
    image: path.join(root, '原图.png'), jpeg: path.join(root, '照片.jpg'), pdf: path.join(root, '原文件.pdf')
  }
  await verifyRecovery(root, image)
  await verifyTransientRenameRetry(root)
  await verifySaveTransaction(root)
  await fs.writeFile(files.image, image)
  await fs.writeFile(files.jpeg, nativeImage.createFromBuffer(png(0xffffffff, 720)).toJPEG(95))
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const firstPage = pdf.addPage([180, 380])
  firstPage.drawText('Original PDF page', { x: 20, y: 280, font, size: 12 })
  firstPage.node.addAnnot(pdf.context.register(pdf.context.obj({
    Type: 'Annot', Subtype: 'Link', Rect: [20, 280, 120, 292], Border: [0, 0, 0],
    A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.com/') }
  })))
  const secondPage = pdf.addPage([160, 310])
  secondPage.setCropBox(5, 5, 150, 300)
  secondPage.setRotation(degrees(90))
  secondPage.drawText('Second PDF page', { x: 25, y: 200, font, size: 12 })
  await fs.writeFile(files.pdf, await pdf.save())

  const host = new BrowserWindow({ show: false, width: 800, height: 540 })
  await host.loadURL('data:text/html,HundunDesktop')
  manager = new PluginManager(host)
  const libraryDir = path.join(root, 'plugins', 'fast-image', 'file')
  const openFolderCalls = []
  const testApp = { isPackaged: false, getAppPath: () => path.resolve(__dirname, '..'), getPath: () => root }
  let picked
  registerFastImageIPC({
    app: testApp,
    ipcMain, BrowserWindow,
    shell: { openPath: async folder => { openFolderCalls.push(folder); return '' } },
    getPluginId: contents => manager._getWindowPluginId(contents),
    dialog: {
      showOpenDialog: async () => ({
        canceled: !picked,
        filePaths: picked ? (Array.isArray(picked) ? picked : [picked]) : []
      })
    }
  })
  registerImportIPC({
    app: testApp,
    ipcMain,
    getPluginId: contents => manager._getWindowPluginId(contents)
  })
  await verifyBookmarks(manager, libraryDir)
  const window = await manager.startPlugin('fast-image')
  assert.ok(window)
  window.webContents.setBackgroundThrottling(false)
  await until('FastImage entry loaded', () => !window.webContents.isLoading())
  await verifyEditor(window, file => { picked = file }, files, libraryDir, openFolderCalls)
  const libraryPdf = path.join(libraryDir, path.basename(files.pdf))
  const pdfBeforeClose = await fs.readFile(libraryPdf)
  window.close()
  await until('native close completes after save', () => window.isDestroyed())
  assert.notDeepEqual(await fs.readFile(libraryPdf), pdfBeforeClose)
  console.log('PASS native window close commits and saves the active text box')
  await verifySaveFailureExit(manager, libraryDir, image)
  await verifySyncPreparation(manager, libraryDir, image)
  await verifyScannedPdf(manager, libraryDir)
  picked = path.join(root, 'crash.png')
  const crashImage = png(0xff000000)
  await fs.writeFile(picked, crashImage)
  await verifyRendererCrash(manager, root, picked, crashImage, file => { picked = file })
  await verifyToolPreferences(manager, root)
  await verifyHomeOperations(manager, root)
  await verifyLongFileList(manager, root)
  await verifyPdfRasterCache(manager)
  await verifyDrawersAndPageEditing(manager, root, file => { picked = file })
  await verifyCrossPageEditing(manager, root, file => { picked = file })
  await verifyImageLayersAndRotation(manager, root, file => { picked = file })
  await verifyRotatedImageMoveAndScale(manager, root, file => { picked = file })
  await verifyTextAndPixelRotation(manager, root, file => { picked = file })
  await verifyPdfDualVersion(manager, root, file => { picked = file })
  await verifyThemeAndTransition(manager)
}).then(() => finish(0), error => {
  console.error(error)
  return finish(1)
})
