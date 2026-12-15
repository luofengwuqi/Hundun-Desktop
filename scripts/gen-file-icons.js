/**
 * .txt / .md 文件图标生成器 (决策80, 零依赖)
 *
 * 背景: 用户把 HundunDesktop 设为 .txt / .md 的默认应用后, 资源管理器里的文件图标
 *       会显示成应用图标 (一个馄饨), 不够直观 —— 这里给两种文件各出一枚「文档」图标,
 *       安装时写入 Windows ProgID 的 DefaultIcon, Linux 侧随 .desktop 装进 hicolor。
 *
 * 运行: node scripts/gen-file-icons.js
 * 产出:
 *   build/file-icons/md.ico   build/file-icons/txt.ico     ← NSIS 安装时释放 (installer.nsh)
 *   build/file-icons/md.png    build/file-icons/txt.png     ← 256px 源图
 *   build/file-icons/hicolor/<size>x<size>/mimetypes/...   ← Linux deb/AppImage 图标集
 *
 * 设计 (16×16 虚拟像素网格 × 16 = 256px, 纯像素无抗锯齿, 与 app 图标同一体系):
 *   纸张: 竖版 + 右上折角, 深色描边 #1a1a1a, 纸面奶油白 #FFF8E8 (与浅色主题同色)
 *   .md : 纸面中央粗体 M (霓虹青 #00d4ff) + 右侧向下小箭头 (Markdown 经典符号)
 *   .txt: 纸面四条错落的霓虹青文字线
 *   底部: 品红色带 #ff0080 (HundunDesktop 系列标识)
 */

const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

// ========== PNG / ICO 编码 (与 gen-icon.js 同款) ==========
let crcTable = null
function crc32 (buf) {
  if (!crcTable) {
    crcTable = new Int32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
      crcTable[n] = c
    }
  }
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function pngChunk (type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}
function encodePng (width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4)
    raw[rowStart] = 0
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4)
  }
  const idat = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))])
}
/** 多尺寸 ICO: 每个尺寸一个 PNG 条目 (Vista+), Windows 资源管理器按需取最合适的 */
function wrapIcoMulti (entries) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(entries.length, 4)
  const dirSize = 16 * entries.length
  let offset = 6 + dirSize
  const dir = []
  const blobs = []
  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16)
    entry[0] = size >= 256 ? 0 : size
    entry[1] = size >= 256 ? 0 : size
    entry[2] = 0
    entry[3] = 0
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    dir.push(entry)
    blobs.push(png)
    offset += png.length
  }
  return Buffer.concat([header, ...dir, ...blobs])
}

// ========== 像素画 ==========
const GRID = 16
const SCALE = 16 // 16×16 = 256

const hex = (h, a = 255) => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff, a]
}

const C = {
  clear: [0, 0, 0, 0],
  outline: hex('#1a1a1a'),
  paper: hex('#FFF8E8'),
  paperShade: hex('#F2E4C4'), // 折角内侧阴影
  cyan: hex('#00d4ff'),
  cyanDark: hex('#0099bb'),   // 小尺寸下保证 M / 线条仍有辨识度的深一档
  magenta: hex('#ff0080')
}

/**
 * 画纸张轮廓 (两种图标共用, 保证成套)
 * 16×16: 纸张占 x∈[2,13], y∈[1,14]; 右上折角 4×4 斜切
 *
 * 像素图 (右上角, . = 透明 / # = 描边 / o = 折面 / p = 纸面):
 *   x:      2 3 4 5 6 7 8 9 10 11 12 13
 *   y=1:    # # # # # # # # #  #  #  #     顶边 (含折角顶)
 *   y=2:    # p p p p p p p p  #  o  #     折面开始
 *   y=3:    # p p p p p p p p  o  #  .     斜边描边向左下推进
 *   y=4:    # p p p p p p p #  #  .  .     折角底边起点
 *   y=5:    # p p p p p p p #  #  #  #     折角底边闭合
 *   y=6+:   # p p p p p p p p  p  p  #     完整纸面
 */
function drawPaper (rect) {
  // 纸面 (奶油白) —— 整块先铺满, 再用描边/透明修出折角
  rect(3, 2, 10, 12, C.paper)
  // 折面 (比纸面暗一档, 表示折叠翻过来的那一面): 2×2 三角
  rect(11, 2, 2, 1, C.paperShade)
  rect(11, 3, 1, 1, C.paperShade)

  // 外描边: 左 / 底
  rect(2, 1, 1, 14, C.outline)
  rect(3, 14, 10, 1, C.outline)
  // 顶边到折角起点
  rect(3, 1, 8, 1, C.outline)
  // 折角: 斜边 (阶梯) + 顶边短段 + 底边 + 右竖边
  rect(11, 1, 2, 1, C.outline)   // 折角顶
  rect(10, 2, 1, 1, C.outline)   // 斜边第 1 阶
  rect(10, 3, 1, 1, C.outline)   // 斜边第 2 阶
  rect(9, 4, 1, 1, C.outline)    // 斜边第 3 阶
  rect(9, 5, 1, 1, C.outline)    // 斜边第 4 阶 → 折角底边左端
  rect(10, 5, 4, 1, C.outline)  // 折角底边
  rect(12, 4, 1, 1, C.outline)   // 折角右下角
  rect(13, 2, 1, 3, C.outline)   // 右竖边 (折角段)
  // 右竖边 (纸体段)
  rect(13, 5, 1, 10, C.outline)

  // 底部品红色带 (HundunDesktop 系列标识)
  rect(3, 12, 10, 2, C.magenta)
}

function drawMd (rect) {
  drawPaper(rect)
  // 粗体 M: 6 宽 × 5 高 (x∈[5,10], y∈[6,10]), 居中于纸面 (纸面 x∈[3,12])
  // 左竖 / 右竖
  rect(5, 6, 1, 5, C.cyan)
  rect(10, 6, 1, 5, C.cyan)
  // 中间 V: 从两竖顶端内侧起, 3 行深汇合到中线偏下 —— 像官方 Markdown 图标那样饱满
  rect(6, 7, 1, 1, C.cyan)
  rect(9, 7, 1, 1, C.cyan)
  rect(7, 8, 2, 1, C.cyan)
  rect(7, 9, 2, 1, C.cyan)
}

function drawTxt (rect) {
  drawPaper(rect)
  // 四条错落文字线
  rect(4, 6, 7, 1, C.cyan)
  rect(4, 8, 5, 1, C.cyan)
  rect(4, 10, 6, 1, C.cyan)
  rect(4, 11, 3, 1, C.cyanDark)
}

function render (draw) {
  const px = Buffer.alloc(GRID * GRID * 4)
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return
    const i = (y * GRID + x) * 4
    px[i] = color[0]; px[i + 1] = color[1]; px[i + 2] = color[2]; px[i + 3] = color[3]
  }
  const rect = (x, y, w, h, color) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) set(x + dx, y + dy, color)
  }
  draw(rect)
  return px
}

/** 16×16 虚拟像素 → size×size RGBA (最近邻) */
function rasterize (gridPx, size) {
  const rgba = Buffer.alloc(size * size * 4)
  const scale = size / GRID
  for (let y = 0; y < size; y++) {
    const gy = Math.min(GRID - 1, Math.floor(y / scale))
    for (let x = 0; x < size; x++) {
      const gx = Math.min(GRID - 1, Math.floor(x / scale))
      const si = (gy * GRID + gx) * 4
      const di = (y * size + x) * 4
      gridPx.copy(rgba, di, si, si + 4)
    }
  }
  return rgba
}

// ========== 产出 ==========
const root = path.join(__dirname, '..')
const outDir = path.join(root, 'build', 'file-icons')
fs.mkdirSync(outDir, { recursive: true })

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]
const HICOLOR_SIZES = [16, 24, 32, 48, 64, 128, 256, 512]

const icons = {
  md: drawMd,
  txt: drawTxt
}

for (const [kind, draw] of Object.entries(icons)) {
  const gridPx = render(draw)

  // 256 PNG 源图
  const png256 = encodePng(256, 256, rasterize(gridPx, 256))
  fs.writeFileSync(path.join(outDir, `${kind}.png`), png256)

  // 多尺寸 ICO
  const entries = ICO_SIZES.map((size) => ({
    size,
    png: encodePng(size, size, rasterize(gridPx, size))
  }))
  const ico = wrapIcoMulti(entries)
  fs.writeFileSync(path.join(outDir, `${kind}.ico`), ico)

  // Linux hicolor (mimetypes 命名: text-x-markdown / text-plain)
  const mime = kind === 'md' ? 'text-x-markdown' : 'text-plain'
  for (const size of HICOLOR_SIZES) {
    const dir = path.join(outDir, 'hicolor', `${size}x${size}`, 'mimetypes')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, `${mime}.png`), encodePng(size, size, rasterize(gridPx, size)))
  }

  console.log(`[gen-file-icons] ${kind}: png ${png256.length}B, ico ${ico.length}B (${ICO_SIZES.length} sizes), hicolor ${HICOLOR_SIZES.length} sizes`)
}
console.log(`[gen-file-icons] -> ${path.relative(root, outDir)}`)
