/**
 * HundunDesktop - 页面缩放守卫
 *
 * 背景: Electron/Chromium 会把每个页面的 zoom level 持久化到
 *       `<userData>/Preferences` 的 `partition.per_host_zoom_levels` 里,
 *       重启后自动恢复。用户误触 Ctrl+- 把 FastTXT 缩到 -12.5 (约 70%),
 *       即使禁用了菜单 accelerator (见 index.js 的 disableWindowZoomShortcuts),
 *       旧值仍在, 更新/重启后页面依旧小小。
 *
 * 两道防线:
 *   1. clearPersistedZoom(): 启动早期 (建任何窗口前) 清空持久化记录 → 零闪烁,
 *      用户打开即是 100%。
 *   2. resetWebContentsZoom(): 每个窗口加载后再兜底归零, 防止运行时其它途径
 *      改了 zoom; setZoomLevel(0) 同时会再次清空该 host 的持久化记录。
 *
 * 本模块不 require electron (prefsPath / webContents 注入), 便于纯 Node 单测。
 */

const fs = require('fs')
const path = require('path')

/**
 * 清空 Preferences 里持久化的 per_host_zoom_levels。
 * @param {string} prefsPath Preferences 文件绝对路径
 * @param {object} opts { log?: (msg)=>void }
 * @returns {number} 被清掉的 host 条目数 (0 = 本来就干净或文件不存在/损坏)
 */
const clearPersistedZoom = (prefsPath, opts = {}) => {
  const log = opts.log || (() => {})
  try {
    if (!prefsPath || !fs.existsSync(prefsPath)) return 0
    const raw = fs.readFileSync(prefsPath, 'utf8')
    const data = JSON.parse(raw)
    const partition = data && data.partition
    const levels = partition && partition.per_host_zoom_levels
    if (!levels || typeof levels !== 'object') return 0

    // 统计所有 partition 下的 host 条目数 (通常只有一个 hash partition)
    let count = 0
    for (const hosts of Object.values(levels)) {
      if (hosts && typeof hosts === 'object') count += Object.keys(hosts).length
    }
    if (count === 0) return 0

    // 只清空 zoom 记录, 保留 Preferences 其余所有字段; 原子写避免半截 JSON
    partition.per_host_zoom_levels = {}
    const tmp = prefsPath + '.zoom-guard-tmp'
    fs.writeFileSync(tmp, JSON.stringify(data))
    fs.renameSync(tmp, prefsPath)
    log(`[ZoomGuard] 已清除 ${count} 条持久化的页面缩放记录`)
    return count
  } catch (e) {
    // Preferences 损坏/被占用时不破坏它, 交给 Electron 自己处理; 窗口加载后仍有第二道防线
    log(`[ZoomGuard] 清除持久化缩放失败 (已忽略): ${e.message}`)
    return 0
  }
}

/**
 * 把某个窗口的页面缩放归零。
 * @param {object} webContents Electron webContents (或测试假对象, 需有 getZoomLevel/setZoomLevel)
 * @param {object} opts { log?: (msg)=>void }
 * @returns {boolean} 是否执行了重置 (原本就是 0 则为 false)
 */
const resetWebContentsZoom = (webContents, opts = {}) => {
  const log = opts.log || (() => {})
  try {
    if (!webContents || typeof webContents.getZoomLevel !== 'function') return false
    const level = webContents.getZoomLevel()
    if (!Number.isFinite(level) || level === 0) return false
    webContents.setZoomLevel(0)
    log(`[ZoomGuard] 页面缩放已归零 (原 ${level})`)
    return true
  } catch (e) {
    log(`[ZoomGuard] 页面缩放归零失败 (已忽略): ${e.message}`)
    return false
  }
}

module.exports = { clearPersistedZoom, resetWebContentsZoom }
