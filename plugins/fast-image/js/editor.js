(() => {
  const model = window.FastImageModel
  const text = window.fastImageText
  const tools = ['pen', 'highlighter', 'text', 'annotations', 'pixels', 'pageLength']
  const defaultWidths = { pen: 3, highlighter: 14 }
  const widthRange = { min: 1, max: 40 }
  const preferencesKey = 'editorSettings'
  const preferencesVersion = 2
  const legacyPaletteKey = 'palette'
  const regions = ['image', 'tools', 'thickness', 'palette', 'bookmarks']
  const paletteSize = 16
  const rotationSnap = 15
  const colorValues = {
    white: '#ffffff', black: '#000000', red: '#ff0000', blue: '#0000ff',
    green: '#008000', yellow: '#fff8e8', ink: '#0a0a0a',
    fluorescentYellow: '#ffff00', fluorescentBlue: '#00bfff'
  }
  const legacyColorNames = ['white', 'black', 'red', 'blue', 'green', 'yellow', 'ink']
  const paletteNames = {
    pen: ['red', 'blue', 'green', 'black', 'white', 'yellow', 'ink'],
    highlighter: ['fluorescentYellow', 'fluorescentBlue'],
    text: ['black', 'red', 'blue', 'white', 'green', 'yellow', 'ink'],
    annotations: legacyColorNames,
    pixels: legacyColorNames,
    pageLength: legacyColorNames
  }
  const directions = {
    w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0],
    arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0]
  }

  function makePalette(names) {
    return Array.from({ length: paletteSize }, (_, index) => colorValues[names[index]] ?? null)
  }

  function actionPages(action) {
    const pages = []
    for (const key of ['page', 'toPage', 'fromPage']) {
      if (Number.isInteger(action[key])) pages.push(action[key])
    }
    return [...new Set(pages)]
  }

  const legacyPalette = makePalette(legacyColorNames)

  function parsePalette(saved) {
    if (!Array.isArray(saved) || saved.length !== paletteSize) return null
    return saved.map(color => typeof color === 'string' ? model.parseColor(color) : null)
  }

  function normalizeAngle(degrees) {
    let value = (Number(degrees) || 0) % 360
    if (value > 180) value -= 360
    if (value <= -180) value += 360
    return value
  }

  function isImagePath(value) {
    return /\.(png|jpe?g|webp|gif|bmp)$/i.test(String(value || ''))
  }

  function uriPath(value) {
    const target = String(value || '').trim()
    if (!target || target.startsWith('#')) return null
    if (target.startsWith('file://')) {
      try { return require('node:url').fileURLToPath(target) } catch (_) { return null }
    }
    return target.startsWith('/') || /^[A-Za-z]:[\\/]/.test(target) ? target : null
  }

  function dataUrlBytes(value) {
    const match = String(value || '').match(/^data:image\/[^;]+;base64,(.+)$/i)
    if (!match) return null
    try {
      const binary = atob(match[1].replace(/\s/g, ''))
      return Uint8Array.from(binary, character => character.charCodeAt(0))
    } catch (_) {
      return null
    }
  }

  function migratePalette(tool, saved, selected) {
    const defaults = makePalette(paletteNames[tool])
    const palette = saved.map((color, index) => color === legacyPalette[index] ? defaults[index] : color)
    const selectedColor = saved[selected]
    if (selected === 0 || !selectedColor || selectedColor !== legacyPalette[selected] || selectedColor === palette[selected]) {
      return { palette, color: selected }
    }

    const matchingSlot = palette.indexOf(selectedColor)
    if (matchingSlot !== -1) return { palette, color: matchingSlot }
    const emptySlot = palette.indexOf(null)
    const color = emptySlot === -1 ? selected : emptySlot
    palette[color] = selectedColor
    return { palette, color }
  }

  class FastImageEditor {
    constructor({ call, report, back, askConfirm }) {
      this.call = call
      this.report = report
      this.back = back
      this.askConfirm = askConfirm
      this.viewport = document.getElementById('viewport')
      this.holder = document.getElementById('pages')
      this.toolRegion = document.getElementById('tools')
      this.toolDrawer = document.getElementById('toolDrawer')
      this.toolsToggle = document.getElementById('toolsToggle')
      this.thicknessRegion = document.getElementById('thicknessRegion')
      this.paletteRegion = document.getElementById('paletteRegion')
      this.paletteElement = document.getElementById('palette')
      this.paletteToggle = document.getElementById('paletteToggle')
      this.thicknessControl = document.getElementById('thicknessControl')
      this.thicknessSlider = document.getElementById('thicknessSlider')
      this.thicknessValue = document.getElementById('thicknessValue')
      this.heightControl = document.getElementById('heightControl')
      this.heightSlider = document.getElementById('heightSlider')
      this.heightValue = document.getElementById('heightValue')
      this.colorDialog = document.getElementById('colorDialog')
      this.colorInput = document.getElementById('colorInput')
      this.saveStatus = document.getElementById('saveStatus')
      this.hint = document.getElementById('editorHint')
      this.toolStates = Object.fromEntries(tools.map(tool => [tool, {
        palette: makePalette(paletteNames[tool]),
        color: 0,
        width: defaultWidths[tool] ?? 0
      }]))
      this.tool = 0
      this.toolOrder = tools.slice()
      this.selection = null
      this.textBox = null
      this.slots = []
      this.paintFrame = null
      this.paintQueue = new Set()
      this.region = 'image'
      this.selectionElement = document.createElement('div')
      this.selectionElement.className = 'selection'
      this.selectionElement.hidden = true
      this.selectionHandles = ['nw', 'ne', 'sw', 'se'].map(corner => {
        const handle = document.createElement('button')
        handle.className = 'selection-handle'
        handle.type = 'button'
        handle.tabIndex = -1
        handle.dataset.corner = corner
        handle.title = text('scaleSelection')
        handle.setAttribute('aria-label', handle.title)
        handle.addEventListener('pointerdown', event => this.startScale(event, corner))
        handle.addEventListener('pointermove', event => {
          if (['scale-annotations', 'scale-pixels'].includes(this.gesture?.kind)) {
            this.pointerMove(event, this.gesture.page)
          }
        })
        handle.addEventListener('pointerup', event => {
          if (['scale-annotations', 'scale-pixels'].includes(this.gesture?.kind)) {
            this.pointerUp(event, this.gesture.page)
          }
        })
        handle.addEventListener('pointercancel', () => this.cancelGesture())
        this.selectionElement.appendChild(handle)
        return handle
      })
      this.rotationHandle = document.createElement('button')
      this.rotationHandle.className = 'selection-rotate'
      this.rotationHandle.type = 'button'
      this.rotationHandle.tabIndex = -1
      this.rotationHandle.title = text('rotateSelection')
      this.rotationHandle.setAttribute('aria-label', this.rotationHandle.title)
      this.rotationHandle.addEventListener('pointerdown', event => this.startRotate(event))
      this.rotationHandle.addEventListener('pointermove', event => {
        if (['rotate-annotations', 'rotate-pixels'].includes(this.gesture?.kind)) {
          this.pointerMove(event, this.gesture.page)
        }
      })
      this.rotationHandle.addEventListener('pointerup', event => {
        if (['rotate-annotations', 'rotate-pixels'].includes(this.gesture?.kind)) {
          this.pointerUp(event, this.gesture.page)
        }
      })
      this.rotationHandle.addEventListener('pointercancel', () => this.cancelGesture())
      this.rotationHandle.addEventListener('dblclick', event => {
        event.preventDefault()
        event.stopPropagation()
        this.resetSelectionRotation()
      })
      this.selectionElement.appendChild(this.rotationHandle)
      this.insertingImages = false
      this.bookmarks = new window.FastImageBookmarks(this)
      this.buildControls()
      const layoutObserver = new ResizeObserver(() => {
        this.updateDrawers()
        this.bookmarks.layout()
      })
      layoutObserver.observe(this.toolRegion)
      layoutObserver.observe(this.paletteRegion)
      layoutObserver.observe(this.viewport)
    }

    get currentState() {
      return this.toolStates[this.textBox ? 'text' : tools[this.tool]]
    }

    get palette() {
      return this.currentState.palette
    }

    get color() {
      return this.currentState.color
    }

    set color(index) {
      this.currentState.color = index
    }

    get width() {
      return this.currentState.width
    }

    buildControls() {
      this.toolButtons = tools.map((tool, index) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'tool'
        button.title = text(tool)
        button.setAttribute('aria-label', button.title)
        button.style.setProperty('--tool-icon', `url("assets/${tool}.png")`)
        button.dataset.tool = tool
        button.addEventListener('click', () => {
          this.setFocus('tools')
          this.chooseTool(index)
        })
        this.toolDrawer.appendChild(button)
        return button
      })
      this.swatches = this.palette.map((_color, index) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'swatch'
        button.addEventListener('mousedown', event => event.preventDefault())
        button.addEventListener('focus', () => this.setFocus('palette', false))
        button.addEventListener('click', () => {
          this.chooseColor(index)
          if (this.textBox) this.setPaletteExpanded(true)
          else this.setFocus('palette')
        })
        button.addEventListener('dblclick', () => this.showColorDialog())
        this.paletteElement.appendChild(button)
        return button
      })
      this.layoutTools()
      this.toolsToggle.addEventListener('mousedown', event => event.preventDefault())
      this.toolsToggle.addEventListener('click', () => this.toggleDrawer('tools'))
      this.paletteToggle.addEventListener('mousedown', event => event.preventDefault())
      this.paletteToggle.addEventListener('click', () => this.toggleDrawer('palette'))
      this.thicknessSlider.addEventListener('input', () => this.setWidth(this.thicknessSlider.value))
      this.thicknessSlider.addEventListener('focus', () => this.setFocus('thickness', false))
      this.thicknessSlider.addEventListener('blur', () => {
        setTimeout(() => { if (this.document) this.updateHint() }, 0)
      })
      this.heightSlider.addEventListener('input', () => this.setHeight(Number(this.heightSlider.value)))
      this.heightSlider.addEventListener('focus', () => this.setFocus('thickness', false))
      this.heightSlider.addEventListener('change', () => this.flushHeight())
      this.viewport.addEventListener('focus', () => this.setFocus('image', false))
      this.viewport.addEventListener('scroll', () => this.trackFocusPage(), { passive: true })
      this.toolRegion.addEventListener('focusin', event => {
        if (event.target !== this.toolsToggle) this.setFocus('tools', false)
      })
      this.paletteRegion.addEventListener('focusin', event => {
        if (event.target !== this.paletteToggle) this.setFocus('palette', false)
      })
      document.getElementById('cancelColor').addEventListener('click', () => this.colorDialog.close())
      this.colorDialog.addEventListener('close', () => {
        if (this.textBox) this.textBox.input.focus({ preventScroll: true })
        else if (this.document) this.setFocus('palette')
      })
      document.getElementById('colorForm').addEventListener('submit', event => {
        event.preventDefault()
        const color = model.parseColor(this.colorInput.value)
        if (!color) {
          document.getElementById('colorError').textContent = text('colorError')
          this.colorInput.setAttribute('aria-invalid', 'true')
          return
        }
        this.palette[this.color] = color
        this.updateTextColor()
        this.updateSwatches()
        this.savePreferences()
        this.colorDialog.close()
      })
      document.getElementById('saveBtn').addEventListener('click', () => this.saveManually())
      document.getElementById('backBtn').addEventListener('click', () => this.back())
      document.addEventListener('pointerdown', event => {
        if (!this.textBox || this.textBox.frame.contains(event.target) ||
          this.paletteRegion.contains(event.target) || this.colorDialog.contains(event.target) ||
          event.target.closest('.page canvas')) return
        this.finishText(true)
      })
      document.addEventListener('keydown', event => this.keydown(event))
      document.addEventListener('wheel', event => this.wheel(event), { passive: false })
      document.addEventListener('paste', event => this.paste(event))
      document.addEventListener('dragenter', event => this.dragOver(event), true)
      document.addEventListener('dragover', event => this.dragOver(event), true)
      document.addEventListener('drop', event => this.drop(event), true)
      this.chooseTool(0)
    }

    toggleDrawer(region) {
      this.setFocus(this.region === region && !this.textBox ? 'image' : region)
      if (this.textBox && region === 'palette') {
        const expanded = this.paletteToggle.getAttribute('aria-expanded') === 'true'
        this.setPaletteExpanded(!expanded)
        this.textBox.input.focus({ preventScroll: true })
      }
    }

    normalizeWidth(tool, value) {
      const numeric = Number(value)
      const fallback = defaultWidths[tool] ?? widthRange.min
      if (!Number.isFinite(numeric)) return fallback
      return model.clamp(Math.round(numeric), widthRange.min, widthRange.max)
    }

    updateThicknessFill(width) {
      const ratio = (width - widthRange.min) / (widthRange.max - widthRange.min)
      this.thicknessSlider.style.setProperty('--fill', `${Math.round(model.clamp(ratio, 0, 1) * 100)}%`)
    }

    updateThickness() {
      const tool = tools[this.tool]
      const supported = Object.hasOwn(defaultWidths, tool)
      this.thicknessControl.hidden = !supported
      this.updateHeight()
      if (!supported) return
      const width = this.normalizeWidth(tool, this.currentState.width)
      this.currentState.width = width
      this.thicknessSlider.value = String(width)
      this.thicknessValue.textContent = `${width}px`
      this.thicknessSlider.setAttribute('aria-label', `${text('thickness')} ${width}px`)
      this.thicknessSlider.title = text('thickness')
      this.updateThicknessFill(width)
    }

    setWidth(value, { persist = true } = {}) {
      const tool = tools[this.tool]
      if (!Object.hasOwn(defaultWidths, tool)) return
      const width = this.normalizeWidth(tool, value)
      const changed = this.currentState.width !== width
      this.currentState.width = width
      this.thicknessSlider.value = String(width)
      this.thicknessValue.textContent = `${width}px`
      this.thicknessSlider.setAttribute('aria-label', `${text('thickness')} ${width}px`)
      this.updateThicknessFill(width)
      if (changed && persist) this.savePreferences()
    }

    preferences() {
      const toolSettings = {}
      for (const tool of tools) {
        const state = this.toolStates[tool]
        toolSettings[tool] = {
          palette: state.palette.slice(),
          color: state.color,
          ...(Object.hasOwn(defaultWidths, tool) ? { width: state.width } : {})
        }
      }
      return { version: preferencesVersion, tools: toolSettings, toolOrder: this.toolOrder.slice() }
    }

    savePreferences() {
      return window.hundun.storage.set(preferencesKey, this.preferences()).catch(error => {
        console.warn('[FastImage] failed to save preferences:', error)
        this.report(error, 'saveFailed')
      })
    }

    applyPreferences(stored, migrate) {
      if (!stored || typeof stored !== 'object' || !stored.tools || typeof stored.tools !== 'object') return false
      let applied = false
      if (Array.isArray(stored.toolOrder)) {
        const order = [...new Set(stored.toolOrder.filter(tool => tools.includes(tool)))]
        this.toolOrder = [...order, ...tools.filter(tool => !order.includes(tool))]
        this.layoutTools()
        applied = true
      }
      for (const tool of tools) {
        const source = stored.tools[tool]
        if (!source || typeof source !== 'object') continue
        const state = this.toolStates[tool]
        const palette = parsePalette(source.palette)
        const hasSelection = Number.isInteger(source.color)
        if (palette || hasSelection) {
          const color = hasSelection ? model.clamp(source.color, 0, paletteSize - 1) : state.color
          if (migrate) Object.assign(state, migratePalette(tool, palette ?? legacyPalette, color))
          else {
            state.color = color
            if (palette) state.palette = palette
          }
          applied = true
        }
        if (Object.hasOwn(defaultWidths, tool) && typeof source.width === 'number' && Number.isFinite(source.width)) {
          state.width = this.normalizeWidth(tool, source.width)
          applied = true
        }
      }
      if (!applied) return false
      this.updateSwatches()
      this.updateThickness()
      this.updateHint()
      return true
    }

    async loadPreferences() {
      let stored = null
      try {
        stored = await window.hundun.storage.get(preferencesKey)
      } catch (error) {
        console.warn('[FastImage] failed to load preferences:', error)
      }
      const migrate = (stored?.version ?? 1) < preferencesVersion
      if (this.applyPreferences(stored, migrate)) {
        if (migrate) await this.savePreferences()
        return
      }
      let legacy = null
      try {
        legacy = await window.hundun.storage.get(legacyPaletteKey)
      } catch (error) {
        console.warn('[FastImage] failed to load legacy palette:', error)
      }
      const palette = parsePalette(legacy)
      if (!palette?.some(Boolean)) return
      for (const tool of tools) {
        Object.assign(this.toolStates[tool], migratePalette(tool, palette, 0))
      }
      this.updateSwatches()
      await this.savePreferences()
    }

    updateSwatches() {
      const names = paletteNames[this.textBox ? 'text' : tools[this.tool]]
      const selected = this.textBox && this.palette[this.color] !== this.textBox.color
        ? this.palette.indexOf(this.textBox.color)
        : this.color
      for (const [index, button] of this.swatches.entries()) {
        const color = this.palette[index]
        const name = names.find(candidate => color === colorValues[candidate])
        const label = name ? text(name) : color || text('emptyColor')
        button.style.setProperty('--swatch', color || 'var(--well)')
        button.classList.toggle('empty', !color)
        button.textContent = color ? '' : '+'
        button.title = label
        button.setAttribute('aria-label', label)
        button.setAttribute('aria-pressed', index === selected)
      }
    }

    chooseColor(index) {
      const changed = this.color !== index
      this.color = index
      this.updateTextColor()
      this.updateSwatches()
      if (changed) this.savePreferences()
    }

    updateTextColor() {
      if (!this.textBox || !this.palette[this.color]) return
      this.textBox.color = this.palette[this.color]
      this.layoutText()
    }

    layoutTools() {
      for (const tool of this.toolOrder) this.toolDrawer.appendChild(this.toolButtons[tools.indexOf(tool)])
      this.toolDrawer.appendChild(this.bookmarks.addButton)
      this.updateDrawers()
    }

    drawerColumns(drawer) {
      return Math.max(1, getComputedStyle(drawer).gridTemplateColumns.split(' ').filter(track => parseFloat(track) > 0).length)
    }

    updateDrawers() {
      for (const [drawer, toggle] of [[this.toolDrawer, this.toolsToggle], [this.paletteElement, this.paletteToggle]]) {
        const width = toggle.parentElement.clientWidth
        if (!width) continue
        const items = [...drawer.children].filter(button => !button.hidden)
        const style = getComputedStyle(drawer)
        const cell = parseFloat(style.getPropertyValue('--drawer-cell-min'))
        const gap = parseFloat(style.columnGap)
        const insets = [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth]
          .reduce((sum, value) => sum + parseFloat(value), 0)
        const required = items.length * (cell + gap) - gap + insets
        toggle.hidden = required <= width
        const columns = this.drawerColumns(drawer)
        items.forEach((button, index) => button.classList.toggle('drawer-overflow', index >= columns))
      }
    }

    moveDrawerItem(dx, dy, reorder) {
      const isTool = this.region === 'tools'
      const items = isTool ? this.toolOrder : this.palette
      const bookmark = isTool && this.bookmarks.enabled && !reorder
      const current = bookmark && document.activeElement === this.bookmarks.addButton
        ? items.length : isTool ? items.indexOf(tools[this.tool]) : this.color
      const length = items.length + Number(bookmark)
      const columns = this.drawerColumns(isTool ? this.toolDrawer : this.paletteElement)
      const column = model.clamp(current % columns + dx, 0, columns - 1)
      const row = model.clamp(Math.floor(current / columns) + dy, 0, Math.ceil(length / columns) - 1)
      const next = row * columns + column
      if (next === current || next >= length) return
      if (bookmark && next === items.length) {
        this.bookmarks.addButton.focus({ preventScroll: true })
        return
      }
      if (reorder) {
        const selected = items[current]
        items[current] = items[next]
        items[next] = selected
        if (isTool) {
          this.layoutTools()
          this.setFocus('tools')
        } else {
          this.color = next
          this.updateSwatches()
        }
        this.savePreferences()
      } else if (isTool) {
        this.chooseTool(tools.indexOf(items[next]))
        if (document.activeElement === this.bookmarks.addButton) this.setFocus('tools')
      } else {
        this.chooseColor(next)
      }
    }

    chooseTool(index) {
      if (this.textBox) this.finishText(true)
      if (this.tool !== index) {
        this.clearSelection()
        this.cancelGesture()
      }
      this.tool = index
      this.toolButtons.forEach((button, offset) => button.setAttribute('aria-pressed', offset === index))
      this.updateSwatches()
      this.updateThickness()
      this.updateHint()
    }

    showColorDialog() {
      if (this.colorDialog.open) return
      this.colorInput.value = this.palette[this.color] || ''
      this.colorInput.removeAttribute('aria-invalid')
      document.getElementById('colorError').textContent = ''
      this.colorDialog.showModal()
      this.colorInput.select()
    }

    setFocus(region, focus = true) {
      if (this.textBox && region === 'palette') return
      if (region === 'image') this.finishHeight()
      this.region = region
      const elements = [this.viewport, this.toolRegion, this.thicknessRegion, this.paletteRegion, this.bookmarks.panel]
      elements.forEach((element, index) => element.classList.toggle('region-active', regions[index] === region))
      this.toolDrawer.classList.toggle('expanded', region === 'tools')
      this.toolsToggle.setAttribute('aria-expanded', region === 'tools')
      this.setPaletteExpanded(region === 'palette')
      this.bookmarks.setFocused(region === 'bookmarks')
      if (focus) {
        const target = region === 'thickness'
          ? this.heightControl.hidden ? this.thicknessSlider : this.heightSlider
          : elements[regions.indexOf(region)]
        if (region === 'bookmarks') this.bookmarks.focus()
        else if (target) target.focus({ preventScroll: true })
      }
      this.updateHint()
    }

    setPaletteExpanded(expanded) {
      this.paletteElement.classList.toggle('expanded', expanded)
      this.paletteToggle.setAttribute('aria-expanded', expanded)
    }

    cycleFocus(direction) {
      const available = regions.filter(region => {
        if (region === 'bookmarks') return this.bookmarks.enabled
        return region !== 'thickness' || !this.thicknessControl.hidden || !this.heightControl.hidden
      })
      const current = Math.max(0, available.indexOf(this.region))
      this.setFocus(available[(current + direction + available.length) % available.length])
    }

    updateHint() {
      let key = 'keys'
      if (this.textBox) key = 'textHint'
      else if (!this.heightControl.hidden && this.region === 'thickness') key = 'heightKeys'
      else if (!this.thicknessControl.hidden &&
        (this.region === 'thickness' || document.activeElement === this.thicknessSlider)) key = 'thicknessKeys'
      else if (this.region === 'palette') key = 'paletteKeys'
      else if (this.region === 'bookmarks') key = 'bookmarkKeys'
      else if (tools[this.tool] === 'pixels' && this.document?.file.format === 'pdf') key = 'pixelPdf'
      else if (this.region === 'tools') key = 'toolKeys'
      this.hint.textContent = text(key)
    }

    open(documentModel) {
      this.document = documentModel
      const file = documentModel.file
      this.history = file.history
      this.revision = file.revision
      this.savedRevision = file.savedRevision
      this.focusedPage = null
      this.heightSession = null
      this.staging = { revision: this.revision, promise: Promise.resolve(this.revision) }
      document.getElementById('documentName').textContent = file.name
      document.getElementById('documentName').title = file.path
      this.saveStatus.classList.remove('failed')
      this.saveStatus.removeAttribute('title')
      this.saveStatus.textContent = text(this.savedRevision ? 'saved' : 'ready')
      this.viewport.scrollTo(0, 0)
      if (this.paintFrame) {
        cancelAnimationFrame(this.paintFrame)
        this.paintFrame = null
      }
      this.paintQueue = new Set()
      this.holder.replaceChildren()
      this.slots = documentModel.pages.map((page, index) => this.createPage(page, index))
      this.bookmarks.open(file)
      this.updateDrawers()
      const widest = documentModel.pages.reduce((width, page) => Math.max(width, page.width), 1)
      this.fitScale = Math.min(1, Math.max(1, this.viewport.clientWidth - 26) / widest)
      this.scale = this.fitScale
      this.updatePageLayout()
      this.setFocus('image')
      this.observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const index = Number(entry.target.dataset.page)
          const slot = this.slots[index]
          if (!slot) continue
          slot.nearby = entry.isIntersecting
          if (slot.nearby) {
            if (!slot.model) this.refresh(index)
          } else {
            this.releasePage(index)
          }
        }
      }, { root: this.viewport, rootMargin: '220px' })
      for (const slot of this.slots) this.observer.observe(slot.element)
      if (this.revision > this.savedRevision) {
        this.report(null, 'recovered')
        this.scheduleSave()
      }
    }

    createPage(page, index) {
      const element = document.createElement('div')
      element.className = 'page'
      element.dataset.page = index
      const surface = document.createElement('canvas')
      surface.width = 1
      surface.height = 1
      surface.setAttribute('aria-label', `${text('image')} ${index + 1}`)
      element.appendChild(surface)
      this.holder.appendChild(element)
      surface.addEventListener('pointerdown', event => this.pointerDown(event, index))
      surface.addEventListener('pointermove', event => this.pointerMove(event, index))
      surface.addEventListener('pointerup', event => this.pointerUp(event, index))
      surface.addEventListener('pointercancel', () => this.cancelGesture())
      surface.addEventListener('dblclick', event => {
        const slot = this.slots[index]
        if (tools[this.tool] !== 'annotations') return
        const point = this.point(event, slot)
        if (this.selection?.page === index && model.selectionContains(this.selection, point) &&
          this.editSelectedText()) return
        const annotation = this.textAtPoint(slot, point)
        if (!annotation) return
        this.selection = {
          page: index, rect: { ...annotation.bounds }, ids: [annotation.id],
          rotation: annotation.rotation || 0
        }
        this.showSelection()
        this.editSelectedText()
      })
      return { element, surface, original: page, page: { ...page }, ticket: 0, nearby: false, model: null }
    }

    updatePageLayout() {
      const layout = model.pageLayout(this.document.pages, this.history)
      this.widestVisiblePage = 0
      for (const [index, slot] of this.slots.entries()) {
        const page = layout[index]
        slot.page.height = page.height
        slot.element.hidden = page.deleted
        if (!page.deleted) this.widestVisiblePage = Math.max(this.widestVisiblePage, slot.page.width)
      }
      if (this.focusedPage === null || this.slots[this.focusedPage].element.hidden) {
        const current = this.focusedPage ?? 0
        const next = this.slots.findIndex((slot, index) => index >= current && !slot.element.hidden)
        this.focusPage(next < 0 ? this.slots.findLastIndex(slot => !slot.element.hidden) : next)
      }
      this.applyScale()
      this.bookmarks.render()
      this.updateHeight()
    }

    focusPage(index) {
      if (index < 0 || this.focusedPage === index || this.slots[index]?.element.hidden) return
      this.slots[this.focusedPage]?.element.classList.remove('focused-page')
      this.focusedPage = index
      this.slots[index].element.classList.add('focused-page')
      this.updateHeight()
    }

    trackFocusPage() {
      if (!this.document || this.heightSession || this.confirmingPage) return
      const bounds = this.viewport.getBoundingClientRect()
      const center = (bounds.top + bounds.bottom) / 2
      let closest = Infinity
      let candidate = this.focusedPage
      for (const [index, slot] of this.slots.entries()) {
        if (slot.element.hidden) continue
        const bounds = slot.element.getBoundingClientRect()
        const distance = Math.max(0, bounds.top - center, center - bounds.bottom)
        if (distance < closest) {
          closest = distance
          candidate = index
        }
      }
      this.focusPage(candidate)
    }

    updateHeight() {
      const slot = this.slots[this.focusedPage]
      this.heightControl.hidden = tools[this.tool] !== 'pageLength' || !slot
      if (this.heightControl.hidden) return
      const height = slot.page.height
      const limit = model.resizeLimit(slot.original)
      this.heightSlider.max = String(limit)
      this.heightSlider.value = String(height)
      this.heightSlider.style.setProperty('--fill', `${height / limit * 100}%`)
      this.heightSlider.setAttribute('aria-valuetext', `${height}px`)
      this.heightValue.textContent = `${height}px`
    }

    setHeight(height) {
      if (!this.document || this.heightControl.hidden || this.confirmingPage || this.closing) return
      const index = this.focusedPage
      const slot = this.slots[index]
      if (height === 0) {
        this.updateHeight()
        this.confirmPageDeletion(index)
        return
      }
      if (height === slot.page.height) return
      if (!this.heightSession) this.heightSession = { height: slot.page.height, history: this.history }
      const before = this.heightSession
      if (height === before.height) {
        this.history = before.history
      } else {
        const actions = [...before.history.actions.slice(0, before.history.cursor), { kind: 'resize-page', page: index, height }]
        this.history = { actions, cursor: actions.length }
      }
      this.clearSelection()
      slot.page.height = height
      this.sizePage(slot)
      this.updateHeight()
      if (slot.model) {
        slot.surface.height = height
        this.paint(index)
      }
      this.changed(index, true)
    }

    finishHeight() {
      if (!this.heightSession) return
      this.heightSession = null
      this.flushHeight()
    }

    flushHeight() {
      if (this.document && this.savedRevision < this.revision) {
        this.flush().catch(error => this.showSaveError(error))
      }
    }

    async confirmPageDeletion(index) {
      if (this.slots.filter(slot => !slot.element.hidden).length <= 1) {
        this.report(null, 'keepPage')
        return
      }
      const number = this.slots.slice(0, index + 1).filter(slot => !slot.element.hidden).length
      const opened = this.document
      this.confirmingPage = true
      this.heightSlider.disabled = true
      try {
        if (!await this.askConfirm(text('deletePage'), text('deletePageConfirm', { number }), text('deletePage')) ||
          this.document !== opened || this.closing) return
        this.clearSelection()
        this.addAction({ kind: 'delete-page', page: index })
        this.slots[this.focusedPage].element.scrollIntoView({ block: 'nearest' })
        this.flushHeight()
      } finally {
        this.confirmingPage = false
        this.heightSlider.disabled = false
        this.updateHeight()
        if (this.document === opened && !this.closing && this.region === 'thickness') {
          this.heightSlider.focus({ preventScroll: true })
        }
      }
    }

    releasePage(index) {
      const slot = this.slots[index]
      if (!slot || !slot.page.source || this.gesture?.originPage === index || this.gesture?.page === index ||
        this.gesture?.pages?.has(index) || this.textBox?.page === index || this.textBox?.sourcePage === index) return
      slot.ticket++
      slot.model = null
      slot.surface.width = 1
      slot.surface.height = 1
      this.document.release(index)
    }

    async refresh(index) {
      const documentModel = this.document
      const slot = this.slots[index]
      const ticket = ++slot.ticket
      try {
        const rendered = await documentModel.model(index, this.history)
        if (this.document !== documentModel || ticket !== slot.ticket) return
        slot.model = rendered
        if (slot.surface.width !== slot.page.width) slot.surface.width = slot.page.width
        if (slot.surface.height !== slot.page.height) slot.surface.height = slot.page.height
        this.paint(index)
      } catch (error) {
        if (this.document === documentModel && ticket === slot.ticket) this.report(error, 'renderFailed')
      }
    }

    applyScale() {
      for (const slot of this.slots) this.sizePage(slot)
      this.bookmarks.layout()
      document.getElementById('zoomLevel').textContent = `${Math.round(this.scale * 100)}%`
      this.showSelection()
      this.layoutText()
    }

    sizePage(slot) {
      slot.element.style.width = `${slot.page.width * this.scale}px`
      slot.element.style.height = `${slot.page.height * this.scale}px`
    }

    point(event, slot) {
      const bounds = slot.surface.getBoundingClientRect()
      return [
        model.clamp((event.clientX - bounds.left) / this.scale, 0, slot.page.width),
        model.clamp((event.clientY - bounds.top) / this.scale, 0, slot.page.height)
      ]
    }

    rawPoint(event, slot) {
      const bounds = slot.surface.getBoundingClientRect()
      return [
        (event.clientX - bounds.left) / this.scale,
        (event.clientY - bounds.top) / this.scale
      ]
    }

    paint(index) {
      const slot = this.slots[index]
      if (!slot?.model) return
      const context = slot.surface.getContext('2d')
      const format = this.document.file.format
      const gesture = this.gesture
      let preview = null
      if (gesture?.kind === 'scale-annotations' && gesture.page === index) {
        preview = gesture
      } else if (gesture?.kind === 'rotate-annotations' && gesture.page === index) {
        preview = {
          ids: gesture.ids,
          rotate: { center: gesture.center, angle: gesture.snapAngle }
        }
      } else if (gesture?.kind === 'drag-annotations') {
        if (gesture.page === gesture.originPage) {
          if (index === gesture.originPage) preview = { ids: gesture.ids, dx: gesture.dx, dy: gesture.dy }
        } else if (index === gesture.originPage) {
          preview = { hiddenIds: gesture.ids }
        } else if (index === gesture.page) {
          preview = { imported: gesture.annotations, rect: gesture.rect, target: gesture.target, factor: 1 }
        }
      } else if (this.textBox?.id && this.textBox.sourcePage === index) {
        preview = { hiddenId: this.textBox.id }
      }
      model.drawPage(context, slot.model, slot.page, preview)
      if (gesture?.kind === 'stroke' && gesture.page === index) {
        const annotation = { ...gesture.annotation, points: this.strokePoints(gesture) }
        model.drawAnnotation(context, annotation, slot.page)
      } else if (gesture?.kind === 'drag-pixels') {
        if (gesture.page === gesture.originPage) {
          if (index === gesture.originPage && (gesture.dx || gesture.dy)) {
            model.movePixels(context, gesture.tile, gesture.rect, gesture.dx, gesture.dy, format)
          }
        } else if (index === gesture.originPage) {
          model.clearRect(context, gesture.rect, format)
        } else if (index === gesture.page) {
          const target = gesture.target
          context.clearRect(target.x, target.y, target.width, target.height)
          context.drawImage(gesture.tile, target.x, target.y, target.width, target.height)
        }
      } else if (gesture?.kind === 'scale-pixels' && gesture.page === index && gesture.factor !== 1) {
        model.placePixels(context, gesture.tile, gesture.rect, gesture.target, format)
      } else if (gesture?.kind === 'rotate-pixels' && gesture.page === index &&
        Math.abs(gesture.snapAngle) > 0.001) {
        const geometry = model.pixelRotationTarget(
          gesture.rect, gesture.snapAngle, slot.page.width, slot.page.height)
        const rotated = model.rotateCanvas(gesture.tile, gesture.snapAngle)
        model.clearRect(context, gesture.rect, format)
        if (geometry.target) {
          context.save()
          context.beginPath()
          context.rect(geometry.target.x, geometry.target.y, geometry.target.width, geometry.target.height)
          context.clip()
          model.clearRect(context, geometry.target, format)
          context.drawImage(rotated, geometry.fullTarget.x, geometry.fullTarget.y)
          context.restore()
        }
      }
    }

    schedulePaint(...indices) {
      for (const index of indices.flat()) {
        if (Number.isInteger(index) && this.slots[index]) this.paintQueue.add(index)
      }
      if (this.paintFrame) return
      this.paintFrame = requestAnimationFrame(() => {
        this.paintFrame = null
        const queue = this.paintQueue
        this.paintQueue = new Set()
        for (const index of queue) this.paint(index)
        this.showSelection()
      })
    }

    pageAtPoint(clientX, clientY, fallback = 0) {
      let closest = fallback
      let nearest = Infinity
      for (const [index, slot] of this.slots.entries()) {
        if (slot.element.hidden) continue
        const bounds = slot.surface.getBoundingClientRect()
        const dx = Math.max(bounds.left - clientX, 0, clientX - bounds.right)
        const dy = Math.max(bounds.top - clientY, 0, clientY - bounds.bottom)
        const distance = dx * dx + dy * dy
        if (distance === 0) return index
        if (distance < nearest) {
          nearest = distance
          closest = index
        }
      }
      return closest
    }

    pageUnderPoint(clientX, clientY) {
      for (const [index, slot] of this.slots.entries()) {
        if (slot.element.hidden) continue
        const bounds = slot.surface.getBoundingClientRect()
        if (clientX >= bounds.left && clientX <= bounds.right &&
          clientY >= bounds.top && clientY <= bounds.bottom) return index
      }
      return null
    }

    moveDragGesture(event, gesture) {
      const targetIndex = this.pageAtPoint(event.clientX, event.clientY, gesture.page)
      const slot = this.slots[targetIndex]
      const point = this.point(event, slot)
      const { rect } = gesture
      const rotation = gesture.rotation || 0
      const center = [
        point[0] - gesture.centerOffset[0],
        point[1] - gesture.centerOffset[1]
      ]
      let framed = model.rectCentered(center, rect.width, rect.height)
      let visual = rotation ? model.rotatedRectAABB(framed, rotation) : framed
      if (visual.x < 0) center[0] -= visual.x
      if (visual.y < 0) center[1] -= visual.y
      if (visual.x + visual.width > slot.page.width) {
        center[0] -= visual.x + visual.width - slot.page.width
      }
      if (visual.y + visual.height > slot.page.height) {
        center[1] -= visual.y + visual.height - slot.page.height
      }
      framed = model.rectCentered(center, rect.width, rect.height)
      visual = rotation ? model.rotatedRectAABB(framed, rotation) : framed
      if (visual.x < 0 || visual.y < 0 ||
        visual.x + visual.width > slot.page.width || visual.y + visual.height > slot.page.height) {
        const x = model.clamp(center[0] - rect.width / 2, 0, Math.max(0, slot.page.width - rect.width))
        const y = model.clamp(center[1] - rect.height / 2, 0, Math.max(0, slot.page.height - rect.height))
        framed = { x, y, width: rect.width, height: rect.height }
      }
      const previous = gesture.page
      gesture.page = targetIndex
      gesture.target = framed
      gesture.dx = framed.x - rect.x
      gesture.dy = framed.y - rect.y
      if (!gesture.pages) gesture.pages = new Set([gesture.originPage])
      if (!gesture.pages.has(targetIndex)) {
        gesture.pages.add(targetIndex)
        if (!slot.model) this.refresh(targetIndex)
      }
      if (targetIndex !== previous) this.focusPage(targetIndex)
      this.schedulePaint(gesture.originPage, previous, targetIndex)
    }

    strokePoints(gesture) {
      if (!gesture.shift) return gesture.annotation.points
      const end = model.snapLineEnd(gesture.start, gesture.last, this.slots[gesture.page].page)
      return [gesture.start, end]
    }

    pointerDown(event, index) {
      const slot = this.slots[index]
      if (this.gesture || this.closing || event.button !== 0) return
      event.preventDefault()
      if (this.textBox) {
        this.finishText(true)
        this.setFocus('image')
        this.focusPage(index)
        return
      }
      this.setFocus('image')
      this.focusPage(index)
      if (!slot.model) return
      const point = this.point(event, slot)
      const tool = tools[this.tool]
      if (['text', 'pen', 'highlighter'].includes(tool) && !this.palette[this.color]) {
        this.report(null, 'noColor')
        return
      }
      if (tool === 'pageLength') return

      const pointer = { page: index, originPage: index, pointerId: event.pointerId, start: point, last: point }
      if (tool === 'text') {
        this.clearSelection()
        this.gesture = { ...pointer, kind: 'text-rect', rect: model.rectBetween(point, point) }
      } else if (tool === 'pen' || tool === 'highlighter') {
        this.clearSelection()
        const width = this.width / this.scale
        const annotation = {
          id: crypto.randomUUID(), kind: tool, color: this.palette[this.color], points: [point], width
        }
        this.gesture = { ...pointer, kind: 'stroke', annotation, shiftAtStart: event.shiftKey, shift: event.shiftKey }
      } else if (this.selection?.page === index && model.selectionContains(this.selection, point)) {
        const { rect, ids, rotation = 0 } = this.selection
        const center = model.rectCenter(rect)
        const centerOffset = [point[0] - center[0], point[1] - center[1]]
        if (tool === 'annotations') {
          const annotations = (ids || [])
            .map(id => slot.model.annotations.find(annotation => annotation.id === id))
            .filter(Boolean)
            .map(annotation => ({ ...annotation, masks: (annotation.masks || []).slice() }))
          this.gesture = {
            ...pointer, kind: 'drag-annotations', rect, target: rect, ids, annotations,
            rotation, centerOffset, dx: 0, dy: 0, pages: new Set([index])
          }
        } else {
          this.gesture = {
            ...pointer, kind: 'drag-pixels', rect, target: rect,
            rotation: 0, centerOffset, dx: 0, dy: 0, pages: new Set([index]),
            tile: model.capturePixels(slot.model, slot.page, rect)
          }
        }
      } else {
        this.clearSelection()
        this.gesture = { ...pointer, kind: 'select', rect: model.rectBetween(point, point) }
      }
      if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId)
      this.schedulePaint(index)
    }

    pointerMove(event, index) {
      const slot = this.slots[index]
      const point = this.point(event, slot)
      const gesture = this.gesture
      const active = gesture && gesture.pointerId === event.pointerId &&
        (gesture.kind.startsWith('drag-') || gesture.originPage === index || gesture.page === index)
      if (!active) {
        slot.surface.classList.toggle('movable',
          this.selection?.page === index && model.selectionContains(this.selection, point))
        return
      }
      if (gesture.kind === 'drag-annotations' || gesture.kind === 'drag-pixels') {
        this.moveDragGesture(event, gesture)
        return
      }
      if (gesture.kind === 'rotate-annotations' || gesture.kind === 'rotate-pixels') {
        this.updateRotateGesture(event, gesture)
        this.schedulePaint(gesture.page)
        return
      }
      gesture.last = point
      if (gesture.kind === 'stroke') {
        gesture.shift = gesture.shiftAtStart || event.shiftKey
        gesture.annotation.points.push(point)
      } else if (gesture.kind === 'select' || gesture.kind === 'text-rect') {
        gesture.rect = model.rectBetween(gesture.start, point)
      } else if (gesture.kind === 'scale-annotations' || gesture.kind === 'scale-pixels') {
        const raw = this.rawPoint(event, slot)
        const adjusted = [raw[0] + gesture.grabOffset[0], raw[1] + gesture.grabOffset[1]]
        Object.assign(gesture, model.scaleRotatedSelection(
          gesture.rect, gesture.corner, adjusted, slot.page, gesture.rotation || 0))
      }
      this.schedulePaint(index)
    }

    pointerUp(event, index) {
      const gesture = this.gesture
      const active = gesture && gesture.pointerId === event.pointerId &&
        (gesture.kind.startsWith('drag-') || gesture.originPage === index || gesture.page === index)
      if (!active) return
      this.pointerMove(event, index)
      this.gesture = null
      const originPage = gesture.originPage ?? gesture.page
      const targetPage = gesture.page
      const pages = new Set([...(gesture.pages || []), originPage, targetPage])
      if (gesture.kind === 'stroke') {
        const points = this.strokePoints(gesture)
        const annotation = { ...gesture.annotation, points, bounds: model.strokeBounds(points, gesture.annotation.width) }
        this.addAction({ kind: 'add', page: originPage, annotation })
      } else if (gesture.kind === 'select') {
        const rect = gesture.rect
        if (rect.width > 0 && rect.height > 0) this.select(originPage, rect)
      } else if (gesture.kind === 'text-rect') {
        const width = Math.abs(gesture.start[0] - gesture.last[0]) * this.scale
        const height = Math.abs(gesture.start[1] - gesture.last[1]) * this.scale
        this.startText(originPage, width >= 4 && height >= 4 ? gesture.rect : this.defaultTextRect(originPage, gesture.start))
      } else if (gesture.kind === 'scale-annotations' || gesture.kind === 'scale-pixels') {
        const { kind, rect, target, localTarget, factor, ids, rotation, pivot } = gesture
        if (Math.abs(factor - 1) > 0.001) {
          if (ids) {
            const action = {
              kind, page: originPage, rect, target, localTarget,
              factor, rotation, pivot, ids
            }
            if (ids.length === 1) {
              this.selection = { page: originPage, rect: target, ids, rotation }
            } else {
              const annotations = (this.slots[originPage].model?.annotations || [])
                .filter(annotation => ids.includes(annotation.id))
                .map(annotation => model.scaleAnnotation(annotation, action))
              this.selection = {
                page: originPage,
                rect: model.union(annotations.map(annotation => model.annotationVisualBounds(annotation))),
                ids, rotation: 0
              }
            }
            this.addAction(action)
          } else {
            this.selection = { page: originPage, rect: target, rotation: 0 }
            this.addAction({ kind, page: originPage, rect, target, factor })
          }
        }
      } else if (gesture.kind === 'rotate-annotations' || gesture.kind === 'rotate-pixels') {
        const angle = normalizeAngle(gesture.snapAngle)
        if (Math.abs(angle) > 0.001) {
          const slot = this.slots[originPage]
          if (gesture.kind === 'rotate-annotations') {
            const { ids, center, rotation = 0 } = gesture
            const action = { kind: 'rotate-annotations', page: originPage, ids, center, angle }
            const updated = (slot.model?.annotations || [])
              .filter(annotation => ids.includes(annotation.id))
              .map(annotation => model.rotateAnnotation(annotation, center, angle))
            if (ids.length === 1 && updated.length === 1) {
              this.selection = {
                page: originPage, rect: { ...updated[0].bounds },
                ids, rotation: normalizeAngle(rotation + angle)
              }
            } else {
              this.selection = {
                page: originPage,
                rect: model.union(updated.map(annotation => model.annotationVisualBounds(annotation))),
                ids, rotation: 0
              }
            }
            this.addAction(action)
          } else {
            const page = slot.page
            const geometry = model.pixelRotationTarget(gesture.rect, angle, page.width, page.height)
            if (geometry.target) {
              this.selection = { page: originPage, rect: geometry.target, rotation: 0 }
              this.addAction({ kind: 'rotate-pixels', page: originPage, rect: gesture.rect, angle })
            }
          }
        }
      } else if (gesture.kind === 'drag-annotations' || gesture.kind === 'drag-pixels') {
        const { rect, ids, dx, dy, target, rotation = 0 } = gesture
        const crossPage = targetPage !== originPage
        if (crossPage || dx || dy) {
          this.selection = {
            page: targetPage, rect: target, ...(ids ? { ids } : {}),
            rotation: gesture.kind === 'drag-annotations' ? rotation : 0
          }
          if (crossPage) {
            if (gesture.kind === 'drag-annotations') {
              this.addAction({
                kind: 'move-annotations', page: originPage, toPage: targetPage,
                ids, rect, target, factor: 1
              })
            } else {
              this.addAction({ kind: 'move-pixels', page: originPage, toPage: targetPage, rect, target })
            }
            this.focusPage(targetPage)
          } else if (gesture.kind === 'drag-annotations') {
            this.addAction({ kind: 'move-annotations', page: originPage, ids, dx, dy })
          } else {
            this.addAction({ kind: 'move-pixels', page: originPage, rect, dx, dy })
          }
        }
      }
      this.schedulePaint(...pages)
    }

    startScale(event, corner) {
      if (event.button !== 0 || !this.selection || this.gesture || this.textBox || this.closing) return
      event.preventDefault()
      const { page, rect, ids, rotation = 0 } = this.selection
      const slot = this.slots[page]
      if (!slot.model) return
      const start = this.rawPoint(event, slot)
      const localCorner = [
        rect.x + (corner.includes('e') ? rect.width : 0),
        rect.y + (corner.includes('s') ? rect.height : 0)
      ]
      const center = model.rectCenter(rect)
      const cornerWorld = model.rotatePoint(localCorner, center, rotation)
      this.setFocus('image')
      this.focusPage(page)
      this.gesture = {
        kind: ids ? 'scale-annotations' : 'scale-pixels', page, originPage: page, pages: new Set([page]),
        pointerId: event.pointerId,
        rect, ids, corner, rotation, pivot: center,
        target: rect, localTarget: null, factor: 1,
        grabOffset: [cornerWorld[0] - start[0], cornerWorld[1] - start[1]],
        ...(ids ? {} : { tile: model.capturePixels(slot.model, slot.page, rect) })
      }
      if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId)
    }

    startRotate(event) {
      if (event.button !== 0 || !this.selection || this.gesture || this.textBox || this.closing) return
      event.preventDefault()
      const { page, rect, ids, rotation = 0 } = this.selection
      const slot = this.slots[page]
      if (!slot.model) return
      const center = model.rectCenter(rect)
      const start = this.rawPoint(event, slot)
      const startAngle = Math.atan2(start[1] - center[1], start[0] - center[0]) * 180 / Math.PI
      this.setFocus('image')
      this.focusPage(page)
      this.gesture = {
        kind: ids ? 'rotate-annotations' : 'rotate-pixels',
        page, originPage: page, pages: new Set([page]),
        pointerId: event.pointerId, rect, ids, rotation, center,
        lastPointerAngle: startAngle, totalAngle: 0, snapAngle: 0,
        ...(ids ? {} : { tile: model.capturePixels(slot.model, slot.page, rect) })
      }
      if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId)
      this.schedulePaint(page)
    }

    updateRotateGesture(event, gesture) {
      const slot = this.slots[gesture.page]
      const point = this.rawPoint(event, slot)
      const angle = Math.atan2(
        point[1] - gesture.center[1],
        point[0] - gesture.center[0]
      ) * 180 / Math.PI
      let delta = angle - gesture.lastPointerAngle
      while (delta > 180) delta -= 360
      while (delta < -180) delta += 360
      gesture.lastPointerAngle = angle
      gesture.totalAngle += delta
      if (event.shiftKey) {
        const snapped = Math.round((gesture.rotation + gesture.totalAngle) / rotationSnap) * rotationSnap
        gesture.snapAngle = snapped - gesture.rotation
      } else {
        gesture.snapAngle = gesture.totalAngle
      }
    }

    resetSelectionRotation() {
      const selection = this.selection
      if (!selection || !selection.ids?.length || this.gesture || this.textBox || this.closing) return
      const slot = this.slots[selection.page]
      if (!slot?.model) return
      const selected = slot.model.annotations.filter(annotation => selection.ids.includes(annotation.id))
      if (!selected.length) return
      const hasRotation = Math.abs(selection.rotation || 0) > 0.001 ||
        selected.some(annotation => Math.abs(normalizeAngle(annotation.rotation || 0)) > 0.001)
      if (!hasRotation) return
      const ids = selection.ids.slice()
      const updated = selected.map(annotation => model.setAnnotationRotation(annotation, 0))
      this.selection = {
        page: selection.page,
        rect: ids.length === 1
          ? { ...updated[0].bounds }
          : model.union(updated.map(annotation => model.annotationVisualBounds(annotation))),
        ids, rotation: 0
      }
      this.addAction({ kind: 'set-rotation', page: selection.page, ids, rotation: 0 })
      this.showSelection()
      this.schedulePaint(selection.page)
    }

    select(index, rect) {
      if (tools[this.tool] === 'annotations') {
        const slot = this.slots[index]
        const selected = slot.model.annotations.filter(annotation => model.annotationIntersects(annotation, slot.page, rect))
        if (!selected.length) return
        this.selection = selected.length === 1
          ? {
              page: index, rect: { ...selected[0].bounds },
              ids: [selected[0].id], rotation: selected[0].rotation || 0
            }
          : {
              page: index,
              rect: model.union(selected.map(annotation => model.annotationVisualBounds(annotation))),
              ids: selected.map(annotation => annotation.id), rotation: 0
            }
      } else {
        this.selection = { page: index, rect, rotation: 0 }
      }
    }

    showSelection() {
      const gesture = this.gesture
      let selection = this.selection
      if (gesture?.kind === 'select' || gesture?.kind === 'text-rect') {
        selection = { page: gesture.page, rect: gesture.rect, rotation: 0 }
      }
      else if (gesture && ['drag-annotations', 'drag-pixels', 'scale-annotations', 'scale-pixels'].includes(gesture.kind)) {
        selection = {
          page: gesture.page, rect: gesture.target || gesture.rect,
          rotation: gesture.rotation || 0
        }
      } else if (gesture && ['rotate-annotations', 'rotate-pixels'].includes(gesture.kind)) {
        selection = {
          page: gesture.page, rect: gesture.rect,
          rotation: (gesture.rotation || 0) + gesture.snapAngle
        }
      }
      this.selectionElement.hidden = !selection || Boolean(this.textBox)
      if (this.selectionElement.hidden) return
      const parent = this.slots[selection.page].element
      if (this.selectionElement.parentNode !== parent) parent.appendChild(this.selectionElement)
      for (const handle of this.selectionHandles) handle.hidden = !this.selection
      this.rotationHandle.hidden = !this.selection
      const { x, y, width, height } = selection.rect
      const rotation = selection.rotation || 0
      Object.assign(this.selectionElement.style, {
        left: `${x * this.scale}px`, top: `${y * this.scale}px`,
        width: `${width * this.scale}px`, height: `${height * this.scale}px`,
        transform: rotation ? `rotate(${rotation}deg)` : 'none'
      })
      this.selectionElement.classList.toggle('rotate-inside', y * this.scale < 24)
    }

    clearSelection() {
      this.selection = null
      this.selectionElement.hidden = true
    }

    deleteSelection() {
      const selection = this.selection
      if (!selection || this.gesture) return false
      if (Array.isArray(selection.ids) && selection.ids.length) {
        const ids = selection.ids.slice()
        this.clearSelection()
        this.addAction({ kind: 'delete-annotations', page: selection.page, ids })
        return true
      }
      if (!selection.rect || selection.rect.width <= 0 || selection.rect.height <= 0) return false
      const rect = { ...selection.rect }
      this.clearSelection()
      this.addAction({ kind: 'delete-pixels', page: selection.page, rect })
      return true
    }

    cancelGesture() {
      if (!this.gesture) return
      const pages = [...(this.gesture.pages || []), this.gesture.page, this.gesture.originPage]
      this.gesture = null
      this.schedulePaint(...pages)
    }

    defaultTextRect(index, point) {
      const page = this.slots[index].page
      const x = model.clamp(point[0], 0, Math.max(0, page.width - 40 / this.scale))
      const y = model.clamp(point[1], 0, Math.max(0, page.height - 32 / this.scale))
      return { x, y, width: Math.min(250 / this.scale, page.width - x), height: Math.min(70 / this.scale, page.height - y) }
    }

    textAtPoint(slot, point) {
      if (!slot.model) return null
      for (let index = slot.model.annotations.length - 1; index >= 0; index--) {
        const annotation = slot.model.annotations[index]
        if (annotation.kind !== 'text') continue
        const center = model.rectCenter(annotation.bounds)
        const local = model.rotatePoint(point, center, -(annotation.rotation || 0))
        if (model.contains(annotation.bounds, local)) return annotation
      }
      return null
    }

    editSelectedText() {
      const selection = this.selection
      if (this.textBox || this.gesture || selection?.ids?.length !== 1) return false
      const annotation = this.slots[selection.page].model?.annotations.find(item => item.id === selection.ids[0])
      if (annotation?.kind !== 'text') return false
      this.startText(selection.page, { ...annotation.bounds }, annotation)
      return true
    }

    startText(index, rect, annotation = null) {
      const frame = document.createElement('div')
      frame.className = 'text-frame'
      const input = document.createElement('textarea')
      input.className = 'text-box'
      input.value = annotation?.text || ''
      input.setAttribute('aria-label', text('text'))
      const size = annotation?.size ?? Math.round(19 / this.scale)
      const color = annotation?.color ?? this.palette[this.color]
      const id = annotation?.id
      const rotation = normalizeAngle(annotation?.rotation || 0)
      const masks = (annotation?.masks || []).map(mask => model.translate(mask, annotation.dx || 0, annotation.dy || 0))
      this.textBox = {
        page: index, sourcePage: index, rect: { ...rect }, initialRect: { ...rect },
        id, size, color, rotation, frame, input, masks, annotation
      }
      frame.appendChild(input)
      this.addTextHandle(frame, 'text-move', 'moveText', 'move')
      this.addTextHandle(frame, 'text-resize', 'resizeText', 'resize')
      this.addTextHandle(frame, 'text-rotate', 'rotateText', 'rotate')
      this.slots[index].element.appendChild(frame)
      this.layoutText()
      this.showSelection()
      this.updateSwatches()
      this.updateHint()
      this.paint(index)
      input.focus({ preventScroll: true })
      input.setSelectionRange(input.value.length, input.value.length)
    }

    addTextHandle(frame, className, label, mode) {
      const handle = document.createElement('button')
      handle.className = className
      handle.type = 'button'
      handle.tabIndex = -1
      handle.title = text(label)
      handle.setAttribute('aria-label', handle.title)
      let drag = null
      let move = null
      let finish = null
      const stop = () => {
        if (move) window.removeEventListener('pointermove', move)
        if (finish) {
          window.removeEventListener('pointerup', finish)
          window.removeEventListener('pointercancel', finish)
        }
        move = null
        finish = null
        drag = null
      }
      handle.addEventListener('pointerdown', event => {
        const box = this.textBox
        if (event.button !== 0 || !box) return
        event.preventDefault()
        const slot = this.slots[box.page]
        const bounds = slot.surface.getBoundingClientRect()
        const point = [
          (event.clientX - bounds.left) / this.scale,
          (event.clientY - bounds.top) / this.scale
        ]
        const rect = { ...box.rect }
        const rotation = box.rotation || 0
        const center = model.rectCenter(rect)
        if (mode === 'rotate') {
          const angle = Math.atan2(point[1] - center[1], point[0] - center[0]) * 180 / Math.PI
          drag = {
            id: event.pointerId, mode, rotation,
            lastPointerAngle: angle, totalAngle: 0
          }
        } else if (mode === 'resize') {
          const corner = model.rotatePoint(
            [rect.x + rect.width, rect.y + rect.height], center, rotation)
          drag = {
            id: event.pointerId, mode, rect, rotation,
            grabOffset: [corner[0] - point[0], corner[1] - point[1]]
          }
        } else {
          drag = {
            id: event.pointerId, mode, rect, rotation,
            centerOffset: [point[0] - center[0], point[1] - center[1]]
          }
        }
        move = event => {
          const box = this.textBox
          if (!box || !drag || drag.id !== event.pointerId) return
          const slot = this.slots[box.page]
          const bounds = slot.surface.getBoundingClientRect()
          const pointer = [
            (event.clientX - bounds.left) / this.scale,
            (event.clientY - bounds.top) / this.scale
          ]
          if (mode === 'rotate') {
            const angle = Math.atan2(
              pointer[1] - model.rectCenter(box.rect)[1],
              pointer[0] - model.rectCenter(box.rect)[0]
            ) * 180 / Math.PI
            let delta = angle - drag.lastPointerAngle
            while (delta > 180) delta -= 360
            while (delta < -180) delta += 360
            drag.lastPointerAngle = angle
            drag.totalAngle += delta
            const raw = drag.rotation + drag.totalAngle
            box.rotation = event.shiftKey
              ? Math.round(raw / rotationSnap) * rotationSnap
              : raw
            this.layoutText()
            return
          }
          if (mode === 'resize') {
            const adjusted = [pointer[0] + drag.grabOffset[0], pointer[1] + drag.grabOffset[1]]
            const result = model.scaleRotatedSelection(
              drag.rect, 'se', adjusted, slot.page, drag.rotation)
            box.rect = result.target
            this.layoutText()
            return
          }
          const targetPage = this.pageAtPoint(event.clientX, event.clientY, box.page)
          const targetSlot = this.slots[targetPage]
          const targetBounds = targetSlot.surface.getBoundingClientRect()
          const targetPoint = [
            (event.clientX - targetBounds.left) / this.scale,
            (event.clientY - targetBounds.top) / this.scale
          ]
          const width = drag.rect.width
          const height = drag.rect.height
          let center = [
            targetPoint[0] - drag.centerOffset[0],
            targetPoint[1] - drag.centerOffset[1]
          ]
          let next = model.rectCentered(center, width, height)
          let visual = drag.rotation ? model.rotatedRectAABB(next, drag.rotation) : next
          if (visual.x < 0) center[0] -= visual.x
          if (visual.y < 0) center[1] -= visual.y
          if (visual.x + visual.width > targetSlot.page.width) {
            center[0] -= visual.x + visual.width - targetSlot.page.width
          }
          if (visual.y + visual.height > targetSlot.page.height) {
            center[1] -= visual.y + visual.height - targetSlot.page.height
          }
          next = model.rectCentered(center, width, height)
          visual = drag.rotation ? model.rotatedRectAABB(next, drag.rotation) : next
          if (visual.x < 0 || visual.y < 0 ||
            visual.x + visual.width > targetSlot.page.width ||
            visual.y + visual.height > targetSlot.page.height) {
            next = {
              x: model.clamp(center[0] - width / 2, 0, Math.max(0, targetSlot.page.width - width)),
              y: model.clamp(center[1] - height / 2, 0, Math.max(0, targetSlot.page.height - height)),
              width, height
            }
          }
          const previous = box.page
          box.page = targetPage
          box.rect = next
          if (targetPage !== previous) {
            targetSlot.element.appendChild(frame)
            this.focusPage(targetPage)
            if (!targetSlot.model) this.refresh(targetPage)
            this.schedulePaint(previous, targetPage)
          }
          this.layoutText()
        }
        finish = event => {
          if (!drag || drag.id !== event.pointerId) return
          if (event.type === 'pointerup') move(event)
          stop()
          this.textBox?.input.focus({ preventScroll: true })
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', finish)
        window.addEventListener('pointercancel', finish)
        if (event.isTrusted) handle.setPointerCapture(event.pointerId)
      })
      if (mode === 'rotate') {
        handle.addEventListener('dblclick', event => {
          event.preventDefault()
          event.stopPropagation()
          if (!this.textBox) return
          this.textBox.rotation = 0
          this.layoutText()
        })
      }
      frame.appendChild(handle)
    }

    layoutText() {
      if (!this.textBox) return
      const { rect: { x, y, width, height }, size, color, frame, input, rotation = 0 } = this.textBox
      Object.assign(frame.style, {
        left: `${x * this.scale}px`, top: `${y * this.scale}px`,
        width: `${width * this.scale}px`, height: `${height * this.scale}px`,
        transform: rotation ? `rotate(${rotation}deg)` : 'none',
        transformOrigin: 'center'
      })
      frame.classList.toggle('at-top', y * this.scale < 12)
      Object.assign(input.style, { color, fontSize: `${size * this.scale}px`, fontFamily: model.fontFamily })
    }

    finishText(commit) {
      const box = this.textBox
      if (!box) return
      this.textBox = null
      const value = box.input.value
      box.frame.remove()
      this.updateSwatches()
      this.setPaletteExpanded(this.region === 'palette')
      this.updateHint()
      const { rect, initialRect, size, color, id } = box
      const rotation = normalizeAngle(box.rotation || 0)
      const movedPage = box.page !== box.sourcePage
      const unchanged = Boolean(id) && !movedPage && value === box.annotation.text &&
        size === box.annotation.size && color === box.annotation.color &&
        rotation === normalizeAngle(box.annotation.rotation || 0) &&
        Object.keys(rect).every(key => rect[key] === initialRect[key])
      const commitText = commit && (id || value.trim()) && !unchanged
      if (commitText && id) {
        this.selection = {
          ...(this.selection || {}), page: box.page, rect: { ...rect },
          ids: [id], rotation
        }
      }
      this.showSelection()
      this.schedulePaint(box.sourcePage, box.page)
      if (!commitText) return
      const annotation = {
        id: id || crypto.randomUUID(), kind: 'text', text: value, x: rect.x, y: rect.y, size, color,
        box: { ...rect }, bounds: { ...rect }, rotation
      }
      if (id) {
        const oldCenter = model.rectCenter(initialRect)
        const newCenter = model.rectCenter(rect)
        const scaleX = initialRect.width ? rect.width / initialRect.width : 1
        const scaleY = initialRect.height ? rect.height / initialRect.height : 1
        annotation.masks = box.masks.map(mask => {
          const points = mask.points || [
            [mask.x, mask.y], [mask.x + mask.width, mask.y],
            [mask.x + mask.width, mask.y + mask.height], [mask.x, mask.y + mask.height]
          ]
          return {
            points: points.map(([x, y]) => [
              newCenter[0] + (x - oldCenter[0]) * scaleX,
              newCenter[1] + (y - oldCenter[1]) * scaleY
            ])
          }
        })
      }
      const action = { kind: id ? 'edit-text' : 'add', page: box.page, annotation }
      if (id && movedPage) action.fromPage = box.sourcePage
      this.addAction(action)
    }

    addAction(action) {
      this.finishHeight()
      const actions = [...this.history.actions.slice(0, this.history.cursor), action]
      this.history = { actions, cursor: actions.length }
      if (action.kind === 'delete-page') this.updatePageLayout()
      this.changed(actionPages(action))
    }

    undo(direction) {
      this.finishHeight()
      const cursor = model.clamp(this.history.cursor + direction, 0, this.history.actions.length)
      if (cursor === this.history.cursor) return
      const action = this.history.actions[Math.min(cursor, this.history.cursor)]
      this.history = { ...this.history, cursor }
      this.clearSelection()
      this.cancelGesture()
      if (action.kind === 'resize-page' || action.kind === 'delete-page') this.updatePageLayout()
      this.changed(actionPages(action))
    }

    changed(pages, live = false) {
      this.revision++
      this.stage(this.revision, this.history)
      const indices = Array.isArray(pages) ? pages : [pages]
      for (const index of new Set(indices)) {
        const slot = this.slots[index]
        if (!slot) continue
        if (slot.nearby && !slot.element.hidden) this.refresh(index)
        else this.releasePage(index)
      }
      this.scheduleSave(live)
    }

    stage(revision, history) {
      const promise = this.call('stage', this.document.file.id, revision, history)
      promise.catch(() => {})
      this.staging = { revision, promise }
      return promise
    }

    scheduleSave(live = false) {
      this.saveStatus.classList.remove('failed')
      this.saveStatus.removeAttribute('title')
      this.saveStatus.textContent = text('saving')
      if (live && this.saveTimer) return
      clearTimeout(this.saveTimer)
      this.saveTimer = setTimeout(() => {
        this.saveTimer = null
        this.flush().catch(error => this.showSaveError(error))
      }, live ? 90 : 180)
    }

    async flush() {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
      if (this.saving) return await this.saving
      const documentModel = this.document
      this.saving = (async () => {
        while (this.savedRevision < this.revision) {
          const { history, revision } = this
          const live = Boolean(this.heightSession)
          try {
            await this.staging.promise
          } catch (error) {
            if (revision !== this.revision) continue
            await this.stage(revision, history)
          }
          if (!live && revision !== this.revision) continue
          let bytes
          try {
            bytes = await documentModel.encode(history)
          } catch (error) {
            this.call('saveDiagnostic', documentModel.file.id, 'ENCODE_FAILED').catch(() => {})
            console.warn('[FastImage] Failed to encode original:', error)
            throw new Error('ENCODE_FAILED')
          }
          if (!live && revision !== this.revision) continue
          const result = await this.call('write', documentModel.file.id, revision, bytes, live)
          if (result.savedRevision < revision && revision === this.revision) {
            this.call('saveDiagnostic', documentModel.file.id, 'WRITE_STALE').catch(() => {})
            throw new Error('WRITE_STALE')
          }
          this.savedRevision = result.savedRevision
        }
        this.saveStatus.classList.remove('failed')
        this.saveStatus.removeAttribute('title')
        this.saveStatus.textContent = text(this.savedRevision ? 'saved' : 'ready')
      })().finally(() => { this.saving = null })
      return await this.saving
    }

    showSaveError(error, recoveryFailed = false) {
      const code = [error?.code, error?.message].find(value =>
        typeof value === 'string' && /^[A-Z][A-Z0-9_]{1,39}$/.test(value)) || 'IO_ERROR'
      let label = 'saveFailed'
      if (recoveryFailed) label = 'recoveryWriteFailed'
      else if (code === 'SOURCE_CHANGED') label = 'sourceChanged'
      else if (['EACCES', 'EPERM', 'EBUSY'].includes(code)) label = 'fileWriteBlocked'
      else if (code === 'ENOSPC') label = 'diskFull'
      this.saveStatus.classList.add('failed')
      this.saveStatus.textContent = text(label)
      this.saveStatus.title = `${text(label)} (${code})`
      this.report(error, label)
      return this.saveStatus.title
    }

    async saveManually() {
      if (this.closing) return
      this.finishText(true)
      this.setFocus('image')
      try {
        while (this.savedRevision < this.revision) await this.flush()
      } catch (error) {
        this.showSaveError(error)
      }
    }

    async close({ allowRecovery = true } = {}) {
      if (this.closing) return false
      this.closing = true
      try {
        await this.bookmarks.pending
        this.finishText(true)
        this.finishHeight()
        this.cancelGesture()
        try {
          while (this.savedRevision < this.revision) await this.flush()
        } catch (error) {
          const revision = this.revision
          const recorded = this.staging.revision === revision &&
            await this.staging.promise.then(() => true, () => false)
          const reason = this.showSaveError(error, !recorded)
          if (!allowRecovery || !recorded || this.revision !== revision || this.savedRevision >= revision) return false
          const confirmed = await this.askConfirm(
            text('closeRecoveryTitle'),
            `${reason}\n${text('closeRecovery')}`,
            text('closeRecoveryConfirm')
          )
          if (!confirmed || this.revision !== revision) return false
        }
        await this.call('close', this.document.file.id)
        this.observer.disconnect()
        this.clearSelection()
        const documentModel = this.document
        this.document = null
        this.bookmarks.reset()
        this.slots = []
        this.holder.replaceChildren()
        await documentModel.dispose().catch(error => console.warn('[FastImage]', error))
        return true
      } catch (error) {
        this.showSaveError(error)
        return false
      } finally {
        this.closing = false
      }
    }

    moveSelectedImage(direction) {
      const selection = this.selection
      if (this.textBox || !selection?.ids || selection.ids.length !== 1) return false
      const slot = this.slots[selection.page]
      const annotation = slot?.model?.annotations.find(item => item.id === selection.ids[0])
      if (annotation?.kind !== 'image') return false
      const images = slot.model.annotations
        .filter(item => item.kind === 'image')
        .sort((first, second) => (first.z ?? 0) - (second.z ?? 0))
      const index = images.findIndex(item => item.id === annotation.id)
      const next = index + direction
      if (index < 0 || next < 0 || next >= images.length) return true
      this.addAction({ kind: 'reorder-image', page: selection.page, id: annotation.id, direction })
      return true
    }

    selectedTextAnnotation() {
      const selection = this.selection
      if (!selection || !Array.isArray(selection.ids) || selection.ids.length !== 1) return null
      const annotation = this.slots[selection.page]?.model?.annotations
        .find(item => item.id === selection.ids[0])
      if (annotation?.kind !== 'text') return null
      return { page: selection.page, annotation }
    }

    isTypingTarget(target) {
      return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ||
        Boolean(target?.isContentEditable)
    }

    clipboardText(transfer) {
      const plain = transfer.getData('text/plain') || ''
      if (plain) return plain
      const html = transfer.getData('text/html') || ''
      if (!html) return ''
      try {
        return new DOMParser().parseFromString(html, 'text/html').body.textContent || ''
      } catch (_) {
        return ''
      }
    }

    clipboardSources(transfer) {
      const sources = []
      const addFile = file => {
        if (!file) return
        sources.push({
          read: async () => new Uint8Array(await file.arrayBuffer())
        })
      }
      for (const file of transfer.files || []) addFile(file)
      if (!sources.length && transfer.items) {
        for (const item of transfer.items) {
          if (item.kind === 'file') addFile(item.getAsFile())
        }
      }
      if (!sources.length) {
        const html = transfer.getData('text/html') || ''
        const pattern = /<img[^>]+src=["'](data:image\/(?:png|jpe?g|webp|gif|bmp);base64,[^"']+)["']/gi
        let match
        while ((match = pattern.exec(html))) {
          const bytes = dataUrlBytes(match[1])
          if (bytes) sources.push({ read: async () => bytes })
        }
      }
      return sources
    }

    transferHasFiles(transfer) {
      if (!transfer) return false
      const types = Array.from(transfer.types || [])
      return Boolean(transfer.files?.length) ||
        Array.from(transfer.items || []).some(item => item.kind === 'file') ||
        types.some(type => type === 'Files' || /uri-list|x-moz-url/i.test(type))
    }

    transferSources(transfer) {
      const sources = []
      const addFile = file => {
        if (!file) return
        sources.push({
          read: async () => new Uint8Array(await file.arrayBuffer())
        })
      }
      for (const file of transfer.files || []) addFile(file)
      if (!sources.length && transfer.items) {
        for (const item of transfer.items) {
          if (item.kind === 'file') addFile(item.getAsFile())
        }
      }
      if (sources.length) return sources
      const paths = []
      for (const type of ['text/uri-list', 'text/x-moz-url', 'text/plain']) {
        let value = ''
        try { value = transfer.getData(type) || '' } catch (_) { continue }
        for (const line of value.split(/\r?\n/)) {
          const target = uriPath(line)
          if (target && !paths.includes(target)) paths.push(target)
        }
      }
      for (const target of paths) {
        if (isImagePath(target)) {
          sources.push({
            read: async () => new Uint8Array(await require('node:fs/promises').readFile(target))
          })
        } else {
          sources.push({ read: async () => { throw Object.assign(new Error('UNSUPPORTED_FORMAT'), { code: 'UNSUPPORTED_FORMAT' }) } })
        }
      }
      return sources
    }

    insertTextAtCursor(value) {
      const input = this.textBox?.input
      if (!input || !value) return
      const start = input.selectionStart ?? input.value.length
      const end = input.selectionEnd ?? start
      input.value = input.value.slice(0, start) + value + input.value.slice(end)
      const cursor = start + value.length
      input.setSelectionRange(cursor, cursor)
      input.focus({ preventScroll: true })
      this.layoutText()
    }

    paste(event) {
      if (!this.document || this.closing || this.colorDialog.open) return
      const transfer = event.clipboardData
      if (!transfer) return
      const value = this.clipboardText(transfer)
      const sources = this.clipboardSources(transfer)
      const hasText = value.length > 0
      const hasFiles = sources.length > 0
      if (this.textBox) {
        if (hasText) {
          if (document.activeElement === this.textBox.input) return
          event.preventDefault()
          this.insertTextAtCursor(value)
          return
        }
        if (hasFiles) {
          event.preventDefault()
          this.report(null, 'imageInTextBox')
        }
        return
      }
      if (this.isTypingTarget(event.target)) return
      const selectedText = this.selectedTextAnnotation()
      if (selectedText) {
        if (hasText) {
          event.preventDefault()
          this.startText(selectedText.page, { ...selectedText.annotation.bounds }, selectedText.annotation)
          this.insertTextAtCursor(value)
          return
        }
        if (hasFiles) {
          event.preventDefault()
          this.report(null, 'imageInTextBox')
        }
        return
      }
      if (!hasFiles) return
      event.preventDefault()
      if (this.selection) {
        this.report(null, 'selectionBlocksImage')
        return
      }
      if (this.insertingImages) return
      this.insertImages(sources, this.focusedPage ?? 0)
    }

    dragOver(event) {
      if (!this.document || this.closing || !this.transferHasFiles(event.dataTransfer)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      try { event.dataTransfer.dropEffect = 'copy' } catch (_) {}
    }

    drop(event) {
      if (!this.document || this.closing || !this.transferHasFiles(event.dataTransfer)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (this.colorDialog.open || this.textBox ||
        this.isTypingTarget(event.target) || this.isTypingTarget(document.activeElement)) {
        this.report(null, 'imageDropBlocked')
        return
      }
      if (this.selection) {
        this.report(null, 'selectionBlocksImage')
        return
      }
      if (this.insertingImages) return
      const sources = this.transferSources(event.dataTransfer)
      if (!sources.length) {
        this.report(null, 'unsupportedImage')
        return
      }
      const page = this.pageUnderPoint(event.clientX, event.clientY)
      this.insertImages(sources, page ?? this.focusedPage ?? 0)
    }

    async insertImages(sources, pageIndex) {
      if (!this.document || this.closing || this.insertingImages) return
      const slot = this.slots[pageIndex]
      if (!slot || slot.element.hidden) return
      this.insertingImages = true
      try {
        if (!slot.model) await this.refresh(pageIndex)
        const decoded = []
        let skipped = 0
        for (const source of sources) {
          try {
            const bytes = await source.read()
            if (!bytes?.length) {
              skipped++
              continue
            }
            const added = await this.call('assetAdd', bytes)
            const image = await this.document.ensureAsset(added.id)
            const width = Number(image?.naturalWidth || image?.width || 0)
            const height = Number(image?.naturalHeight || image?.height || 0)
            if (!image || !width || !height) {
              skipped++
              continue
            }
            decoded.push({ assetId: added.id, width, height })
          } catch (error) {
            if (!['UNSUPPORTED_FORMAT', 'INVALID_FILE'].includes(error?.code)) {
              console.warn('[FastImage]', error)
            }
            skipped++
          }
        }
        if (!this.document || this.closing || this.slots[pageIndex]?.element.hidden) return
        if (!decoded.length) {
          if (skipped) this.report(null, 'unsupportedImage')
          return
        }
        const page = { ...this.slots[pageIndex].page }
        const baseZ = (this.slots[pageIndex].model?.annotations || [])
          .filter(annotation => annotation.kind === 'image')
          .reduce((top, annotation) =>
            Math.max(top, Number.isFinite(annotation.z) ? annotation.z : 0), 0)
        const annotations = decoded.map((item, index) => {
          const factor = Math.min(1, page.width * 0.8 / item.width, page.height * 0.8 / item.height)
          const width = Math.max(1, item.width * factor)
          const height = Math.max(1, item.height * factor)
          const box = model.rectCentered([page.width / 2, page.height / 2], width, height)
          const offset = index * 16
          box.x = model.clamp(box.x + offset, 0, Math.max(0, page.width - width))
          box.y = model.clamp(box.y + offset, 0, Math.max(0, page.height - height))
          return {
            id: crypto.randomUUID(), kind: 'image', assetId: item.assetId,
            box, bounds: { ...box }, rotation: 0, z: baseZ + index + 1, masks: []
          }
        })
        const annotationIndex = tools.indexOf('annotations')
        if (this.tool !== annotationIndex) this.chooseTool(annotationIndex)
        this.focusPage(pageIndex)
        this.addAction({ kind: 'add-images', page: pageIndex, annotations })
        const last = annotations[annotations.length - 1]
        this.selection = { page: pageIndex, rect: { ...last.box }, ids: [last.id], rotation: 0 }
        this.showSelection()
        this.schedulePaint(pageIndex)
        if (skipped) this.report(null, 'imagesSkipped', { count: skipped })
      } finally {
        this.insertingImages = false
      }
    }

    keydown(event) {
      if (!this.document || this.colorDialog.open || this.bookmarks.dialog.open || this.confirmingPage || this.closing) return
      const key = event.key.toLowerCase()
      const ctrl = event.ctrlKey || event.metaKey
      if (ctrl && key === 'tab') {
        event.preventDefault()
        if (!this.textBox) this.cycleFocus(event.shiftKey ? -1 : 1)
        return
      }
      if (ctrl && key === 'w') {
        event.preventDefault()
        this.moveSelectedImage(1)
        return
      }
      if (ctrl && key === 's') {
        event.preventDefault()
        if (this.textBox || !this.moveSelectedImage(-1)) this.saveManually()
        return
      }
      if (this.textBox) {
        if (key === 'escape' || (ctrl && key === 'enter')) {
          event.preventDefault()
          this.finishText(key === 'enter')
          this.setFocus('image')
        }
        return
      }
      if (ctrl && (key === 'z' || key === 'y')) {
        event.preventDefault()
        this.undo(key === 'y' || event.shiftKey ? 1 : -1)
        return
      }
      if (key === 'escape') {
        event.preventDefault()
        if (this.region === 'bookmarks') this.setFocus('image')
        else if (this.gesture) this.cancelGesture()
        else if (this.selection) this.clearSelection()
        else if (this.region !== 'image') this.setFocus('image')
        else this.back()
        return
      }
      if (ctrl || event.altKey) return
      if (this.region === 'bookmarks') {
        const { bookmarks } = this
        if (key === 'arrowup') bookmarks.move(-1)
        else if (key === 'arrowdown') bookmarks.move(1)
        else if (key === 'enter') bookmarks.jump()
        else if (key === 'm') bookmarks.rename()
        else if (key === 'delete') bookmarks.remove(bookmarks.selected)
        else return
        event.preventDefault()
        return
      }
      if (key === 'enter' && document.activeElement === this.bookmarks.addButton) {
        event.preventDefault()
        this.bookmarks.add()
        return
      }
      if (key === 'delete' || key === 'backspace') {
        if (this.deleteSelection()) event.preventDefault()
        return
      }
      if (this.region === 'image' && (key === 'arrowup' || key === 'arrowdown') &&
        this.moveSelectedImage(key === 'arrowup' ? 1 : -1)) {
        event.preventDefault()
        return
      }
      if (this.region === 'thickness' ||
        (!this.thicknessControl.hidden && document.activeElement === this.thicknessSlider)) {
        const sliderSteps = { a: -1, arrowleft: -1, d: 1, arrowright: 1 }
        if (!this.heightControl.hidden && Object.hasOwn(sliderSteps, key)) {
          event.preventDefault()
          const step = Math.max(1, Math.round(Number(this.heightSlider.max) / 100))
          this.setHeight(model.clamp(Number(this.heightSlider.value) + sliderSteps[key] * step, 0, Number(this.heightSlider.max)))
        } else if (!this.thicknessControl.hidden && Object.hasOwn(sliderSteps, key)) {
          event.preventDefault()
          this.setWidth(Number(this.thicknessSlider.value) + sliderSteps[key])
          this.updateHint()
        } else if (directions[key]) {
          event.preventDefault()
        }
        return
      }
      if (this.region === 'palette' && key === 'enter') {
        event.preventDefault()
        this.showColorDialog()
        return
      }
      if (this.region === 'image' && key === 'enter' && this.editSelectedText()) {
        event.preventDefault()
        return
      }
      const direction = directions[key]
      if (!direction) return
      event.preventDefault()
      const [dx, dy] = direction
      if (this.region === 'tools' || this.region === 'palette') {
        this.moveDrawerItem(dx, dy, event.shiftKey)
      } else {
        this.viewport.scrollBy(dx * 45, dy * 45)
      }
    }

    wheel(event) {
      if (!this.document || this.colorDialog.open || this.bookmarks.dialog.open ||
          this.bookmarks.panel.contains(event.target) || !(event.ctrlKey || event.metaKey)) return
      event.preventDefault()
      if (!event.deltaY) return
      const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15
      if (this.textBox && document.activeElement === this.textBox.input) {
        this.textBox.size = model.clamp(Math.round(this.textBox.size * factor), 8, 300)
        this.layoutText()
        return
      }
      if (this.region !== 'image' || this.gesture) return
      const bounds = this.viewport.getBoundingClientRect()
      const anchorX = model.clamp(event.clientX, bounds.left, bounds.right)
      const anchorY = model.clamp(event.clientY, bounds.top, bounds.bottom)
      const pageElement = event.target.closest('.page')
      const before = pageElement?.getBoundingClientRect()
      const old = this.scale
      this.scale = model.clamp(old * factor, this.fitScale / 4, Math.max(2, this.fitScale * 6))
      this.applyScale()
      const ratio = this.scale / old
      if (before) {
        const after = pageElement.getBoundingClientRect()
        this.viewport.scrollBy(
          after.left + (anchorX - before.left) * ratio - anchorX,
          after.top + (anchorY - before.top) * ratio - anchorY
        )
      } else {
        this.viewport.scrollLeft *= ratio
        this.viewport.scrollTop *= ratio
      }
    }
  }

  window.FastImageEditor = FastImageEditor
})()
