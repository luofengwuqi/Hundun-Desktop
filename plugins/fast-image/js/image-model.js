(() => {
  const { promisify } = require('node:util')
  const deflate = promisify(require('node:zlib').deflate)
  const rasterCacheLimit = 64 * 1024 * 1024
  const rasterCachePages = 64
  const fontFamily = '"Noto Sans SC", "Microsoft YaHei", sans-serif'
  const strokeAngles = [0, 30, 45, 60, 75, 90]
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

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

  function scaleRect(rect, from, to, factor) {
    return {
      x: to.x + (rect.x - from.x) * factor,
      y: to.y + (rect.y - from.y) * factor,
      width: rect.width * factor,
      height: rect.height * factor
    }
  }

  function rectCenter(rect) {
    return [rect.x + rect.width / 2, rect.y + rect.height / 2]
  }

  function rectCentered(center, width, height) {
    return { x: center[0] - width / 2, y: center[1] - height / 2, width, height }
  }

  function rotatePoint(point, center, degrees) {
    if (!degrees) return [point[0], point[1]]
    const radians = degrees * Math.PI / 180
    const cosine = Math.cos(radians)
    const sine = Math.sin(radians)
    const x = point[0] - center[0]
    const y = point[1] - center[1]
    return [center[0] + x * cosine - y * sine, center[1] + x * sine + y * cosine]
  }

  function rectCorners(rect) {
    return [
      [rect.x, rect.y],
      [rect.x + rect.width, rect.y],
      [rect.x + rect.width, rect.y + rect.height],
      [rect.x, rect.y + rect.height]
    ]
  }

  function rotatedRectAABB(rect, degrees) {
    const center = rectCenter(rect)
    const corners = rectCorners(rect).map(point => rotatePoint(point, center, degrees))
    const xs = corners.map(point => point[0])
    const ys = corners.map(point => point[1])
    return {
      x: Math.min(...xs), y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys)
    }
  }

  function intersectRect(first, second) {
    const left = Math.max(first.x, second.x)
    const top = Math.max(first.y, second.y)
    const right = Math.min(first.x + first.width, second.x + second.width)
    const bottom = Math.min(first.y + first.height, second.y + second.height)
    if (right <= left || bottom <= top) return null
    return { x: left, y: top, width: right - left, height: bottom - top }
  }

  function scaleSelection(rect, corner, point, page) {
    const left = corner.includes('w')
    const top = corner.includes('n')
    const anchorX = left ? rect.x + rect.width : rect.x
    const anchorY = top ? rect.y + rect.height : rect.y
    const dx = left ? -rect.width : rect.width
    const dy = top ? -rect.height : rect.height
    const maximum = Math.min(
      (left ? anchorX : page.width - anchorX) / rect.width,
      (top ? anchorY : page.height - anchorY) / rect.height
    )
    const minimum = Math.min(1, 2 / Math.min(rect.width, rect.height))
    const projected = ((point[0] - anchorX) * dx + (point[1] - anchorY) * dy) / (dx * dx + dy * dy)
    const factor = clamp(projected, minimum, Math.max(1, maximum))
    const width = rect.width * factor
    const height = rect.height * factor
    return { factor, target: { x: left ? anchorX - width : anchorX, y: top ? anchorY - height : anchorY, width, height } }
  }

  function scaleRotatedSelection(rect, corner, point, page, rotation) {
    if (!rotation) return { ...scaleSelection(rect, corner, point, page), localTarget: null, rotation: 0 }
    const left = corner.includes('w')
    const top = corner.includes('n')
    const pivot = rectCenter(rect)
    const anchor = [left ? rect.x + rect.width : rect.x, top ? rect.y + rect.height : rect.y]
    const localPoint = rotatePoint(point, pivot, -rotation)
    const dx = left ? -rect.width : rect.width
    const dy = top ? -rect.height : rect.height
    const projected = ((localPoint[0] - anchor[0]) * dx + (localPoint[1] - anchor[1]) * dy) / (dx * dx + dy * dy)
    const minimum = Math.min(1, 2 / Math.min(rect.width, rect.height))
    const requested = Math.max(projected, minimum, 0.01)
    const candidate = factor => {
      const width = rect.width * factor
      const height = rect.height * factor
      const localTarget = {
        x: left ? anchor[0] - width : anchor[0],
        y: top ? anchor[1] - height : anchor[1],
        width, height
      }
      const localCenter = rectCenter(localTarget)
      const visualCenter = rotatePoint(localCenter, pivot, rotation)
      const target = rectCentered(visualCenter, width, height)
      const corners = rectCorners(target).map(point => rotatePoint(point, visualCenter, rotation))
      const fits = corners.every(([x, y]) =>
        x >= -0.001 && y >= -0.001 && x <= page.width + 0.001 && y <= page.height + 0.001)
      return { target, localTarget, visualCenter, fits }
    }
    let factor = requested
    let result = candidate(factor)
    if (!result.fits) {
      let low = 0.01
      let high = factor
      for (let step = 0; step < 32; step++) {
        const middle = (low + high) / 2
        if (candidate(middle).fits) low = middle
        else high = middle
      }
      factor = Math.max(0.01, low)
      result = candidate(factor)
    }
    return { factor, target: result.target, localTarget: result.localTarget, center: pivot, rotation }
  }

  function pixelRotationTarget(rect, angle, pageWidth, pageHeight) {
    const degrees = ((Number(angle) || 0) % 360 + 360) % 360
    const radians = degrees * Math.PI / 180
    const width = Math.max(1, Math.ceil(
      Math.abs(rect.width * Math.cos(radians)) + Math.abs(rect.height * Math.sin(radians)) - 1e-6))
    const height = Math.max(1, Math.ceil(
      Math.abs(rect.width * Math.sin(radians)) + Math.abs(rect.height * Math.cos(radians)) - 1e-6))
    const center = rectCenter(rect)
    const fullTarget = rectCentered(center, width, height)
    const clip = { x: 0, y: 0, width: pageWidth, height: pageHeight }
    const target = intersectRect(fullTarget, clip)
    return { angle: degrees, fullTarget, rotatedWidth: width, rotatedHeight: height, target }
  }

  function rotateCanvas(source, angle) {
    const degrees = ((Number(angle) || 0) % 360 + 360) % 360
    const radians = degrees * Math.PI / 180
    const width = Math.max(1, Math.ceil(
      Math.abs(source.width * Math.cos(radians)) + Math.abs(source.height * Math.sin(radians)) - 1e-6))
    const height = Math.max(1, Math.ceil(
      Math.abs(source.width * Math.sin(radians)) + Math.abs(source.height * Math.cos(radians)) - 1e-6))
    const surface = canvas(width, height)
    const context = surface.getContext('2d')
    context.translate(width / 2, height / 2)
    context.rotate(radians)
    context.drawImage(source, -source.width / 2, -source.height / 2, source.width, source.height)
    return surface
  }

  function resizeLimit({ width, height }) {
    const a4 = Math.round(width * 297 / 210)
    return height < a4 ? a4 : height * 2
  }

  function pageLayout(pages, history) {
    const layout = pages.map(page => ({ width: page.width, height: page.height, deleted: false }))
    for (const action of history.actions.slice(0, history.cursor)) {
      const page = layout[action.page]
      if (!page) continue
      if (action.kind === 'resize-page') page.height = action.height
      if (action.kind === 'delete-page') page.deleted = true
    }
    return layout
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

  function wrappedLines(value, width, context) {
    return value.split('\n').flatMap(paragraph => {
      const lines = []
      let line = ''
      for (const fragment of paragraph.match(/\s+|\S+/gu) || []) {
        if (context.measureText(line + fragment).width <= width) {
          line += fragment
          continue
        }
        if (line) lines.push(line)
        line = ''
        for (const { segment } of graphemes.segment(fragment)) {
          if (line && context.measureText(line + segment).width > width) {
            lines.push(line)
            line = ''
          }
          line += segment
        }
      }
      lines.push(line)
      return lines
    })
  }

  function maskPoints(mask) {
    return mask.points ? mask.points : rectCorners(mask)
  }

  function pointMask(points) {
    return { points: points.map(([x, y]) => [x, y]) }
  }

  function translateMask(mask, dx, dy) {
    if (mask.points) return pointMask(mask.points.map(([x, y]) => [x + dx, y + dy]))
    return translate(mask, dx, dy)
  }

  function scaleMask(mask, oldCenter, newCenter, factor) {
    return pointMask(maskPoints(mask).map(([x, y]) => [
      newCenter[0] + (x - oldCenter[0]) * factor,
      newCenter[1] + (y - oldCenter[1]) * factor
    ]))
  }

  function bakeAnnotation(annotation) {
    const dx = annotation.dx || 0
    const dy = annotation.dy || 0
    const baked = {
      ...annotation,
      dx: 0,
      dy: 0,
      masks: (annotation.masks || []).map(mask => translateMask(mask, dx, dy))
    }
    if (annotation.kind === 'text') {
      baked.x = (annotation.x || 0) + dx
      baked.y = (annotation.y || 0) + dy
      baked.box = translate(annotation.box || annotation.bounds, dx, dy)
    } else if (annotation.kind === 'image') {
      baked.box = translate(annotation.box || annotation.bounds, dx, dy)
    } else {
      baked.points = annotation.points.map(([x, y]) => [x + dx, y + dy])
    }
    return baked
  }

  function scaleAnnotation(annotation, action) {
    const { rect, target, factor } = action
    const rotation = action.rotation || 0
    const pivot = action.pivot || rectCenter(rect)
    const source = action.localTarget || target
    const baked = bakeAnnotation(annotation)
    const oldCenter = rectCenter(baked.bounds)
    const localCenter = rotatePoint(oldCenter, pivot, -rotation)
    const mappedLocal = [
      source.x + (localCenter[0] - rect.x) * factor,
      source.y + (localCenter[1] - rect.y) * factor
    ]
    const newCenter = rotatePoint(mappedLocal, pivot, rotation)
    const newBounds = rectCentered(newCenter, baked.bounds.width * factor, baked.bounds.height * factor)
    const scaled = {
      ...baked,
      bounds: newBounds,
      masks: (baked.masks || []).map(mask => scaleMask(mask, oldCenter, newCenter, factor))
    }
    if (baked.kind === 'text') {
      scaled.x = newBounds.x
      scaled.y = newBounds.y
      scaled.box = { ...newBounds }
      scaled.size *= factor
    } else if (baked.kind === 'image') {
      scaled.box = { ...newBounds }
    } else {
      scaled.points = baked.points.map(([x, y]) => [
        newCenter[0] + (x - oldCenter[0]) * factor,
        newCenter[1] + (y - oldCenter[1]) * factor
      ])
      scaled.width *= factor
    }
    return scaled
  }

  function rotateAnnotation(annotation, center, angle) {
    if (!angle) return annotation
    const baked = bakeAnnotation(annotation)
    const oldCenter = rectCenter(baked.bounds)
    const newCenter = rotatePoint(oldCenter, center, angle)
    const dx = newCenter[0] - oldCenter[0]
    const dy = newCenter[1] - oldCenter[1]
    const rotated = {
      ...baked,
      bounds: translate(baked.bounds, dx, dy),
      masks: (baked.masks || []).map(mask => translateMask(mask, dx, dy)),
      rotation: (baked.rotation || 0) + angle
    }
    if (baked.kind === 'text') {
      rotated.box = translate(baked.box || baked.bounds, dx, dy)
      rotated.x = rotated.box.x
      rotated.y = rotated.box.y
    } else if (baked.kind === 'image') {
      rotated.box = translate(baked.box || baked.bounds, dx, dy)
    } else {
      rotated.points = baked.points.map(([x, y]) => [x + dx, y + dy])
    }
    return rotated
  }

  function setAnnotationRotation(annotation, rotation) {
    return { ...bakeAnnotation(annotation), rotation }
  }

  function annotationVisualBounds(annotation) {
    const rotation = annotation.rotation || 0
    return rotation ? rotatedRectAABB(annotation.bounds, rotation) : annotation.bounds
  }

  function selectionContains(selection, point) {
    if (!selection) return false
    const center = rectCenter(selection.rect)
    const local = rotatePoint(point, center, -(selection.rotation || 0))
    return contains(selection.rect, local)
  }

  function drawMasks(context, annotation, page) {
    const masks = annotation.masks || []
    if (!masks.length) return
    context.beginPath()
    context.rect(-page.width * 4, -page.height * 4, page.width * 8, page.height * 8)
    for (const mask of masks) {
      if (mask.points) {
        const [first, ...rest] = mask.points
        if (!first) continue
        context.moveTo(...first)
        for (const point of rest) context.lineTo(...point)
        context.closePath()
      } else {
        context.rect(mask.x, mask.y, mask.width, mask.height)
      }
    }
    context.clip('evenodd')
  }

  function drawAnnotation(context, annotation, page, dx = 0, dy = 0, images = null) {
    const offsetX = (annotation.dx || 0) + dx
    const offsetY = (annotation.dy || 0) + dy
    context.save()
    context.translate(offsetX, offsetY)
    const rotation = annotation.rotation || 0
    if (rotation) {
      const center = rectCenter(annotation.bounds)
      const pivot = [center[0] - (annotation.dx || 0), center[1] - (annotation.dy || 0)]
      context.translate(pivot[0], pivot[1])
      context.rotate(rotation * Math.PI / 180)
      context.translate(-pivot[0], -pivot[1])
    }
    drawMasks(context, annotation, page)
    context.fillStyle = annotation.color || '#000000'
    context.strokeStyle = annotation.color || '#000000'
    if (annotation.kind === 'image') {
      const image = images?.get?.(annotation.assetId)
      if (image) {
        const box = annotation.box || annotation.bounds
        context.drawImage(image, box.x, box.y, box.width, box.height)
      }
    } else if (annotation.kind === 'text') {
      context.font = `${annotation.size}px ${fontFamily}`
      context.textBaseline = 'top'
      const { box } = annotation
      if (box) {
        context.beginPath()
        context.rect(box.x, box.y, box.width, box.height)
        context.clip()
      }
      const lineHeight = box ? annotation.size * 1.25 : Math.ceil(annotation.size * 1.25)
      const lines = box ? wrappedLines(annotation.text, box.width, context) : annotation.text.split('\n')
      lines.forEach((line, index) => {
        if (box && index * lineHeight >= box.height) return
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

  function annotationIntersects(annotation, page, rect, images = null) {
    const bounds = annotationVisualBounds(annotation)
    if (!intersects(bounds, rect)) return false
    if (annotation.kind === 'image') return true
    const left = Math.max(0, rect.x, Math.floor(bounds.x))
    const top = Math.max(0, rect.y, Math.floor(bounds.y))
    const right = Math.min(page.width, rect.x + rect.width, Math.ceil(bounds.x + bounds.width))
    const bottom = Math.min(page.height, rect.y + rect.height, Math.ceil(bounds.y + bounds.height))
    if (right <= left || bottom <= top) return false
    const width = right - left
    const height = bottom - top
    const context = canvas(width, height).getContext('2d', { willReadFrequently: true })
    context.translate(-left, -top)
    drawAnnotation(context, annotation, page, 0, 0, images)
    const { data } = context.getImageData(0, 0, width, height)
    for (let offset = 3; offset < data.length; offset += 4) {
      if (data[offset]) return true
    }
    return false
  }

  function orderEntries(entries) {
    const images = []
    const others = []
    for (const entry of entries) {
      if (entry.annotation.kind === 'image') images.push(entry)
      else others.push(entry)
    }
    images.sort((first, second) => (first.annotation.z ?? 0) - (second.annotation.z ?? 0))
    return [...images, ...others]
  }

  function orderedAnnotations(annotations) {
    return orderEntries(annotations.map(annotation => ({ annotation, dx: 0, dy: 0 })))
      .map(entry => entry.annotation)
  }

  function drawPage(context, model, page, preview) {
    context.clearRect(0, 0, page.width, page.height)
    if (model.base) {
      context.drawImage(model.base, 0, 0)
      if (page.height > model.base.height) {
        context.fillStyle = '#ffffff'
        context.fillRect(0, model.base.height, page.width, page.height - model.base.height)
      }
    }
    const hidden = new Set()
    if (preview?.hiddenId) hidden.add(preview.hiddenId)
    for (const id of preview?.hiddenIds || []) hidden.add(id)
    const ids = new Set(preview?.ids || [])
    const entries = []
    for (const annotation of model.annotations) {
      if (hidden.has(annotation.id)) continue
      let item = annotation
      let dx = 0
      let dy = 0
      if (ids.has(annotation.id)) {
        if (preview?.target) item = scaleAnnotation(item, preview)
        else if (!preview?.rotate) {
          dx = preview?.dx || 0
          dy = preview?.dy || 0
        }
        if (preview?.rotate) item = rotateAnnotation(item, preview.rotate.center, preview.rotate.angle)
      }
      entries.push({ annotation: item, dx, dy })
    }
    for (const annotation of preview?.imported || []) {
      let item = annotation
      if (preview?.target) item = scaleAnnotation(item, preview)
      if (preview?.rotate) item = rotateAnnotation(item, preview.rotate.center, preview.rotate.angle)
      if (item.kind === 'image') item = { ...item, z: Number.MAX_SAFE_INTEGER }
      entries.push({ annotation: item, dx: 0, dy: 0 })
    }
    for (const entry of orderEntries(entries)) {
      drawAnnotation(context, entry.annotation, page, entry.dx, entry.dy, model.images)
    }
  }

  function capturePixels(model, page, rect) {
    const tile = canvas(Math.ceil(rect.width), Math.ceil(rect.height))
    const context = tile.getContext('2d')
    context.scale(tile.width / rect.width, tile.height / rect.height)
    context.translate(-rect.x, -rect.y)
    context.drawImage(model.base, 0, 0)
    for (const annotation of orderedAnnotations(model.annotations)) {
      if (intersects(annotationVisualBounds(annotation), rect)) {
        drawAnnotation(context, annotation, page, 0, 0, model.images)
      }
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
    placePixels(context, tile, source, target, format)
    return target
  }

  function placePixels(context, tile, source, target, format) {
    clearRect(context, source, format)
    context.clearRect(target.x, target.y, target.width, target.height)
    context.drawImage(tile, target.x, target.y, target.width, target.height)
  }

  function actionPages(action) {
    const pages = []
    for (const key of ['page', 'toPage', 'fromPage']) {
      if (Number.isInteger(action[key])) pages.push(action[key])
    }
    return pages
  }

  function linkedPages(actions, start) {
    const edges = new Map()
    const link = (first, second) => {
      if (!Number.isInteger(first) || !Number.isInteger(second) || first === second) return
      if (!edges.has(first)) edges.set(first, new Set())
      if (!edges.has(second)) edges.set(second, new Set())
      edges.get(first).add(second)
      edges.get(second).add(first)
    }
    for (const action of actions) {
      const pages = actionPages(action)
      for (let index = 1; index < pages.length; index++) link(pages[0], pages[index])
    }
    const seen = new Set([start])
    const queue = [start]
    while (queue.length) {
      for (const next of edges.get(queue.shift()) || []) {
        if (seen.has(next)) continue
        seen.add(next)
        queue.push(next)
      }
    }
    return seen
  }

  function makeMutable(model, page) {
    if (model.flattened) return
    const height = model.height
    const surface = canvas(page.width, height)
    const context = surface.getContext('2d')
    if (model.base) context.drawImage(model.base, 0, 0)
    if (height > page.height) {
      context.fillStyle = '#ffffff'
      context.fillRect(0, page.height, page.width, height - page.height)
    }
    model.base = surface
    model.flattened = true
  }

  function addMask(annotation, rect) {
    const offsetX = annotation.dx || 0
    const offsetY = annotation.dy || 0
    const rotation = annotation.rotation || 0
    if (!rotation) {
      annotation.masks.push(translate(rect, -offsetX, -offsetY))
      return
    }
    const boundsCenter = rectCenter(annotation.bounds)
    const localCenter = [boundsCenter[0] - offsetX, boundsCenter[1] - offsetY]
    const points = rectCorners(rect).map(([x, y]) =>
      rotatePoint([x - offsetX, y - offsetY], localCenter, -rotation))
    annotation.masks.push(pointMask(points))
  }

  function nextImageZ(model) {
    let top = 0
    for (const annotation of model.annotations) {
      if (annotation.kind === 'image' && Number.isFinite(annotation.z)) top = Math.max(top, annotation.z)
    }
    return top + 1
  }

  function appendAnnotation(model, annotation) {
    const item = {
      ...annotation,
      masks: (annotation.masks || []).map(mask => mask.points
        ? pointMask(mask.points)
        : { ...mask })
    }
    if (item.kind === 'image' && !Number.isFinite(item.z)) item.z = nextImageZ(model)
    model.annotations.push(item)
  }

  function replayHistory(pages, actions, format, bases = new Map(), images = new Map()) {
    const indices = new Set(bases.keys())
    for (const action of actions) {
      for (const index of actionPages(action)) {
        if (pages[index]) indices.add(index)
      }
    }
    const models = new Map()
    for (const index of indices) {
      const page = pages[index]
      const height = actions.reduce((largest, action) =>
        action.page === index && action.kind === 'resize-page' ? Math.max(largest, action.height) : largest, page.height)
      models.set(index, {
        base: bases.get(index) || null,
        annotations: [],
        flattened: false,
        height,
        images
      })
    }
    for (const action of actions) {
      if (action.kind !== 'resize-page') continue
      const model = models.get(action.page)
      if (model) makeMutable(model, pages[action.page])
    }
    for (const action of actions) {
      if (action.kind === 'add') {
        const model = models.get(action.page)
        if (model) appendAnnotation(model, action.annotation)
      } else if (action.kind === 'add-images') {
        const model = models.get(action.page)
        if (!model) continue
        for (const annotation of action.annotations || []) appendAnnotation(model, annotation)
      } else if (action.kind === 'edit-text') {
        const model = models.get(action.page)
        if (!model) continue
        const crossPage = Number.isInteger(action.fromPage) && action.fromPage !== action.page
        if (crossPage) {
          const source = models.get(action.fromPage)
          if (source) source.annotations = source.annotations.filter(annotation => annotation.id !== action.annotation.id)
        }
        const updated = { ...action.annotation, masks: (action.annotation.masks || []).slice() }
        const index = model.annotations.findIndex(annotation => annotation.id === action.annotation.id)
        if (index >= 0) model.annotations[index] = updated
        else if (crossPage) model.annotations.push(updated)
      } else if (action.kind === 'scale-annotations') {
        const model = models.get(action.page)
        if (!model) continue
        model.annotations = model.annotations.map(annotation =>
          action.ids.includes(annotation.id) ? scaleAnnotation(annotation, action) : annotation)
      } else if (action.kind === 'rotate-annotations') {
        const model = models.get(action.page)
        if (!model) continue
        model.annotations = model.annotations.map(annotation =>
          action.ids.includes(annotation.id)
            ? rotateAnnotation(annotation, action.center, action.angle)
            : annotation)
      } else if (action.kind === 'set-rotation') {
        const model = models.get(action.page)
        if (!model) continue
        model.annotations = model.annotations.map(annotation =>
          action.ids.includes(annotation.id)
            ? setAnnotationRotation(annotation, action.rotation)
            : annotation)
      } else if (action.kind === 'reorder-image') {
        const model = models.get(action.page)
        if (!model) continue
        const images = model.annotations
          .filter(annotation => annotation.kind === 'image')
          .sort((first, second) => (first.z ?? 0) - (second.z ?? 0))
        const position = images.findIndex(annotation => annotation.id === action.id)
        const next = position + action.direction
        if (position >= 0 && next >= 0 && next < images.length) {
          const z = images[position].z
          images[position].z = images[next].z
          images[next].z = z
        }
      } else if (action.kind === 'move-annotations') {
        if (Number.isInteger(action.toPage) && action.toPage !== action.page) {
          const source = models.get(action.page)
          const target = models.get(action.toPage)
          if (!source || !target) continue
          const moving = []
          source.annotations = source.annotations.filter(annotation => {
            if (!action.ids.includes(annotation.id)) return true
            moving.push(annotation)
            return false
          })
          const transform = { rect: action.rect, target: action.target, factor: action.factor ?? 1 }
          const moved = moving.map(annotation => scaleAnnotation(annotation, transform))
          for (const annotation of moved.filter(item => item.kind !== 'image')) target.annotations.push(annotation)
          for (const annotation of moved
            .filter(item => item.kind === 'image')
            .sort((first, second) => (first.z ?? 0) - (second.z ?? 0))) {
            annotation.z = nextImageZ(target)
            target.annotations.push(annotation)
          }
        } else {
          const model = models.get(action.page)
          if (!model) continue
          for (const annotation of model.annotations) {
            if (!action.ids.includes(annotation.id)) continue
            annotation.dx = (annotation.dx || 0) + action.dx
            annotation.dy = (annotation.dy || 0) + action.dy
            annotation.bounds = translate(annotation.bounds, action.dx, action.dy)
          }
        }
      } else if (action.kind === 'delete-annotations') {
        const model = models.get(action.page)
        if (!model) continue
        const removed = new Set(Array.isArray(action.ids) ? action.ids : [])
        model.annotations = model.annotations.filter(annotation => !removed.has(annotation.id))
      } else if (action.kind === 'delete-pixels') {
        const model = models.get(action.page)
        if (!model || !action.rect) continue
        makeMutable(model, pages[action.page])
        clearRect(model.base.getContext('2d'), action.rect, format)
        for (const annotation of model.annotations) {
          if (intersects(action.rect, annotationVisualBounds(annotation))) addMask(annotation, action.rect)
        }
      } else if (action.kind === 'rotate-pixels') {
        const model = models.get(action.page)
        if (!model || !action.rect) continue
        const page = pages[action.page]
        const tile = capturePixels(model, { width: page.width, height: model.height }, action.rect)
        const rotated = rotateCanvas(tile, action.angle)
        const geometry = pixelRotationTarget(action.rect, action.angle, page.width, model.height)
        const target = action.target || geometry.target
        makeMutable(model, page)
        const context = model.base.getContext('2d')
        clearRect(context, action.rect, format)
        if (!target) continue
        clearRect(context, target, format)
        for (const annotation of model.annotations) {
          if (intersects(annotationVisualBounds(annotation), action.rect)) addMask(annotation, action.rect)
          if (intersects(annotationVisualBounds(annotation), target)) addMask(annotation, target)
        }
        context.save()
        context.beginPath()
        context.rect(target.x, target.y, target.width, target.height)
        context.clip()
        context.drawImage(rotated, geometry.fullTarget.x, geometry.fullTarget.y)
        context.restore()
      } else if (action.kind === 'move-pixels' || action.kind === 'scale-pixels') {
        const crossPage = action.kind === 'move-pixels' && Number.isInteger(action.toPage) && action.toPage !== action.page
        if (crossPage) {
          const source = models.get(action.page)
          const target = models.get(action.toPage)
          if (!source || !target) continue
          const sourcePage = pages[action.page]
          const targetPage = pages[action.toPage]
          const tile = capturePixels(source, { width: sourcePage.width, height: source.height }, action.rect)
          makeMutable(source, sourcePage)
          clearRect(source.base.getContext('2d'), action.rect, format)
          for (const annotation of source.annotations) {
            if (intersects(action.rect, annotationVisualBounds(annotation))) addMask(annotation, action.rect)
          }
          makeMutable(target, targetPage)
          const context = target.base.getContext('2d')
          const targetRect = action.target
          context.clearRect(targetRect.x, targetRect.y, targetRect.width, targetRect.height)
          context.drawImage(tile, targetRect.x, targetRect.y, targetRect.width, targetRect.height)
          for (const annotation of target.annotations) {
            if (intersects(targetRect, annotationVisualBounds(annotation))) addMask(annotation, targetRect)
          }
          continue
        }
        const model = models.get(action.page)
        if (!model) continue
        const page = pages[action.page]
        const tile = capturePixels(model, { width: page.width, height: model.height }, action.rect)
        makeMutable(model, page)
        const target = action.target || translate(action.rect, action.dx, action.dy)
        placePixels(model.base.getContext('2d'), tile, action.rect, target, format)
        for (const annotation of model.annotations) {
          const masks = [action.rect, target].filter(rect => intersects(rect, annotationVisualBounds(annotation)))
          for (const mask of masks) addMask(annotation, mask)
        }
      }
    }
    return models
  }

  async function encodeCanvas(surface, type = 'image/png') {
    const blob = await new Promise(resolve => surface.toBlob(resolve, type, 0.95))
    if (!blob || blob.type !== type) throw new Error('ENCODE_FAILED')
    return new Uint8Array(await blob.arrayBuffer())
  }

  async function encodePdfRaster(context, { width, height }) {
    const { data } = context.getImageData(0, 0, width, height)
    const pixels = width * height
    const rgb = new Uint8Array(3 * pixels)
    let alpha
    for (let index = 0, source = 0, target = 0; index < pixels; index++) {
      rgb[target++] = data[source++]
      rgb[target++] = data[source++]
      rgb[target++] = data[source++]
      const opacity = data[source++]
      if (opacity !== 255 && !alpha) {
        alpha = new Uint8Array(pixels)
        alpha.fill(255, 0, index)
      }
      if (alpha) alpha[index] = opacity
    }
    const [color, mask] = await Promise.all([deflate(rgb), alpha && deflate(alpha)])
    return { color, mask }
  }

  function appendPdfRaster(target, { width, height }, raster, options, pdfLib) {
    const { PDFName, drawImage, degrees } = pdfLib
    const context = target.doc.context
    const properties = {
      Type: 'XObject', Subtype: 'Image', Filter: 'FlateDecode',
      Width: width, Height: height, BitsPerComponent: 8
    }
    const mask = raster.mask && context.register(context.stream(raster.mask, {
      ...properties, ColorSpace: 'DeviceGray', Decode: [0, 1]
    }))
    const image = context.register(context.stream(raster.color, {
      ...properties, ColorSpace: 'DeviceRGB', SMask: mask
    }))
    target.node.delete(PDFName.of('Contents'))
    target.node.delete(PDFName.of('Annots'))
    target.node.normalized = false
    const key = target.node.newXObject('Image', image)
    target.pushOperators(...drawImage(key, { ...options, xSkew: degrees(0), ySkew: degrees(0) }))
  }

  function saveGroups(pages, actions) {
    const byPage = new Map()
    for (const [position, action] of actions.entries()) {
      const indices = actionPages(action).filter(index => pages[index])
      const entry = { position, action, indices }
      for (const index of indices) {
        if (!byPage.has(index)) byPage.set(index, [])
        byPage.get(index).push(entry)
      }
    }
    const groups = []
    const visited = new Set()
    for (const index of byPage.keys()) {
      if (visited.has(index)) continue
      const indices = new Set([index])
      const entries = new Set()
      for (const page of indices) {
        visited.add(page)
        for (const entry of byPage.get(page)) {
          entries.add(entry)
          for (const linked of entry.indices) indices.add(linked)
        }
      }
      groups.push({
        indices,
        actions: [...entries].sort((first, second) => first.position - second.position)
          .map(entry => entry.action)
      })
    }
    return groups
  }

  function collectAssetIds(actions) {
    const ids = new Set()
    const visit = value => {
      if (!value || typeof value !== 'object' || value instanceof Uint8Array) return
      if (typeof value.assetId === 'string') ids.add(value.assetId)
      if (Array.isArray(value)) {
        for (const item of value) visit(item)
      } else {
        for (const key of Object.keys(value)) {
          if (key !== 'assetId') visit(value[key])
        }
      }
    }
    visit(actions)
    return ids
  }

  class ImageDocument {
    constructor(file, options = {}) {
      this.file = file
      this.getAsset = options.getAsset || null
      this.assetImages = new Map()
      this.assetPromises = new Map()
      this.pages = []
      this.pdfRasters = new Map()
      this.pdfRasterBytes = 0
    }

    async ensureAsset(id) {
      if (!id) return null
      if (this.assetImages.has(id)) return this.assetImages.get(id)
      if (this.getAsset === null) return null
      if (this.assetPromises.has(id)) return await this.assetPromises.get(id)
      const promise = (async () => {
        try {
          const result = await this.getAsset(id)
          const bytes = result instanceof Uint8Array
            ? result
            : result?.bytes instanceof Uint8Array
              ? result.bytes
              : Array.isArray(result) ? Uint8Array.from(result) : null
          if (!bytes) return null
          const blob = new Blob([bytes])
          let image = null
          if (typeof createImageBitmap === 'function') {
            try { image = await createImageBitmap(blob) } catch (_) { image = null }
          }
          if (!image) {
            const url = URL.createObjectURL(blob)
            try {
              image = new Image()
              image.src = url
              await image.decode()
            } finally {
              URL.revokeObjectURL(url)
            }
          }
          this.assetImages.set(id, image)
          return image
        } catch (error) {
          console.warn('[FastImage] asset load failed:', error)
          return null
        } finally {
          this.assetPromises.delete(id)
        }
      })()
      this.assetPromises.set(id, promise)
      return await promise
    }

    async loadImages(actions) {
      const ids = collectAssetIds(actions)
      await Promise.all([...ids].map(id => this.ensureAsset(id)))
      return this.assetImages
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
      const supportsBitmapCloning = (() => {
        try {
          const bitmap = new OffscreenCanvas(1, 1).transferToImageBitmap()
          try {
            const copy = structuredClone({ bitmap })
            copy.bitmap.close()
            return true
          } finally {
            bitmap.close()
          }
        } catch {
          return false
        }
      })()
      this.loadingTask = pdfjs.getDocument({
        data: new Uint8Array(this.file.bytes),
        cMapUrl: this.assets.cmaps,
        iccUrl: this.assets.iccs,
        standardFontDataUrl: this.assets.fonts,
        wasmUrl: this.assets.wasm,
        isOffscreenCanvasSupported: supportsBitmapCloning,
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

    basePages(actions) {
      const pages = new Set()
      for (const action of actions) {
        if (action.kind === 'resize-page' || action.kind === 'delete-pixels' ||
          action.kind === 'scale-pixels' || action.kind === 'rotate-pixels') {
          pages.add(action.page)
        } else if (action.kind === 'move-pixels') {
          pages.add(action.page)
          if (Number.isInteger(action.toPage)) pages.add(action.toPage)
        }
      }
      return pages
    }

    async basesFor(indices, cache = true) {
      const bases = new Map()
      for (const index of indices) {
        if (!this.pages[index]) continue
        bases.set(index, await this.rasterize(index, cache))
      }
      return bases
    }

    async model(index, history) {
      const actions = history.actions.slice(0, history.cursor)
      const linked = linkedPages(actions, index)
      const relevant = actions.filter(action => actionPages(action).every(page => linked.has(page)))
      const indices = new Set([index])
      for (const page of this.basePages(relevant)) {
        if (linked.has(page)) indices.add(page)
      }
      const images = await this.loadImages(relevant)
      const models = replayHistory(this.pages, relevant, this.file.format, await this.basesFor(indices), images)
      return models.get(index)
    }

    cachedRaster(index, actions) {
      const cached = this.pdfRasters.get(index)
      if (!cached || cached.actions.length !== actions.length ||
          !cached.actions.every((action, offset) => action === actions[offset])) return undefined
      this.pdfRasters.delete(index)
      this.pdfRasters.set(index, cached)
      return cached.raster
    }

    cacheRaster(index, actions, raster) {
      const bytes = raster ? raster.color.byteLength + (raster.mask?.byteLength || 0) : 0
      const previous = this.pdfRasters.get(index)
      if (previous) {
        this.pdfRasters.delete(index)
        this.pdfRasterBytes -= previous.bytes
      }
      if (bytes > rasterCacheLimit) return
      while (this.pdfRasterBytes + bytes > rasterCacheLimit || this.pdfRasters.size >= rasterCachePages) {
        const oldest = this.pdfRasters.keys().next().value
        this.pdfRasterBytes -= this.pdfRasters.get(oldest).bytes
        this.pdfRasters.delete(oldest)
      }
      this.pdfRasters.set(index, { actions, raster, bytes })
      this.pdfRasterBytes += bytes
    }

    async encodePdfGroup(pdf, pdfLib, layout, group) {
      const outputs = new Map()
      const missing = []
      for (const index of group.indices) {
        if (layout[index].deleted) continue
        const cached = this.cachedRaster(index, group.actions)
        if (cached === undefined) missing.push(index)
        else outputs.set(index, cached)
      }
      if (missing.length) {
        const assetIds = collectAssetIds(group.actions)
        await Promise.all([...assetIds].map(id => this.ensureAsset(id)))
        const complete = [...assetIds].every(id => this.assetImages.has(id))
        const requiredBases = new Set([...this.basePages(group.actions), ...missing])
        const models = replayHistory(this.pages, group.actions, this.file.format,
          await this.basesFor(requiredBases, false), this.assetImages)
        for (const index of missing) {
          const model = models.get(index)
          let raster = null
          if (model.flattened || model.annotations.length) {
            const output = layout[index]
            const surface = canvas(output.width, output.height)
            const context = surface.getContext('2d')
            try {
              drawPage(context, model, output)
              raster = await encodePdfRaster(context, output)
            } finally {
              surface.width = 0
            }
          }
          if (complete) this.cacheRaster(index, group.actions, raster)
          outputs.set(index, raster)
        }
      }
      for (const [index, raster] of outputs) {
        if (!raster) continue
        const page = this.pages[index]
        const output = layout[index]
        const target = pdf.getPage(index)
        const viewport = page.viewport
        const viewportHeight = viewport.height * output.height / page.height
        const [left, bottom] = viewport.convertToPdfPoint(0, viewportHeight)
        const [rightX, rightY] = viewport.convertToPdfPoint(viewport.width, viewportHeight)
        const [topX, topY] = viewport.convertToPdfPoint(0, 0)
        if (output.height !== page.height) {
          const edges = [
            [left, bottom], [rightX, rightY], [topX, topY],
            viewport.convertToPdfPoint(viewport.width, 0)
          ]
          const xs = edges.map(point => point[0])
          const ys = edges.map(point => point[1])
          const x = Math.min(...xs)
          const y = Math.min(...ys)
          const width = Math.max(...xs) - x
          const height = Math.max(...ys) - y
          target.setMediaBox(x, y, width, height)
          target.setCropBox(x, y, width, height)
          for (const key of ['BleedBox', 'TrimBox', 'ArtBox']) target.node.delete(pdfLib.PDFName.of(key))
        }
        appendPdfRaster(target, output, raster, {
          x: left,
          y: bottom,
          width: Math.hypot(rightX - left, rightY - bottom),
          height: Math.hypot(topX - left, topY - bottom),
          rotate: pdfLib.degrees(Math.atan2(rightY - bottom, rightX - left) * 180 / Math.PI)
        }, pdfLib)
      }
    }

    async encode(history) {
      if (!history.cursor) return new Uint8Array(this.file.bytes)
      const actions = history.actions.slice(0, history.cursor)
      const layout = pageLayout(this.pages, history)
      if (this.file.format !== 'pdf') {
        const page = layout[0]
        const model = await this.model(0, history)
        const surface = canvas(page.width, page.height)
        try {
          drawPage(surface.getContext('2d'), model, page)
          return await encodeCanvas(surface, `image/${this.file.format}`)
        } finally {
          surface.width = 0
        }
      }

      const pdfLib = require(this.assets.pdfLib)
      const { PDFDocument, PDFName, PDFString } = pdfLib
      const pdf = await PDFDocument.load(new Uint8Array(this.file.bytes), { updateMetadata: false })
      for (const group of saveGroups(this.pages, actions)) {
        await this.encodePdfGroup(pdf, pdfLib, layout, group)
      }
      for (let index = layout.length - 1; index >= 0; index--) {
        if (layout[index].deleted) pdf.removePage(index)
      }
      if (this.file.workspaceId) {
        let info = pdf.context.lookup(pdf.context.trailerInfo.Info)
        if (!info) {
          info = pdf.context.obj({})
          pdf.context.trailerInfo.Info = pdf.context.register(info)
        }
        info.set(PDFName.of('FastImageWorkspace'), PDFString.of(this.file.workspaceId))
      }
      return await pdf.save({ useObjectStreams: false, updateFieldAppearances: false })
    }

    async dispose() {
      this.pdfRasters.clear()
      this.pdfRasterBytes = 0
      if (this.loadingTask) await this.loadingTask.destroy()
      for (const image of this.assetImages.values()) {
        if (typeof image?.close === 'function') image.close()
      }
      this.assetImages.clear()
    }
  }

  window.FastImageModel = {
    ImageDocument, fontFamily, parseColor, clamp, rectBetween, translate,
    contains, union, snapLineEnd, strokeBounds, drawAnnotation, annotationIntersects,
    drawPage, capturePixels, movePixels, placePixels, scaleSelection, pageLayout, resizeLimit,
    scaleAnnotation, scaleRotatedSelection, pixelRotationTarget, rotateCanvas, clearRect,
    rotatePoint, rectCenter, rectCentered, rotatedRectAABB, annotationVisualBounds, selectionContains,
    rotateAnnotation, setAnnotationRotation, orderedAnnotations, intersectRect
  }
})()
