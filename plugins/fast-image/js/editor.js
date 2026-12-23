(() => {
  const model = window.FastImageModel
  const text = window.fastImageText
  const tools = ['pen', 'highlighter', 'text', 'annotations', 'pixels']
  const defaultWidths = { pen: 3, highlighter: 14 }
  const widthRange = { min: 1, max: 40 }
  const preferencesKey = 'editorSettings'
  const preferencesVersion = 2
  const legacyPaletteKey = 'palette'
  const regions = ['image', 'tools', 'thickness', 'palette']
  const paletteSize = 16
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
    pixels: legacyColorNames
  }
  const directions = {
    w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0],
    arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0]
  }

  function makePalette(names) {
    return Array.from({ length: paletteSize }, (_, index) => colorValues[names[index]] ?? null)
  }

  const legacyPalette = makePalette(legacyColorNames)

  function parsePalette(saved) {
    if (!Array.isArray(saved) || saved.length !== paletteSize) return null
    return saved.map(color => typeof color === 'string' ? model.parseColor(color) : null)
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
    constructor({ call, report, back }) {
      this.call = call
      this.report = report
      this.back = back
      this.viewport = document.getElementById('viewport')
      this.holder = document.getElementById('pages')
      this.toolRegion = document.getElementById('tools')
      this.thicknessRegion = document.getElementById('thicknessRegion')
      this.paletteRegion = document.getElementById('paletteRegion')
      this.paletteElement = document.getElementById('palette')
      this.paletteToggle = document.getElementById('paletteToggle')
      this.thicknessControl = document.getElementById('thicknessControl')
      this.thicknessSlider = document.getElementById('thicknessSlider')
      this.thicknessValue = document.getElementById('thicknessValue')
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
      this.selection = null
      this.textBox = null
      this.slots = []
      this.region = 'image'
      this.selectionElement = document.createElement('div')
      this.selectionElement.className = 'selection'
      this.selectionElement.hidden = true
      this.buildControls()
    }

    get currentState() {
      return this.toolStates[tools[this.tool]]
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
        this.toolRegion.appendChild(button)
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
          this.setFocus('palette')
        })
        button.addEventListener('dblclick', () => this.showColorDialog())
        this.paletteElement.appendChild(button)
        return button
      })
      this.paletteToggle.addEventListener('click', () => {
        this.setFocus(this.region === 'palette' ? 'image' : 'palette')
      })
      this.thicknessSlider.addEventListener('input', () => this.setWidth(this.thicknessSlider.value))
      this.thicknessSlider.addEventListener('focus', () => this.setFocus('thickness', false))
      this.thicknessSlider.addEventListener('blur', () => {
        setTimeout(() => { if (this.document) this.updateHint() }, 0)
      })
      this.viewport.addEventListener('focus', () => this.setFocus('image', false))
      this.toolRegion.addEventListener('focusin', () => this.setFocus('tools', false))
      this.paletteRegion.addEventListener('focusin', event => {
        if (event.target !== this.paletteToggle) this.setFocus('palette', false)
      })
      document.getElementById('cancelColor').addEventListener('click', () => this.colorDialog.close())
      this.colorDialog.addEventListener('close', () => {
        if (this.document) this.setFocus('palette')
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
        this.updateSwatches()
        this.savePreferences()
        this.colorDialog.close()
      })
      document.getElementById('saveBtn').addEventListener('click', () => this.saveManually())
      document.getElementById('backBtn').addEventListener('click', () => this.back())
      document.addEventListener('keydown', event => this.keydown(event))
      document.addEventListener('wheel', event => this.wheel(event), { passive: false })
      this.chooseTool(0)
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
      return { version: preferencesVersion, tools: toolSettings }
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
      const names = paletteNames[tools[this.tool]]
      for (const [index, button] of this.swatches.entries()) {
        const color = this.palette[index]
        const name = names[index]
        const label = color && color === colorValues[name] ? text(name) : color || text('emptyColor')
        button.style.setProperty('--swatch', color || 'var(--well)')
        button.classList.toggle('empty', !color)
        button.textContent = color ? '' : '+'
        button.title = label
        button.setAttribute('aria-label', label)
        button.setAttribute('aria-pressed', index === this.color)
      }
    }

    chooseColor(index) {
      if (this.color === index) {
        this.updateSwatches()
        return
      }
      this.color = index
      this.updateSwatches()
      this.savePreferences()
    }

    chooseTool(index) {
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
      this.region = region
      const elements = [this.viewport, this.toolRegion, this.thicknessRegion, this.paletteRegion]
      elements.forEach((element, index) => element.classList.toggle('region-active', regions[index] === region))
      this.paletteElement.classList.toggle('expanded', region === 'palette')
      this.paletteToggle.setAttribute('aria-expanded', region === 'palette')
      if (focus) {
        const target = region === 'thickness' ? this.thicknessSlider : elements[regions.indexOf(region)]
        if (target) target.focus({ preventScroll: true })
      }
      this.updateHint()
    }

    cycleFocus(direction) {
      const available = regions.filter(region => region !== 'thickness' || !this.thicknessControl.hidden)
      const current = Math.max(0, available.indexOf(this.region))
      this.setFocus(available[(current + direction + available.length) % available.length])
    }

    updateHint() {
      let key = 'keys'
      if (this.textBox) key = 'textHint'
      else if (!this.thicknessControl.hidden &&
        (this.region === 'thickness' || document.activeElement === this.thicknessSlider)) key = 'thicknessKeys'
      else if (this.region === 'palette') key = 'paletteKeys'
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
      this.closeWithRecovery = null
      this.staging = { revision: this.revision, promise: Promise.resolve(this.revision) }
      document.getElementById('documentName').textContent = file.name
      document.getElementById('documentName').title = file.path
      this.saveStatus.classList.remove('failed')
      this.saveStatus.textContent = text(this.savedRevision ? 'saved' : 'ready')
      this.viewport.scrollTo(0, 0)
      this.holder.replaceChildren()
      this.slots = documentModel.pages.map((page, index) => this.createPage(page, index))
      const widest = documentModel.pages.reduce((width, page) => Math.max(width, page.width), 1)
      this.fitScale = Math.min(1, Math.max(1, this.viewport.clientWidth - 26) / widest)
      this.scale = this.fitScale
      this.applyScale()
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
      return { element, surface, page, ticket: 0, nearby: false, model: null }
    }

    releasePage(index) {
      const slot = this.slots[index]
      if (!slot.page.source || this.gesture?.page === index || this.textBox?.page === index) return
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
      for (const slot of this.slots) {
        slot.element.style.width = `${slot.page.width * this.scale}px`
        slot.element.style.height = `${slot.page.height * this.scale}px`
      }
      document.getElementById('zoomLevel').textContent = `${Math.round(this.scale * 100)}%`
      this.showSelection()
      this.layoutText()
    }

    point(event, slot) {
      const bounds = slot.surface.getBoundingClientRect()
      return [
        model.clamp((event.clientX - bounds.left) / this.scale, 0, slot.page.width),
        model.clamp((event.clientY - bounds.top) / this.scale, 0, slot.page.height)
      ]
    }

    paint(index) {
      const slot = this.slots[index]
      if (!slot?.model) return
      const context = slot.surface.getContext('2d')
      const gesture = this.gesture?.page === index ? this.gesture : null
      const group = gesture?.kind === 'drag-annotations' ? gesture : null
      model.drawPage(context, slot.model, slot.page, group)
      if (gesture?.kind === 'stroke') {
        const annotation = { ...gesture.annotation, points: this.strokePoints(gesture) }
        model.drawAnnotation(context, annotation, slot.page)
      } else if (gesture?.kind === 'drag-pixels' && (gesture.dx || gesture.dy)) {
        model.movePixels(context, gesture.tile, gesture.rect, gesture.dx, gesture.dy, this.document.file.format)
      }
    }

    schedulePaint(index) {
      if (this.paintFrame) return
      this.paintFrame = requestAnimationFrame(() => {
        this.paintFrame = null
        this.paint(index)
        this.showSelection()
      })
    }

    strokePoints(gesture) {
      if (!gesture.shift) return gesture.annotation.points
      const end = model.snapLineEnd(gesture.start, gesture.last, this.slots[gesture.page].page)
      return [gesture.start, end]
    }

    pointerDown(event, index) {
      const slot = this.slots[index]
      if (!slot.model || this.gesture || this.closing || event.button !== 0) return
      event.preventDefault()
      if (this.textBox) {
        this.finishText(true)
        return
      }
      this.setFocus('image')
      const point = this.point(event, slot)
      const tool = tools[this.tool]
      if (['text', 'pen', 'highlighter'].includes(tool) && !this.palette[this.color]) {
        this.report(null, 'noColor')
        return
      }
      if (tool === 'text') {
        this.startText(index, point)
        return
      }

      const pointer = { page: index, pointerId: event.pointerId, start: point, last: point }
      if (tool === 'pen' || tool === 'highlighter') {
        this.clearSelection()
        const width = this.width / this.scale
        const annotation = {
          id: crypto.randomUUID(), kind: tool, color: this.palette[this.color], points: [point], width
        }
        this.gesture = { ...pointer, kind: 'stroke', annotation, shiftAtStart: event.shiftKey, shift: event.shiftKey }
      } else if (this.selection?.page === index && model.contains(this.selection.rect, point)) {
        const { rect, ids } = this.selection
        if (tool === 'annotations') {
          this.gesture = { ...pointer, kind: 'drag-annotations', rect, ids, dx: 0, dy: 0 }
        } else {
          this.gesture = {
            ...pointer, kind: 'drag-pixels', rect, dx: 0, dy: 0,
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
      if (!gesture || gesture.page !== index || gesture.pointerId !== event.pointerId) {
        slot.surface.classList.toggle('movable', this.selection?.page === index && model.contains(this.selection.rect, point))
        return
      }
      gesture.last = point
      if (gesture.kind === 'stroke') {
        gesture.shift = gesture.shiftAtStart || event.shiftKey
        gesture.annotation.points.push(point)
      } else if (gesture.kind === 'select') {
        gesture.rect = model.rectBetween(gesture.start, point)
      } else {
        const { rect } = gesture
        const { width, height } = slot.page
        const dx = model.clamp(Math.round(point[0] - gesture.start[0]), Math.min(0, -rect.x), Math.max(0, width - rect.x - rect.width))
        const dy = model.clamp(Math.round(point[1] - gesture.start[1]), Math.min(0, -rect.y), Math.max(0, height - rect.y - rect.height))
        gesture.dx = dx
        gesture.dy = dy
      }
      this.schedulePaint(index)
    }

    pointerUp(event, index) {
      const gesture = this.gesture
      if (!gesture || gesture.page !== index || gesture.pointerId !== event.pointerId) return
      this.pointerMove(event, index)
      this.gesture = null
      if (gesture.kind === 'stroke') {
        const points = this.strokePoints(gesture)
        const annotation = { ...gesture.annotation, points, bounds: model.strokeBounds(points, gesture.annotation.width) }
        this.addAction({ kind: 'add', page: index, annotation })
      } else if (gesture.kind === 'select') {
        const rect = gesture.rect
        if (rect.width > 0 && rect.height > 0) this.select(index, rect)
      } else if (gesture.dx || gesture.dy) {
        const { rect, ids, dx, dy } = gesture
        this.selection.rect = model.translate(rect, dx, dy)
        if (gesture.kind === 'drag-annotations') this.addAction({ kind: 'move-annotations', page: index, ids, dx, dy })
        else this.addAction({ kind: 'move-pixels', page: index, rect, dx, dy })
      }
      this.schedulePaint(index)
    }

    select(index, rect) {
      if (tools[this.tool] === 'annotations') {
        const slot = this.slots[index]
        const selected = slot.model.annotations.filter(annotation => model.annotationIntersects(annotation, slot.page, rect))
        if (!selected.length) return
        this.selection = { page: index, rect: model.union(selected.map(annotation => annotation.bounds)), ids: selected.map(annotation => annotation.id) }
      } else {
        this.selection = { page: index, rect }
      }
    }

    showSelection() {
      const gesture = this.gesture
      let selection = this.selection
      if (gesture?.kind === 'select') selection = gesture
      if (gesture?.kind.startsWith('drag-')) {
        selection = { page: gesture.page, rect: model.translate(gesture.rect, gesture.dx, gesture.dy) }
      }
      this.selectionElement.hidden = !selection
      if (!selection) return
      this.slots[selection.page].element.appendChild(this.selectionElement)
      const { x, y, width, height } = selection.rect
      Object.assign(this.selectionElement.style, {
        left: `${x * this.scale}px`, top: `${y * this.scale}px`,
        width: `${width * this.scale}px`, height: `${height * this.scale}px`
      })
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
      const index = this.gesture.page
      this.gesture = null
      this.schedulePaint(index)
    }

    startText(index, point) {
      const page = this.slots[index].page
      const size = Math.round(19 / this.scale)
      const x = Math.max(0, Math.min(point[0], page.width - size * 2))
      const y = Math.max(0, Math.min(point[1], page.height - size * 1.25))
      const input = document.createElement('textarea')
      input.className = 'text-box'
      input.wrap = 'off'
      input.setAttribute('aria-label', text('text'))
      input.addEventListener('input', () => this.layoutText())
      input.addEventListener('blur', () => this.finishText(true))
      this.textBox = { page: index, x, y, size, color: this.palette[this.color], input }
      this.slots[index].element.appendChild(input)
      this.layoutText()
      this.updateHint()
      input.focus({ preventScroll: true })
    }

    layoutText() {
      if (!this.textBox) return
      const { page, x, y, size, color, input } = this.textBox
      const width = (this.slots[page].page.width - x) * this.scale
      const height = (this.slots[page].page.height - y) * this.scale
      Object.assign(input.style, {
        left: `${x * this.scale}px`, top: `${y * this.scale}px`,
        width: `${Math.min(width, 250)}px`, color, fontSize: `${size * this.scale}px`,
        fontFamily: model.fontFamily, height: 'auto'
      })
      input.style.height = `${Math.min(height, input.scrollHeight + 2)}px`
    }

    finishText(commit) {
      const box = this.textBox
      if (!box) return
      this.textBox = null
      const value = box.input.value
      box.input.remove()
      this.updateHint()
      if (!commit || !value.trim()) return
      const { x, y, size, color } = box
      const annotation = {
        id: crypto.randomUUID(), kind: 'text', text: value, x, y, size, color,
        bounds: model.textBounds(value, x, y, size)
      }
      this.addAction({ kind: 'add', page: box.page, annotation })
    }

    addAction(action) {
      const actions = [...this.history.actions.slice(0, this.history.cursor), action]
      this.history = { actions, cursor: actions.length }
      this.changed(action.page)
    }

    undo(direction) {
      const cursor = model.clamp(this.history.cursor + direction, 0, this.history.actions.length)
      if (cursor === this.history.cursor) return
      const action = this.history.actions[Math.min(cursor, this.history.cursor)]
      this.history = { ...this.history, cursor }
      this.clearSelection()
      this.cancelGesture()
      this.changed(action.page)
    }

    changed(page) {
      this.revision++
      this.stage(this.revision, this.history)
      if (this.slots[page].nearby) this.refresh(page)
      else this.releasePage(page)
      this.scheduleSave()
    }

    stage(revision, history) {
      const promise = this.call('stage', this.document.file.id, revision, history)
      promise.catch(() => {})
      this.staging = { revision, promise }
      return promise
    }

    scheduleSave() {
      clearTimeout(this.saveTimer)
      this.saveStatus.classList.remove('failed')
      this.saveStatus.textContent = text('saving')
      this.saveTimer = setTimeout(() => this.flush().catch(error => this.showSaveError(error)), 180)
    }

    async flush() {
      clearTimeout(this.saveTimer)
      if (this.saving) return await this.saving
      const documentModel = this.document
      this.saving = (async () => {
        while (this.savedRevision < this.revision) {
          const { history, revision } = this
          try {
            await this.staging.promise
          } catch (error) {
            if (revision !== this.revision) continue
            await this.stage(revision, history)
          }
          if (revision !== this.revision) continue
          const bytes = await documentModel.encode(history)
          if (revision !== this.revision) continue
          const result = await this.call('write', documentModel.file.id, revision, bytes)
          if (result.savedRevision < revision && revision === this.revision) throw new Error('WRITE_STALE')
          this.savedRevision = result.savedRevision
        }
        this.saveStatus.classList.remove('failed')
        this.saveStatus.textContent = text(this.savedRevision ? 'saved' : 'ready')
      })().finally(() => { this.saving = null })
      return await this.saving
    }

    showSaveError(error) {
      const label = error.code === 'SOURCE_CHANGED' ? 'sourceChanged' : 'saveFailed'
      this.saveStatus.classList.add('failed')
      this.saveStatus.textContent = text(label)
      this.report(error, label)
    }

    async saveManually() {
      if (this.closing) return
      this.finishText(true)
      this.setFocus('image')
      try {
        await this.flush()
      } catch (error) {
        this.showSaveError(error)
      }
    }

    async close() {
      if (this.closing) return false
      this.closing = true
      try {
        this.finishText(true)
        this.cancelGesture()
        if (this.closeWithRecovery !== this.revision) await this.flush()
        await this.call('close', this.document.file.id)
        this.observer.disconnect()
        this.clearSelection()
        const documentModel = this.document
        this.document = null
        this.slots = []
        this.holder.replaceChildren()
        await documentModel.dispose().catch(error => console.warn('[FastImage]', error))
        return true
      } catch (error) {
        this.showSaveError(error)
        if (this.savedRevision < this.revision && await this.staging.promise.then(() => true, () => false)) {
          this.closeWithRecovery = this.revision
          this.report(null, 'closeRecovery')
        }
        return false
      } finally {
        this.closing = false
      }
    }

    keydown(event) {
      if (!this.document || this.colorDialog.open || this.closing) return
      const key = event.key.toLowerCase()
      const ctrl = event.ctrlKey || event.metaKey
      if (ctrl && key === 'tab') {
        event.preventDefault()
        if (!this.textBox) this.cycleFocus(event.shiftKey ? -1 : 1)
        return
      }
      if (ctrl && key === 's') {
        event.preventDefault()
        this.saveManually()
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
        if (this.gesture) this.cancelGesture()
        else if (this.selection) this.clearSelection()
        else if (this.region === 'palette') this.setFocus('image')
        else this.back()
        return
      }
      if (ctrl || event.altKey) return
      if (key === 'delete' || key === 'backspace') {
        if (this.deleteSelection()) event.preventDefault()
        return
      }
      if (this.region === 'thickness' ||
        (!this.thicknessControl.hidden && document.activeElement === this.thicknessSlider)) {
        const sliderSteps = { a: -1, arrowleft: -1, d: 1, arrowright: 1 }
        if (!this.thicknessControl.hidden && Object.hasOwn(sliderSteps, key)) {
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
      const direction = directions[key]
      if (!direction) return
      event.preventDefault()
      const [dx, dy] = direction
      if (this.region === 'tools') {
        if (dx) this.chooseTool((this.tool + dx + tools.length) % tools.length)
      } else if (this.region === 'palette') {
        const col = model.clamp(this.color % 4 + dx, 0, 3)
        const row = model.clamp(Math.floor(this.color / 4) + dy, 0, 3)
        this.chooseColor(row * 4 + col)
      } else {
        this.viewport.scrollBy(dx * 45, dy * 45)
      }
    }

    wheel(event) {
      if (!this.document || this.colorDialog.open || !(event.ctrlKey || event.metaKey)) return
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
