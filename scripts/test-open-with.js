/**
 * 系统「打开方式」集成测试 (决策77)
 *
 * 运行: node scripts/test-open-with.js   (退出码 0 = 全过; 纯 Node, 不依赖 electron)
 *
 * 覆盖:
 *   A. pickFileFromArgv   打包态/开发态/开关/file:// URI/目录/不存在
 *   B. 扩展名归一化 + 候选筛选 (含 platforms 过滤)
 *   C. handleOpenFile     不支持的类型 / 唯一候选 / 多候选 / 取消 /
 *                         已在数据目录 / 移动 / 仅复制 / 重名 / 内容相同复用 / 启动失败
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

// ---------- C. 主流程 ----------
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
    async askImportMode ({ fileName, pluginName }) {
      log.push(['import', fileName, pluginName])
      return script.import === undefined ? null : script.import
    },
    async notifyImportFailed (err) { log.push(['import-failed', err]) },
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
    libraryDirOf: (pluginId) => libDir(pluginId),
    launch: overrides.launch || (async (pluginId, relPath) => { launched.push([pluginId, relPath]) })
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

  // 4. 唯一候选 + 移动
  {
    const src = writeFile(path.join(outside, 'move-me.md'), '# move')
    const { result, dialog, launched } = await run(src, { import: 'move' })
    assert.ok(result.ok, JSON.stringify(result))
    assert.strictEqual(result.pluginId, 'fast-txt')
    assert.strictEqual(result.relPath, 'move-me.md')
    assert.strictEqual(fs.existsSync(src), false)
    assert.strictEqual(fs.readFileSync(path.join(libDir('fast-txt'), 'move-me.md'), 'utf8'), '# move')
    assert.deepStrictEqual(launched, [['fast-txt', 'move-me.md']])
    assert.deepStrictEqual(dialog.log.map((r) => r[0]), ['import'])
    ok('唯一候选跳过选择 + 移动进数据目录 + 删源')
  }

  // 5. 唯一候选 + 仅复制
  {
    const src = writeFile(path.join(outside, 'copy-me.txt'), 'copy')
    const { result } = await run(src, { import: 'copy' })
    assert.ok(result.ok)
    assert.strictEqual(fs.existsSync(src), true)
    assert.strictEqual(fs.readFileSync(path.join(libDir('fast-txt'), 'copy-me.txt'), 'utf8'), 'copy')
    ok('仅复制 → 源文件保留, 库里有一份')
  }

  // 6. 在询问处取消
  {
    const src = writeFile(path.join(outside, 'cancel-me.md'), 'x')
    const { result, launched } = await run(src, { import: null })
    assert.strictEqual(result.reason, 'cancelled')
    assert.strictEqual(fs.existsSync(src), true)
    assert.strictEqual(fs.existsSync(path.join(libDir('fast-txt'), 'cancel-me.md')), false)
    assert.strictEqual(launched.length, 0)
    ok('拒绝导入 → 取消, 文件与程序都不动')
  }

  // 7. 文件已在数据目录里 → 不问, 直接开
  {
    const inside = writeFile(path.join(libDir('fast-txt'), 'already.md'), 'in library')
    const { result, dialog } = await run(inside, {})
    assert.ok(result.ok)
    assert.strictEqual(result.relPath, 'already.md')
    assert.deepStrictEqual(dialog.log, [])
    ok('已在数据目录 → 跳过询问, 也没有任何弹窗')
  }

  // 8. 在数据目录的子目录里 → relPath 用 '/'
  {
    const inside = writeFile(path.join(libDir('fast-txt'), 'work', 'deep.md'), 'deep')
    const { result } = await run(inside, {})
    assert.strictEqual(result.relPath, 'work/deep.md')
    ok('子目录文件 → 相对路径 work/deep.md')
  }

  // 9. 多候选 → 按选择走对应子程序的数据目录
  {
    const manifests = [
      { id: 'fast-txt', name: 'FastTXT', fileTypes: ['.md'] },
      { id: 'note-alt', name: 'NoteAlt', fileTypes: ['.md'] }
    ]
    const src = writeFile(path.join(outside, 'pick.md'), 'pick')
    const { result, dialog, launched } = await run(src, { choose: 'note-alt', import: 'copy' }, { manifests })
    assert.ok(result.ok, JSON.stringify(result))
    assert.strictEqual(result.pluginId, 'note-alt')
    assert.deepStrictEqual(dialog.log[0], ['choose', 'pick.md', ['fast-txt', 'note-alt']])
    assert.strictEqual(fs.existsSync(path.join(libDir('note-alt'), 'pick.md')), true)
    assert.deepStrictEqual(launched, [['note-alt', 'pick.md']])
    ok('多候选 → 先问用哪个, 再进它自己的数据目录')
  }

  // 10. 多候选时取消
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

  // 11. 同名但内容不同 → 加 (2), 不覆盖
  {
    const libFile = writeFile(path.join(libDir('fast-txt'), 'dup.md'), 'old content')
    const src = writeFile(path.join(outside, 'dup.md'), 'new content')
    const { result } = await run(src, { import: 'copy' })
    assert.strictEqual(result.relPath, 'dup (2).md')
    assert.strictEqual(fs.readFileSync(libFile, 'utf8'), 'old content')
    assert.strictEqual(fs.readFileSync(path.join(libDir('fast-txt'), 'dup (2).md'), 'utf8'), 'new content')
    ok('重名不同内容 → 新建 "dup (2).md", 原文件不被覆盖')
  }

  // 12. 同名且内容相同 → 复用, 不复制不删源
  {
    const libFile = writeFile(path.join(libDir('fast-txt'), 'same.md'), 'identical')
    const src = writeFile(path.join(outside, 'same.md'), 'identical')
    const { result } = await run(src, { import: 'move' })
    assert.strictEqual(result.relPath, 'same.md')
    assert.strictEqual(fs.existsSync(src), true, '内容相同 → 不动原文件')
    assert.strictEqual(fs.readFileSync(libFile, 'utf8'), 'identical')
    const names = fs.readdirSync(libDir('fast-txt')).filter((n) => n.startsWith('same'))
    assert.deepStrictEqual(names, ['same.md'])
    ok('重复打开同一个文件 → 复用库里那份, 不产生副本')
  }

  // 13. 启动子程序失败
  {
    const src = writeFile(path.join(outside, 'boom.md'), 'x')
    const dialog = makeDialog({ import: 'copy' })
    const { deps } = makeDeps(dialog, {
      launch: async () => { throw new Error('插件正在另一个窗口中运行') }
    })
    const result = await ow.handleOpenFile(src, deps)
    assert.strictEqual(result.reason, 'launch-failed')
    assert.deepStrictEqual(dialog.log.map((r) => r[0]), ['import', 'launch-failed'])
    ok('子程序启动失败 → 提示 launch-failed (文件已入库, 不算丢失)')
  }

  // 14. importIntoLibrary 直接测: 非法文件名清洗
  {
    const dir = path.join(tmpRoot, 'sanitize')
    const src = writeFile(path.join(outside, 'a:b*c?.md'), 'sanitize')
    const res = ow.importIntoLibrary(src, dir, 'copy')
    assert.ok(res.ok)
    assert.strictEqual(res.relPath, 'a_b_c_.md')
    ok('importIntoLibrary: 文件名里的保留字符被替换')
  }

  // 15. isInside 边界: 前缀相同的兄弟目录不算在内
  {
    assert.strictEqual(ow.isInside('/a/file', '/a/file/b.md'), true)
    assert.strictEqual(ow.isInside('/a/file', '/a/file2/b.md'), false)
    ok('isInside: /a/file2 不算在 /a/file 内')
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

    fakeResponse = 0
    assert.strictEqual(await adapter.askImportMode({ fileName: 'a.md', pluginName: 'FastTXT' }), 'move')
    assert.deepStrictEqual(calls[calls.length - 1].opts.buttons, ['移动并打开', '仅复制并打开', '取消'])
    fakeResponse = 1
    assert.strictEqual(await adapter.askImportMode({ fileName: 'a.md', pluginName: 'FastTXT' }), 'copy')
    fakeResponse = 2
    assert.strictEqual(await adapter.askImportMode({ fileName: 'a.md', pluginName: 'FastTXT' }), null)
    ok('askImportMode: 三个按钮映射到 move / copy / null')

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
    fakeResponse = 2
    await enAdapter.askImportMode({ fileName: 'a.md', pluginName: 'FastTXT' })
    assert.deepStrictEqual(calls[calls.length - 1].opts.buttons, ['Move and open', 'Copy only and open', 'Cancel'])
    ok('英文界面用英文文案')
  }

  console.log(`\n全部通过: ${passed} 项`)
  fs.rmSync(tmpRoot, { recursive: true, force: true })
  process.exit(0)
})().catch((error) => {
  console.error('\n✗ 失败:', error)
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch (_) {}
  process.exit(1)
})
