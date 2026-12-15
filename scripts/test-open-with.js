/**
 * 系统「打开方式」集成测试 (决策77 / 决策80 文件模式)
 *
 * 运行: node scripts/test-open-with.js   (退出码 0 = 全过; 纯 Node, 不依赖 electron)
 *
 * 覆盖:
 *   A. pickFileFromArgv   打包态/开发态/开关/file:// URI/目录/不存在
 *   B. 扩展名归一化 + 候选筛选 (含 platforms 过滤)
 *   C. handleOpenFile     不支持的类型 / 唯一候选 / 多候选 / 取消 / 启动失败
 *                         (决策80: 文件原位打开, 不再询问移动或复制)
 *   D. createDialogAdapter 按钮与返回值映射 (zh/en)
 */
'use strict'
const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const ow = require('../src/main/open-with')

let passed = 0
const ok = (name) => { passed++; console.log('  ✓ ' + name) }

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hundun-openwith-'))
const outside = path.join(tmpRoot, 'outside')
const libRoot = path.join(tmpRoot, 'data', 'plugins')
fs.mkdirSync(outside, { recursive: true })
fs.mkdirSync(libRoot, { recursive: true })

const libDir = (pluginId) => path.join(libRoot, pluginId, 'file')
const writeFile = (p, content) => {
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, content, 'utf8')
  return p
}

// ---------- A. 启动参数 → 文件 ----------
console.log('A. pickFileFromArgv')
{
  const md = writeFile(path.join(outside, 'notes.md'), '# hi')

  assert.strictEqual(
    ow.pickFileFromArgv(['/opt/HundunDesktop/hundundesktop', md], { isPackaged: true }),
    md
  )
  ok('打包态 argv[1] 就是文件')

  assert.strictEqual(
    ow.pickFileFromArgv(['./node_modules/.bin/electron', '.', md], { isPackaged: false }),
    md
  )
  ok('开发态跳过 argv[1] 的应用路径')

  assert.strictEqual(
    ow.pickFileFromArgv(
      ['./node_modules/.bin/electron', '.', '--no-sandbox', '--disable-gpu', md],
      { isPackaged: false }
    ),
    md
  )
  ok('跳过 Chromium 开关')

  assert.strictEqual(
    ow.pickFileFromArgv(['/opt/hundundesktop', 'file://' + encodeURI(md)], { isPackaged: true }),
    md
  )
  ok('file:// URI 能还原 (Linux .desktop 的 Exec 用 %U)')

  assert.strictEqual(
    ow.pickFileFromArgv(['./node_modules/.bin/electron', '.', 'notes.md'], { isPackaged: false, cwd: outside }),
    md
  )
  ok('相对路径按 cwd 解析')

  assert.strictEqual(
    ow.pickFileFromArgv(['/opt/hundundesktop', outside, md], { isPackaged: true }),
    md
  )
  ok('目录参数跳过, 继续找下一个')

  assert.strictEqual(ow.pickFileFromArgv(['/opt/hundundesktop'], { isPackaged: true }), null)
  ok('没有文件参数 → null')

  assert.strictEqual(
    ow.pickFileFromArgv(['/opt/hundundesktop', path.join(outside, 'nope.md')], { isPackaged: true }),
    null
  )
  ok('不存在的路径 → null')
}

// ---------- B. 扩展名与候选 ----------
console.log('B. 扩展名归一化 + 候选筛选')
{
  assert.deepStrictEqual(ow.normalizeExtList(['md', ' .MD ', '.txt', 'md', 3, '']), ['.md', '.txt'])
  ok("normalizeExtList: 补点/小写/去重/丢非法项")

  assert.deepStrictEqual(ow.normalizeExtList(undefined), [])
  ok('normalizeExtList: 非数组 → []')

  const fastTxt = { id: 'fast-txt', name: 'FastTXT', fileTypes: ['.txt', '.md'] }
  const winOnly = { id: 'win-only', name: 'WinOnly', fileTypes: ['.md'], platforms: ['win32'] }
  const noTypes = { id: 'task', name: 'TASK' }

  assert.deepStrictEqual(
    ow.pickCandidates('/x/a.md', [fastTxt, winOnly, noTypes], 'linux').map((m) => m.id),
    ['fast-txt']
  )
  ok('platforms 不含当前系统 → 不是候选')

  assert.deepStrictEqual(
    ow.pickCandidates('/x/a.md', [fastTxt, winOnly], 'win32').map((m) => m.id),
    ['fast-txt', 'win-only']
  )
  ok('同平台多个候选都会返回')

  assert.deepStrictEqual(ow.pickCandidates('/x/a.png', [fastTxt], 'linux'), [])
  ok('没人支持 → 空')

  assert.deepStrictEqual(ow.supportedExtList([fastTxt, noTypes], 'linux'), ['.txt', '.md'])
  ok('supportedExtList: 去重且忽略无声明插件')
}

// ---------- C. 主流程 (决策80: 原位打开, 不搬文件) ----------
console.log('C. handleOpenFile')

function makeDialog (script = {}) {
  const log = []
  return {
    log,
    async notifyMissing (p) { log.push(['missing', p]) },
    async notifyNotFile (p) { log.push(['not-file', p]) },
    async notifyUnsupported (ext, types) { log.push(['unsupported', ext, types]) },
    async choosePlugin ({ fileName, candidates }) {
      log.push(['choose', fileName, candidates.map((c) => c.id)])
      return script.choose === undefined ? null : script.choose
    },
    async notifyLaunchFailed (err) { log.push(['launch-failed', err]) }
  }
}

function makeDeps (dialog, overrides = {}) {
  const launched = []
  const deps = {
    dialog,
    platform: overrides.platform || 'linux',
    getManifests: async () => overrides.manifests || [
      { id: 'fast-txt', name: 'FastTXT', fileTypes: ['.txt', '.md'] },
      { id: 'task', name: 'TASK' }
    ],
    launch: overrides.launch || (async (pluginId, absolutePath) => { launched.push([pluginId, absolutePath]) })
  }
  return { deps, launched }
}

const run = (filePath, script, overrides) => {
  const dialog = makeDialog(script)
  const { deps, launched } = makeDeps(dialog, overrides)
  return ow.handleOpenFile(filePath, deps).then((result) => ({ result, dialog, launched }))
}

;(async () => {
  // 1. 文件不存在
  {
    const { result, dialog } = await run(path.join(outside, 'ghost.md'), {})
    assert.strictEqual(result.reason, 'missing')
    assert.deepStrictEqual(dialog.log.map((r) => r[0]), ['missing'])
    ok('文件不存在 → 提示 missing 且不继续')
  }

  // 2. 传进来的是目录
  {
    const { result, dialog } = await run(outside, {})
    assert.strictEqual(result.reason, 'not-file')
    assert.deepStrictEqual(dialog.log.map((r) => r[0]), ['not-file'])
    ok('目录 → 提示 not-file')
  }

  // 3. 没人支持的类型
  {
    const src = writeFile(path.join(outside, 'photo.png'), 'x')
    const { result, dialog, launched } = await run(src, {})
    assert.strictEqual(result.reason, 'unsupported')
    assert.strictEqual(result.ext, '.png')
    assert.deepStrictEqual(dialog.log[0], ['unsupported', '.png', ['.txt', '.md']])
    assert.strictEqual(launched.length, 0)
    ok('不支持的类型 → 提示并列出可打开类型')
  }

  // 4. 唯一候选 → 原位打开, 不询问, 不复制, 不移动
  {
    const src = writeFile(path.join(outside, 'readme.md'), '# stay here')
    const { result, dialog, launched } = await run(src, {})
    assert.ok(result.ok, JSON.stringify(result))
    assert.strictEqual(result.pluginId, 'fast-txt')
    assert.strictEqual(result.filePath, src, '返回的是绝对路径')
    assert.deepStrictEqual(launched, [['fast-txt', src]], 'launch 收到绝对路径')
    assert.deepStrictEqual(dialog.log, [], '全程没有任何弹窗')
    assert.strictEqual(fs.readFileSync(src, 'utf8'), '# stay here', '原文件原样保留')
    assert.strictEqual(fs.existsSync(path.join(libDir('fast-txt'), 'readme.md')), false, '数据目录里没有副本')
    ok('唯一候选 → 直接把绝对路径交给子程序, 文件留在原位置, 零弹窗')
  }

  // 5. file:// URI → 还原成绝对路径交给子程序
  {
    const src = writeFile(path.join(outside, 'uri.txt'), 'uri')
    const { result, launched } = await run('file://' + encodeURI(src), {})
    assert.ok(result.ok)
    assert.deepStrictEqual(launched, [['fast-txt', src]])
    ok('file:// URI 输入 → launch 收到规范化绝对路径')
  }

  // 6. 多候选 → 按选择走对应子程序
  {
    const manifests = [
      { id: 'fast-txt', name: 'FastTXT', fileTypes: ['.md'] },
      { id: 'note-alt', name: 'NoteAlt', fileTypes: ['.md'] }
    ]
    const src = writeFile(path.join(outside, 'pick.md'), 'pick')
    const { result, dialog, launched } = await run(src, { choose: 'note-alt' }, { manifests })
    assert.ok(result.ok, JSON.stringify(result))
    assert.strictEqual(result.pluginId, 'note-alt')
    assert.deepStrictEqual(dialog.log[0], ['choose', 'pick.md', ['fast-txt', 'note-alt']])
    assert.deepStrictEqual(launched, [['note-alt', src]])
    ok('多候选 → 先问用哪个, 再把绝对路径交给它')
  }

  // 7. 多候选时取消
  {
    const manifests = [
      { id: 'fast-txt', name: 'FastTXT', fileTypes: ['.md'] },
      { id: 'note-alt', name: 'NoteAlt', fileTypes: ['.md'] }
    ]
    const src = writeFile(path.join(outside, 'pick2.md'), 'pick2')
    const { result, launched } = await run(src, { choose: null }, { manifests })
    assert.strictEqual(result.reason, 'cancelled')
    assert.strictEqual(launched.length, 0)
    ok('多候选时取消 → 什么都不做')
  }

  // 8. 启动子程序失败
  {
    const src = writeFile(path.join(outside, 'boom.md'), 'x')
    const dialog = makeDialog({})
    const { deps } = makeDeps(dialog, {
      launch: async () => { throw new Error('插件正在另一个窗口中运行') }
    })
    const result = await ow.handleOpenFile(src, deps)
    assert.strictEqual(result.reason, 'launch-failed')
    assert.deepStrictEqual(dialog.log.map((r) => r[0]), ['launch-failed'])
    assert.strictEqual(fs.existsSync(src), true, '启动失败不影响原文件')
    ok('子程序启动失败 → 提示 launch-failed, 原文件不受影响')
  }

  // 9. 已废弃的搬运 API 不再导出
  {
    for (const name of ['importIntoLibrary', 'isInside', 'toRelPath', 'freeDestPath', 'sameContent', 'safeFileName']) {
      assert.strictEqual(ow[name], undefined, name + ' 应已移除')
    }
    assert.strictEqual(ow.MESSAGES.zh.importTitle, undefined)
    assert.strictEqual(ow.MESSAGES.en.importTitle, undefined)
    ok('决策77 的搬运 / 询问 API 与文案已彻底移除')
  }

  // ---------- D. 弹窗适配器 ----------
  console.log('D. createDialogAdapter')
  {
    const calls = []
    const fakeDialog = {
      showMessageBox: async (...args) => {
        const opts = args.length > 1 ? args[1] : args[0]
        calls.push({ parented: args.length > 1, opts })
        return { response: fakeResponse }
      }
    }
    let fakeResponse = 0
    let visible = true
    const parent = { isDestroyed: () => false, isVisible: () => visible }
    const adapter = ow.createDialogAdapter({
      dialog: fakeDialog,
      getParent: () => parent,
      getLocale: () => 'zh'
    })

    const id = await adapter.choosePlugin({
      fileName: 'a.md',
      candidates: [{ id: 'fast-txt', name: 'FastTXT' }, { id: 'note-alt', name: 'NoteAlt' }]
    })
    assert.strictEqual(id, 'fast-txt')
    assert.deepStrictEqual(calls[0].opts.buttons, ['FastTXT', 'NoteAlt', '取消'])
    assert.strictEqual(calls[0].opts.cancelId, 2)
    assert.strictEqual(calls[0].parented, true, '母窗口可见时挂成子窗口')
    ok('choosePlugin: 按钮 = 子程序名 + 取消, 可选到具体 id')

    fakeResponse = 2
    assert.strictEqual(await adapter.choosePlugin({
      fileName: 'a.md',
      candidates: [{ id: 'fast-txt', name: 'FastTXT' }, { id: 'note-alt', name: 'NoteAlt' }]
    }), null)
    ok('choosePlugin: 点取消 → null')

    visible = false
    fakeResponse = 0
    await adapter.notifyUnsupported('.png', ['.txt', '.md'])
    assert.strictEqual(calls[calls.length - 1].parented, false, '母窗口隐藏时不挂子窗口')
    assert.ok(calls[calls.length - 1].opts.message.includes('.png'))
    ok('notifyUnsupported: 母窗口不可见时不带 parent (否则 Linux 下弹不出来)')

    const enAdapter = ow.createDialogAdapter({
      dialog: fakeDialog,
      getParent: () => null,
      getLocale: () => 'en'
    })
    await enAdapter.notifyMissing('/tmp/x.md')
    assert.ok(calls[calls.length - 1].opts.message.startsWith('File not found'))
    ok('英文界面用英文文案')

    assert.strictEqual(typeof adapter.askImportMode, 'undefined')
    assert.strictEqual(typeof adapter.notifyImportFailed, 'undefined')
    ok('适配器不再有 askImportMode / notifyImportFailed')
  }

  console.log(`\n全部通过: ${passed} 项`)
  fs.rmSync(tmpRoot, { recursive: true, force: true })
  process.exit(0)
})().catch((error) => {
  console.error('\n✗ 失败:', error)
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch (_) {}
  process.exit(1)
})
