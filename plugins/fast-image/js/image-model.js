(() => {
  const fontFamily = '"Noto Sans SC", "Microsoft YaHei", sans-serif'
  const strokeAngles = [0, 30, 45, 60, 75, 90]

  function parseColor(input) {
    const compact = input.replace(/\s/g, '').replaceAll('，', ',')
      .replaceAll('（', '(').replaceAll('）', ')').toLowerCase()
    if (/^#[0-9a-f]{6}$/.test(compact)) return compact
    if (/^#[0-9a-f]{3}$/.test(compact)) {
      return `#${Array.from(compact.slice(1), digit => digit.repeat(2)).join('')}`
    }
    const rgb = compact.startsWith('(') && compact.endsWith(')') ? compact.slice(1, -1) : compact
    if (!/^\d{1,3},\d{1,3},\d{1,3}$/.test(rgb)) return null
    const channels = rgb.split(',').map(Number)
    if (channels.some(channel => channel > 255)) return null
    return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`
  }

  function clamp(value, lower, upper) {
    return Math.min(upper, Math.max(lower, value))
  }

  function canvas(width, height) {
    const surface = document.createElement('canvas')
    surface.width = width
    surface.height = height
    return surface
  }

  function rectBetween(first, last) {
    const x = Math.floor(Math.min(first[0], last[0]))
    const y = Math.floor(Math.min(first[1], last[1]))
    return {
      x, y,
      width: Math.ceil(Math.max(first[0], last[0])) - x,
      height: Math.ceil(Math.max(first[1], last[1])) - y
    }
  }

  function translate(rect, dx, dy) {
    return { ...rect, x: rect.x + dx, y: rect.y + dy }
  }

  function intersects(first, second) {
    return first.x < second.x + second.width && first.x + first.width > second.x &&
      first.y < second.y + second.height && first.y + first.height > second.y
  }

  function contains(rect, point) {
    return point[0] >= rect.x && point[0] < rect.x + rect.width &&
      point[1] >= rect.y && point[1] < rect.y + rect.height
  }

  function union(rectangles) {
    const bounds = rectangles.reduce((area, rect) => ({
      left: Math.min(area.left, rect.x),
      top: Math.min(area.top, rect.y),
      right: Math.max(area.right, rect.x + rect.width),
      bottom: Math.max(area.bottom, rect.y + rect.height)
    }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity })
    return {
      x: bounds.left, y: bounds.top,
      width: bounds.right - bounds.left, height: bounds.bottom - bounds.top
    }
  }

  function snapLineEnd(start, end, { width, height }) {
    const [startX, startY] = start
    const deltaX = end[0] - startX
    const deltaY = end[1] - startY
    const angle = Math.atan2(Math.abs(deltaY), Math.abs(deltaX)) * 180 / Math.PI
    const snapped = strokeAngles.reduce((closest, candidate) =>
      Math.abs(angle - candidate) < Math.abs(angle - closest) ? candidate : closest)
    if (snapped === 0) return [end[0], startY]
    if (snapped === 90) return [startX, end[1]]

    const radians = snapped * Math.PI / 180
    const unitX = Math.cos(radians) * Math.sign(deltaX)
    const unitY = Math.sin(radians) * Math.sign(deltaY)
    const projectedLength = deltaX * unitX + deltaY * unitY
    const edgeX = unitX < 0 ? 0 : width
    const edgeY = unitY < 0 ? 0 : height
    const length = Math.min(projectedLength, (edgeX - startX) / unitX, (edgeY - startY) / unitY)
    return [startX + length * unitX, startY + length * unitY]
  }

  function strokeBounds(points, width) {
    const margin = width / 2
    return union(points.map(([x, y]) => ({ x: x - margin, y: y - margin, width, height: width })))
  }

  function textBounds(text, x, y, size) {
    const context = canvas(1, 1).getContext('2d')
    context.font = `${size}px ${fontFamily}`
    const lines = text.split('\n')
    return {
      x, y,
      width: Math.ceil(Math.max(1, ...lines.map(line => context.measureText(line).width))),
      height: lines.length * Math.ceil(size * 1.25)
    }
  }

  function drawAnnotation(context, annotation, page, dx = 0, dy = 0) {
    const offsetX = (annotation.dx || 0) + dx
    const offsetY = (annotation.dy || 0) + dy
    context.save()
    for (const mask of annotation.masks || []) {
      context.beginPath()
      context.rect(0, 0, page.width, page.height)
      context.rect(mask.x + offsetX, mask.y + offsetY, mask.width, mask.height)
      context.clip('evenodd')
    }
    context.translate(offsetX, offsetY)
    context.fillStyle = annotation.color
    context.strokeStyle = annotation.color
    if (annotation.kind === 'text') {
      context.font = `${annotation.size}px ${fontFamily}`
      context.textBaseline = 'top'
      const lineHeight = Math.ceil(annotation.size * 1.25)
      annotation.text.split('\n').forEach((line, index) => {
        context.fillText(line, annotation.x, annotation.y + index * lineHeight)
      })
    } else {
      context.globalAlpha = annotation.kind === 'highlighter' ? 0.35 : 1
      context.lineWidth = annotation.width
      context.lineCap = 'round'
      context.lineJoin = 'round'
      const [start, ...rest] = annotation.points
      context.beginPath()
      if (rest.length && rest.some(point => point[0] !== start[0] || point[1] !== start[1])) {
        context.moveTo(...start)
        for (const point of rest) context.lineTo(...point)
        context.stroke()
      } else {
        context.arc(...start, annotation.width / 2, 0, Math.PI * 2)
        context.fill()
      }
    }
    context.restore()
  }

  function annotationIntersects(annotation, page, rect) {
    const { bounds } = annotation
    if (!intersects(bounds, rect)) return false
    const left = Math.max(0, rect.x, Math.floor(bounds.x))
    const top = Math.max(0, rect.y, Math.floor(bounds.y))
    const right = Math.min(page.width, rect.x + rect.width, Math.ceil(bounds.x + bounds.width))
    const bottom = Math.min(page.height, rect.y + rect.height, Math.ceil(bounds.y + bounds.height))
    if (right <= left || bottom <= top) return false
    const width = right - left
    const height = bottom - top
    const context = canvas(width, height).getContext('2d', { willReadFrequently: true })
    context.translate(-left, -top)
    drawAnnotation(context, annotation, page)
    const { data } = context.getImageData(0, 0, width, height)
    for (let offset = 3; offset < data.length; offset += 4) {
      if (data[offset]) return true
    }
    return false
  }

  function drawPage(context, model, page, preview) {
    context.clearRect(0, 0, page.width, page.height)
    context.drawImage(model.base, 0, 0)
    for (const annotation of model.annotations) {
      const moving = preview?.ids?.includes(annotation.id)
      drawAnnotation(context, annotation, page, moving ? preview.dx : 0, moving ? preview.dy : 0)
    }
  }

  function capturePixels(model, page, rect) {
    const tile = canvas(rect.width, rect.height)
    const context = tile.getContext('2d')
    context.translate(-rect.x, -rect.y)
    context.drawImage(model.base, 0, 0)
    for (const annotation of model.annotations) {
      if (intersects(annotation.bounds, rect)) drawAnnotation(context, annotation, page)
    }
    return tile
  }

  function clearRect(context, rect, format) {
    context.clearRect(rect.x, rect.y, rect.width, rect.height)
    if (format !== 'png') {
      context.fillStyle = '#ffffff'
      context.fillRect(rect.x, rect.y, rect.width, rect.height)
    }
  }

  function movePixels(context, tile, source, dx, dy, format) {
    const target = translate(source, dx, dy)
    clearRect(context, source, format)
    context.clearRect(target.x, target.y, target.width, target.height)
    context.drawImage(tile, target.x, target.y)
    return target
  }

  function replay(base, page, actions, format) {
    const model = { base, annotations: [], flattened: false }
    for (const action of actions) {
      if (action.kind === 'add') {
        model.annotations.push({ ...action.annotation, masks: [] })
      } else if (action.kind === 'move-annotations') {
        for (const annotation of model.annotations) {
          if (!action.ids.includes(annotation.id)) continue
          annotation.dx = (annotation.dx || 0) + action.dx
          annotation.dy = (annotation.dy || 0) + action.dy
          annotation.bounds = translate(annotation.bounds, action.dx, action.dy)
        }
      } else if (action.kind === 'delete-annotations') {
        const removed = new Set(Array.isArray(action.ids) ? action.ids : [])
        model.annotations = model.annotations.filter(annotation => !removed.has(annotation.id))
      } else if (action.kind === 'delete-pixels') {
        if (!action.rect) continue
        if (!model.flattened) {
          model.base = canvas(page.width, page.height)
          model.base.getContext('2d').drawImage(base, 0, 0)
          model.flattened = true
        }
        clearRect(model.base.getContext('2d'), action.rect, format)
        for (const annotation of model.annotations) {
          if (intersects(action.rect, annotation.bounds)) {
            annotation.masks.push(translate(action.rect, -(annotation.dx || 0), -(annotation.dy || 0)))
          }
        }
      } else if (action.kind === 'move-pixels') {
        const tile = capturePixels(model, page, action.rect)
        if (!model.flattened) {
          model.base = canvas(page.width, page.height)
          model.base.getContext('2d').drawImage(base, 0, 0)
          model.flattened = true
        }
        const target = movePixels(model.base.getContext('2d'), tile, action.rect, action.dx, action.dy, format)
        for (const annotation of model.annotations) {
          const masks = [action.rect, target].filter(rect => intersects(rect, annotation.bounds))
          for (const mask of masks) {
            annotation.masks.push(translate(mask, -(annotation.dx || 0), -(annotation.dy || 0)))
          }
        }
      }
    }
    return model
  }

  async function encodeCanvas(surface, type = 'image/png') {
    const blob = await new Promise(resolve => surface.toBlob(resolve, type, 0.95))
    if (!blob || blob.type !== type) throw new Error('ENCODE_FAILED')
    return new Uint8Array(await blob.arrayBuffer())
  }

  class ImageDocument {
    constructor(file) {
      this.file = file
      this.pages = []
    }

    async load(getAssets) {
      if (this.file.format !== 'pdf') {
        const type = `image/${this.file.format}`
        const url = URL.createObjectURL(new Blob([this.file.bytes], { type }))
        try {
          const image = new Image()
          image.src = url
          await image.decode()
          this.pages = [{ width: image.naturalWidth, height: image.naturalHeight, image }]
        } finally {
          URL.revokeObjectURL(url)
        }
        return
      }

      this.assets = await getAssets()
      const pdfjs = await import(this.assets.engine)
      pdfjs.GlobalWorkerOptions.workerSrc = this.assets.worker
      this.loadingTask = pdfjs.getDocument({
        data: new Uint8Array(this.file.bytes),
        cMapUrl: this.assets.cmaps,
        iccUrl: this.assets.iccs,
        standardFontDataUrl: this.assets.fonts,
        wasmUrl: this.assets.wasm,
        isEvalSupported: false
      })
      const pdf = await this.loadingTask.promise
      for (let index = 1; index <= pdf.numPages; index++) {
        const source = await pdf.getPage(index)
        const size = source.getViewport({ scale: 1 })
        const scale = Math.min(2, 4096 / Math.max(size.width, size.height))
        const viewport = source.getViewport({ scale })
        this.pages.push({
          source, viewport,
          width: Math.ceil(viewport.width), height: Math.ceil(viewport.height)
        })
      }
    }

    async rasterize(index, cache = true) {
      const page = this.pages[index]
      if (page.base) return await page.base
      const surface = canvas(page.width, page.height)
      const context = surface.getContext('2d')
      if (!page.source) {
        context.drawImage(page.image, 0, 0)
        page.base = Promise.resolve(surface)
        return surface
      }
      const rendering = page.source.render({ canvasContext: context, viewport: page.viewport }).promise.then(() => surface)
      if (cache) page.base = rendering
      try {
        return await rendering
      } catch (error) {
        if (page.base === rendering) page.base = null
        throw error
      }
    }

    release(index) {
      if (this.pages[index].source) this.pages[index].base = null
    }

    async model(index, history) {
      const actions = history.actions.slice(0, history.cursor).filter(action => action.page === index)
      return replay(await this.rasterize(index), this.pages[index], actions, this.file.format)
    }

    async encode(history) {
      if (!history.cursor) return new Uint8Array(this.file.bytes)
      if (this.file.format !== 'pdf') {
        const page = this.pages[0]
        const surface = canvas(page.width, page.height)
        drawPage(surface.getContext('2d'), await this.model(0, history), page)
        return await encodeCanvas(surface, `image/${this.file.format}`)
      }

      const { PDFDocument, PDFName, degrees } = require(this.assets.pdfLib)
      const pdf = await PDFDocument.load(new Uint8Array(this.file.bytes), { updateMetadata: false })
      const actionsByPage = new Map()
      for (const action of history.actions.slice(0, history.cursor)) {
        if (!actionsByPage.has(action.page)) actionsByPage.set(action.page, [])
        actionsByPage.get(action.page).push(action)
      }
      for (const [index, actions] of actionsByPage) {
        const page = this.pages[index]
        const base = actions.some(action => action.kind === 'move-pixels' || action.kind === 'delete-pixels')
          ? await this.rasterize(index, false)
          : null
        const model = replay(base, page, actions, this.file.format)
        const surface = canvas(page.width, page.height)
        const context = surface.getContext('2d')
        const target = pdf.getPage(index)
        if (model.flattened) {
          drawPage(context, model, page)
          target.node.delete(PDFName.of('Contents'))
          target.node.delete(PDFName.of('Annots'))
          target.node.normalized = false
        } else {
          for (const annotation of model.annotations) drawAnnotation(context, annotation, page)
        }
        const pdfImage = await pdf.embedPng(await encodeCanvas(surface))
        const viewport = page.viewport
        const [left, bottom] = viewport.convertToPdfPoint(0, viewport.height)
        const [rightX, rightY] = viewport.convertToPdfPoint(viewport.width, viewport.height)
        const [topX, topY] = viewport.convertToPdfPoint(0, 0)
        target.drawImage(pdfImage, {
          x: left,
          y: bottom,
          width: Math.hypot(rightX - left, rightY - bottom),
          height: Math.hypot(topX - left, topY - bottom),
          rotate: degrees(Math.atan2(rightY - bottom, rightX - left) * 180 / Math.PI)
        })
      }
      return await pdf.save({ updateFieldAppearances: false })
    }

    async dispose() {
      if (this.loadingTask) await this.loadingTask.destroy()
    }
  }

  window.FastImageModel = {
    ImageDocument, fontFamily, parseColor, clamp, rectBetween, translate,
    contains, union, snapLineEnd, strokeBounds, textBounds, drawAnnotation, annotationIntersects,
    drawPage, capturePixels, movePixels
  }
})()
