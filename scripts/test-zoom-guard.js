/**
 * 页面缩放守卫验证 (纯 Node, 退出码 0 = 全过)
 *
 * 覆盖:
 *  1. clearPersistedZoom 清空 partition.per_host_zoom_levels (含多个 partition)
 *  2. 只清 zoom 字段, 保留 Preferences 其余内容
 *  3. 原子写 (无残留临时文件)
 *  4. 空/无 zoom/坏文件/不存在 → 安全跳过, 返回 0, 不破坏文件
 *  5. resetWebContentsZoom: level!=0 时 setZoomLevel(0), level=0 时不动
 *  6. 异常 webContents (无方法/抛错) 不崩
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { clearPersistedZoom, resetWebContentsZoom } = require('../src/main/zoom-guard')

const results = []
const check = (name, cond, detail = '') => {
  results.push({ name, pass: !!cond })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zoom-guard-'))
const prefs = path.join(tmp, 'Preferences')
const write = (obj) => fs.writeFileSync(prefs, typeof obj === 'string' ? obj : JSON.stringify(obj))
const read = () => JSON.parse(fs.readFileSync(prefs, 'utf8'))

// 1. 清空 (含多 partition)
write({
  partition: {
    per_host_zoom_levels: {
      '111': { 'file:///a/main.html': -12.5, 'file:///b.html': 3 },
      '222': { 'file:///c.html': -5 }
    },
    other_key: 'keep-me'
  },
  browser: { theme: 'dark' }
})
const n = clearPersistedZoom(prefs)
check('清空 3 条 zoom 记录', n === 3, 'count=' + n)
check('zoom 表已清空', JSON.stringify(read().partition.per_host_zoom_levels) === '{}')
check('保留其余 Preferences 字段', read().partition.other_key === 'keep-me' && read().browser.theme === 'dark')
check('原子写无临时残留', !fs.existsSync(prefs + '.zoom-guard-tmp'))

// 2. 本就为空 → 不写、返回 0
write({ partition: { per_host_zoom_levels: {} }, browser: { x: 1 } })
check('空 zoom 表返回 0', clearPersistedZoom(prefs) === 0)
check('空表时不破坏文件', read().browser.x === 1)

// 3. 无 zoom 键
write({ browser: { y: 2 } })
check('无 zoom 键返回 0', clearPersistedZoom(prefs) === 0)
check('无 zoom 键时文件不变', read().browser.y === 2)

// 4. 坏文件 → 安全跳过
write('{ this is not json')
const rawBad = fs.readFileSync(prefs, 'utf8')
const logs = []
check('坏文件返回 0', clearPersistedZoom(prefs, { log: (m) => logs.push(m) }) === 0)
check('坏文件不被覆盖', fs.readFileSync(prefs, 'utf8') === rawBad)
check('坏文件有告警日志', logs.some((m) => m.includes('失败')))

// 5. 文件不存在
const missing = path.join(tmp, 'not-exist')
check('不存在的文件返回 0', clearPersistedZoom(missing) === 0)

// 6. resetWebContentsZoom
const fake = (level) => {
  const f = { level, setCalls: [], getZoomLevel: () => f.level, setZoomLevel: (v) => { f.setCalls.push(v); f.level = v } }
  return f
}
const f1 = fake(-12.5)
check('level!=0 时执行重置', resetWebContentsZoom(f1) === true)
check('重置为 0', f1.level === 0 && f1.setCalls.length === 1 && f1.setCalls[0] === 0)
const f2 = fake(0)
check('level=0 时不重复设置', resetWebContentsZoom(f2) === false && f2.setCalls.length === 0)
check('无 getZoomLevel 的假对象安全跳过', resetWebContentsZoom({}) === false)
const f3 = { getZoomLevel: () => 5, setZoomLevel: () => { throw new Error('boom') } }
check('setZoomLevel 抛错不崩', resetWebContentsZoom(f3) === false)

fs.rmSync(tmp, { recursive: true, force: true })

const failed = results.filter((r) => !r.pass)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
