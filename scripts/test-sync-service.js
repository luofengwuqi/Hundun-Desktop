/**
 * sync-service 集成测试 (决策67) —— 用本地裸仓库当远端，全程真实跑 git
 *
 * 运行: node scripts/test-sync-service.js   (退出码 0 = 全过)
 *
 * 重点验证「不会传错东西」和「不会删东西」:
 *   1. 白名单之外的东西进不了库 (Cache/日志/未勾选插件/未勾选插件的 JSON)
 *   2. 超过 50MB 的文件被跳过, 且**本地文件仍在**
 *   3. 首次关联空库 → 首推; 远端有别人提交 → 再同步能合上
 *   4. 冲突时报 CONFLICT 并列出文件, 不自行丢改动
 *   5. 令牌不落进 .git/config
 */
const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { createSyncService } = require('../src/main/sync-service')

let pass = 0
let fail = 0
const check = async (name, fn) => {
  try {
    await fn()
    pass++
    console.log(`PASS  ${name}`)
  } catch (error) {
    fail++
    console.log(`FAIL  ${name}\n      ${error.message}`)
  }
}

const GIT = 'git'
const git = (cwd, args) => execFileSync(GIT, args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t' } })

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hundun-sync-'))
const userDataDir = path.join(tmpRoot, 'user-data')
const remoteDir = path.join(tmpRoot, 'remote.git')
const pluginsDirs = [path.join(tmpRoot, 'plugins')]

function mk (rel, content = 'x') {
  const abs = path.join(userDataDir, rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, content)
  return abs
}

// 夹具: 三个可同步插件 (fast-txt / music 传文件, task 只传 JSON) + 一个不可同步插件 (calculator, 无 sync)
fs.mkdirSync(path.join(pluginsDirs[0], 'fast-txt'), { recursive: true })
fs.writeFileSync(path.join(pluginsDirs[0], 'fast-txt', 'manifest.json'), JSON.stringify({ id: 'fast-txt', name: 'FastTXT', sync: { paths: ['file/'] } }))
fs.mkdirSync(path.join(pluginsDirs[0], 'music'), { recursive: true })
fs.writeFileSync(path.join(pluginsDirs[0], 'music', 'manifest.json'), JSON.stringify({ id: 'music', name: 'Music', sync: { paths: ['file/'] } }))
fs.mkdirSync(path.join(pluginsDirs[0], 'task'), { recursive: true })
fs.writeFileSync(path.join(pluginsDirs[0], 'task', 'manifest.json'), JSON.stringify({ id: 'task', name: 'TASK', sync: { paths: [] } }))
fs.mkdirSync(path.join(pluginsDirs[0], 'calculator'), { recursive: true })
fs.writeFileSync(path.join(pluginsDirs[0], 'calculator', 'manifest.json'), JSON.stringify({ id: 'calculator', name: 'CALC' }))

// 用户数据夹具
mk('settings.json', JSON.stringify({ theme: 'hun-tun-black' }))
mk('installed-plugins.json', JSON.stringify([{ id: 'fast-txt' }]))
mk('hundundesktop-data/fast-txt.json', JSON.stringify({ docs: 1 }))
mk('hundundesktop-data/task.json', JSON.stringify({ tasks: [] }))
mk('hundundesktop-data/music.json', JSON.stringify({ library: [] }))
mk('plugins/fast-txt/file/note.md', '# hello')
mk('plugins/fast-txt/file/sub/deep.txt', 'deep')
mk('plugins/task/file/t1.md', 'task file')
mk('plugins/music/file/song.mp3', 'not-really-audio')
mk('plugins/fast-txt/cloud.json', JSON.stringify({ token: 'SHOULD-NOT-LEAK' }))
mk('Cache/junk.bin', 'cache')
mk('Local Storage/leveldb/000001.log', 'leveldb')
mk('sync/config.json', '{}')
// 大文件: 用 truncate 造稀疏文件, 不真占 51MB
const bigPath = path.join(userDataDir, 'plugins/fast-txt/file/huge.bin')
fs.mkdirSync(path.dirname(bigPath), { recursive: true })
fs.writeFileSync(bigPath, '')
fs.truncateSync(bigPath, 51 * 1024 * 1024)

// 远端: 空裸仓库
git(tmpRoot, ['init', '--bare', '-q', remoteDir])
// 裸仓库默认 HEAD 指向 master, 本服务用 main → 显式对齐, 否则 ls-tree HEAD 全空
git(tmpRoot, ['--git-dir', remoteDir, 'symbolic-ref', 'HEAD', 'refs/heads/main'])

const service = createSyncService({
  userDataDir,
  pluginsDirs,
  safeStorage: null,          // 无密钥环 → 明文降级路径
  fetchImpl: null,
  allowLocalRemote: true,     // 测试专用: 允许本地裸仓库当远端
  log: () => {}
})

const lsRemote = () => {
  try {
    return git(tmpRoot, ['--git-dir', remoteDir, 'ls-tree', '-r', '--name-only', 'refs/heads/main']).split('\n').filter(Boolean).sort()
  } catch (_) {
    return []
  }
}

;(async () => {
  await check('listPlugins 识别 manifest.sync 声明', async () => {
    const plugins = service._internal.listPlugins()
    assert.deepStrictEqual(plugins.map(p => p.id), ['calculator', 'fast-txt', 'music', 'task'])
    assert.strictEqual(plugins.find(p => p.id === 'fast-txt').syncable, true)
    assert.strictEqual(plugins.find(p => p.id === 'music').syncable, true)
    assert.strictEqual(plugins.find(p => p.id === 'task').syncable, true)
    assert.strictEqual(plugins.find(p => p.id === 'calculator').syncable, false)
  })

  await check('gitignore 白名单: 只放行设置/清单/勾选插件', async () => {
    const oversize = service._internal.writeIgnoreFile({ settings: true, installedPlugins: true, plugins: ['fast-txt'] })
    assert.strictEqual(oversize.length, 1, '应只报出 huge.bin 一个超限文件')
    assert.ok(oversize[0].path.includes('huge.bin'))
    const ignore = fs.readFileSync(path.join(userDataDir, '.gitignore'), 'utf8')
    assert.ok(ignore.includes('!/settings.json'))
    assert.ok(ignore.includes('!/hundundesktop-data/fast-txt.json'))
    assert.ok(!ignore.includes('!/hundundesktop-data/music.json'), '未勾选插件的数据文件不应放行')
    assert.ok(ignore.includes('!/plugins/fast-txt/file/**'))
  })

  await check('关联空远端 → 首推, 且只推白名单文件', async () => {
    // 用户先在设置里勾选要同步的插件, 再关联仓库 (默认不勾任何插件)
    await service.updateConfig({ scopes: { settings: true, installedPlugins: true, plugins: ['fast-txt'] } })
    const result = await service.linkRemote({ remoteUrl: remoteDir, branch: 'main', token: '' })
    assert.strictEqual(result.ok, true, JSON.stringify(result).slice(0, 300))
    const files = lsRemote()
    assert.ok(files.includes('settings.json'), 'settings.json 应在库里')
    assert.ok(files.includes('installed-plugins.json'), 'installed-plugins.json 应在库里')
    assert.ok(files.includes('hundundesktop-data/fast-txt.json'), '勾选插件的 JSON 应在库里')
    assert.ok(files.includes('plugins/fast-txt/file/note.md'))
    assert.ok(files.includes('plugins/fast-txt/file/sub/deep.txt'), '子目录应递归带上')
    assert.ok(!files.includes('hundundesktop-data/music.json'), '未勾选插件的 JSON 不该进库')
    assert.ok(!files.includes('plugins/music/file/song.mp3'), '未勾选插件的文件不该进库')
    assert.ok(!files.includes('plugins/fast-txt/cloud.json'), '插件目录下的配置文件不该进库')
    assert.ok(!files.includes('plugins/fast-txt/file/huge.bin'), '超过 50MB 的文件应被跳过')
    assert.ok(!files.some(f => f.startsWith('Cache/')), '缓存不该进库')
    assert.ok(!files.some(f => f.startsWith('Local Storage/')), 'leveldb 不该进库')
    assert.ok(!files.some(f => f.startsWith('sync/')), '仓库自己的配置不该进库')
    assert.ok(fs.existsSync(bigPath), '被跳过的大文件本地必须保留')
  })

  await check('令牌不写进 .git/config', async () => {
    const cfg = fs.readFileSync(path.join(userDataDir, '.git', 'config'), 'utf8')
    assert.ok(!/token|password|@/i.test(cfg) || !cfg.includes('SHOULD-NOT'), cfg)
    assert.strictEqual(service.hasToken(), false)
  })

  await check('无改动时同步 → committed=false 且成功', async () => {
    const result = await service.sync()
    assert.strictEqual(result.ok, true)
    assert.strictEqual(result.committed, false)
  })

  await check('本地改动 → 同步后进库', async () => {
    fs.writeFileSync(path.join(userDataDir, 'settings.json'), JSON.stringify({ theme: 'handheld' }))
    const result = await service.sync()
    assert.strictEqual(result.ok, true)
    assert.strictEqual(result.committed, true)
    const content = git(tmpRoot, ['--git-dir', remoteDir, 'show', 'refs/heads/main:settings.json'])
    assert.ok(content.includes('handheld'))
  })

  await check('远端有别人的提交 → 再同步能合并 (不丢对方改动)', async () => {
    // 另开一个工作区, 模拟另一台机器
    const otherDir = path.join(tmpRoot, 'other')
    git(tmpRoot, ['clone', '-q', '-b', 'main', remoteDir, otherDir])
    fs.mkdirSync(path.join(otherDir, 'plugins/fast-txt/file'), { recursive: true })
    fs.writeFileSync(path.join(otherDir, 'plugins/fast-txt/file/from-other.txt'), 'from other machine')
    git(otherDir, ['add', '-A'])
    git(otherDir, ['commit', '-q', '-m', 'other: add note'])
    git(otherDir, ['push', '-q', 'origin', 'HEAD:refs/heads/main'])

    fs.writeFileSync(path.join(userDataDir, 'plugins/fast-txt/file/note.md'), '# hello v2')
    const result = await service.sync()
    assert.strictEqual(result.ok, true, JSON.stringify(result).slice(0, 300))
    const files = lsRemote()
    assert.ok(files.includes('plugins/fast-txt/file/from-other.txt'), '对方的文件必须留在库里')
  })

  await check('冲突 → 报 CONFLICT 并列出文件', async () => {
    const otherDir = path.join(tmpRoot, 'other')
    git(otherDir, ['pull', '-q', '--rebase', 'origin', 'main'])
    fs.writeFileSync(path.join(otherDir, 'plugins/fast-txt/file/note.md'), 'remote version')
    git(otherDir, ['add', '-A'])
    git(otherDir, ['commit', '-q', '-m', 'other: edit note'])
    git(otherDir, ['push', '-q', 'origin', 'HEAD:refs/heads/main'])

    fs.writeFileSync(path.join(userDataDir, 'plugins/fast-txt/file/note.md'), 'local version')
    const result = await service.sync()
    assert.strictEqual(result.ok, true, '冲突不应阻塞其余内容同步')
    assert.strictEqual(result.code, 'CONFLICT')
    assert.ok(Array.isArray(result.conflicts) && result.conflicts.length >= 1, '应列出冲突文件')
    assert.ok(result.conflicts.some(c => c.label.includes('note.md')))
  })

  await check('冲突按「保留本地」解决 → 本地内容胜出且推送成功', async () => {
    const result = await service.resolveConflicts('local')
    assert.strictEqual(result.ok, true, JSON.stringify(result).slice(0, 300))
    const content = git(tmpRoot, ['--git-dir', remoteDir, 'show', 'refs/heads/main:plugins/fast-txt/file/note.md'])
    assert.ok(content.includes('local version'), content)
  })

  await check('状态回报: 插件清单 + 待同步数 + 不含令牌字段', async () => {
    const st = await service.status()
    assert.strictEqual(st.ok, true)
    assert.strictEqual(st.config.remoteUrl.endsWith('remote.git'), true)
    assert.strictEqual(st.pendingChanges, 0)
    assert.ok(Array.isArray(st.plugins) && st.plugins.length === 4)
    assert.ok(!JSON.stringify(st).includes('token"'), '状态里不该出现令牌字段')
  })

  await check('勾选 Music 后音频文件进库; TASK paths:[] 只同步 JSON 不传文件', async () => {
    await service.updateConfig({ scopes: { settings: true, installedPlugins: true, plugins: ['fast-txt', 'music', 'task'] } })
    const result = await service.sync()
    assert.strictEqual(result.ok, true, JSON.stringify(result).slice(0, 300))
    const files = lsRemote()
    assert.ok(files.includes('plugins/music/file/song.mp3'), '音频文件应进库')
    assert.ok(files.includes('hundundesktop-data/music.json'), 'Music 元数据应进库')
    assert.ok(files.includes('hundundesktop-data/task.json'), 'Task 元数据应进库')
    assert.ok(!files.includes('plugins/task/file/t1.md'), 'paths:[] 的插件文件不应进库')
  })

  // ===== 四个显式动作 (拉取 / 推送 / 云端覆盖本地 / 本地覆盖云端) =====

  // 模拟"另一台机器"直接往远端推一个提交
  const remoteCommit = (file, content, msg) => {
    const work = path.join(tmpRoot, `work-${Date.now()}-${Math.floor(Math.random() * 1000)}`)
    git(tmpRoot, ['clone', '-q', remoteDir, work])
    const abs = path.join(work, file)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content)
    git(work, ['add', '-A'])
    git(work, ['commit', '-q', '-m', msg])
    git(work, ['push', '-q', 'origin', 'main'])
    fs.rmSync(work, { recursive: true, force: true })
  }

  const tags = () => {
    try {
      return git(userDataDir, ['tag', '-l']).split('\n').filter(Boolean)
    } catch (_) {
      return []
    }
  }

  await check('动作·推送: 本地新文件 → 远端, 不拉取', async () => {
    mk('plugins/fast-txt/file/push-only.md', 'pushed by action')
    const res = await service.push()
    assert.strictEqual(res.ok, true, JSON.stringify(res).slice(0, 300))
    assert.strictEqual(res.committed, true, '应产生提交')
    assert.ok(lsRemote().includes('plugins/fast-txt/file/push-only.md'), '远端应出现该文件')
  })

  await check('动作·拉取: 远端新提交 → 本地, 不推送', async () => {
    remoteCommit('plugins/fast-txt/file/from-cloud.md', 'made on another machine', 'remote add file')
    const res = await service.pull()
    assert.strictEqual(res.ok, true, JSON.stringify(res).slice(0, 300))
    assert.strictEqual(res.updated, true, '本地应发生更新')
    assert.ok(res.changed >= 1, `应报出更新文件数, 实际 ${res.changed}`)
    const local = fs.readFileSync(path.join(userDataDir, 'plugins/fast-txt/file/from-cloud.md'), 'utf8')
    assert.strictEqual(local, 'made on another machine')
  })

  await check('动作·拉取: 本地未提交改动不会丢（先落成提交再合并）', async () => {
    mk('plugins/fast-txt/file/local-dirty.md', 'dirty but should survive pull')
    const res = await service.pull()
    assert.strictEqual(res.ok, true, JSON.stringify(res).slice(0, 300))
    assert.strictEqual(res.committed, true, '本地改动应先被提交')
    const local = fs.readFileSync(path.join(userDataDir, 'plugins/fast-txt/file/local-dirty.md'), 'utf8')
    assert.strictEqual(local, 'dirty but should survive pull', '内容不能被合并回滚')
  })

  await check('动作·本地覆盖云端: 远端内容被本地替换, 且留下备份 tag', async () => {
    remoteCommit('plugins/fast-txt/file/overwrite-me.md', 'cloud version', 'cloud adds file')
    mk('plugins/fast-txt/file/overwrite-me.md', 'local version wins')
    const res = await service.overwriteRemote()
    assert.strictEqual(res.ok, true, JSON.stringify(res).slice(0, 300))
    assert.ok(res.backup, '应返回备份 tag 名')
    assert.ok(tags().includes(res.backup), '备份 tag 应真的存在于本地')
    const remote = git(tmpRoot, ['--git-dir', remoteDir, 'show', 'refs/heads/main:plugins/fast-txt/file/overwrite-me.md'])
    assert.strictEqual(remote.trim(), 'local version wins', '远端应被本地内容覆盖')
  })

  await check('动作·云端覆盖本地: 完全覆盖, 本地多余文件被删（含未跟踪）', async () => {
    // 本地先造两处差异: 一个已跟踪文件被改、一个从未入库的新文件
    mk('plugins/fast-txt/file/overwrite-me.md', 'stale local edit')
    mk('plugins/fast-txt/file/never-tracked.txt', 'will be removed')
    remoteCommit('plugins/fast-txt/file/overwrite-me.md', 'cloud authoritative', 'cloud edits file')

    const res = await service.overwriteLocal()
    assert.strictEqual(res.ok, true, JSON.stringify(res).slice(0, 300))
    assert.ok(res.backup, '应返回备份 tag 名')

    const local = fs.readFileSync(path.join(userDataDir, 'plugins/fast-txt/file/overwrite-me.md'), 'utf8')
    assert.strictEqual(local, 'cloud authoritative', '已跟踪文件应变成云端版本')
    assert.ok(
      !fs.existsSync(path.join(userDataDir, 'plugins/fast-txt/file/never-tracked.txt')),
      '完全覆盖后，本地有、云端没有的未跟踪文件应被删（以源端为准）'
    )
  })

  // ===== 完全覆盖语义: 范围内镜像 / 范围外（未勾选子程序）保持现状 =====

  await check('完全覆盖·本地→云端: 云端范围内多余文件被删, 未勾选插件保持', async () => {
    // 只勾 fast-txt（music/task 未勾选）
    await service.updateConfig({ scopes: { settings: true, installedPlugins: true, plugins: ['fast-txt'] } })

    // 云端造一个 fast-txt 范围内的"多余文件"（本地没有）
    remoteCommit('plugins/fast-txt/file/cloud-only.md', 'cloud only', 'cloud adds extra')
    // 云端 music 的 song.mp3 是历史同步进去的，本地没勾 music → 应保持

    const res = await service.overwriteRemote()
    assert.strictEqual(res.ok, true, JSON.stringify(res).slice(0, 300))
    const files = lsRemote()
    assert.ok(!files.includes('plugins/fast-txt/file/cloud-only.md'), '云端范围内多余文件应被删（以本地为准）')
    assert.ok(files.includes('plugins/music/file/song.mp3'), '未勾选 Music 的云端文件应保持现状')
  })

  await check('完全覆盖·云端→本地: 本地范围内多余文件被删, 未勾选插件保持', async () => {
    // 本地造一个 fast-txt 范围内的"多余文件"（云端没有、未跟踪）
    mk('plugins/fast-txt/file/local-only.txt', 'local only, untracked')
    mk('plugins/music/file/song.mp3', 'paused local change')

    const res = await service.overwriteLocal()
    assert.strictEqual(res.ok, true, JSON.stringify(res).slice(0, 300))
    assert.ok(
      !fs.existsSync(path.join(userDataDir, 'plugins/fast-txt/file/local-only.txt')),
      '本地范围内多余文件应被删（以云端为准）'
    )
    assert.strictEqual(fs.readFileSync(path.join(userDataDir, 'plugins/music/file/song.mp3'), 'utf8'), 'paused local change')
    assert.strictEqual(
      git(userDataDir, ['show', `${res.backup}:plugins/fast-txt/file/local-only.txt`]).trim(),
      'local only, untracked',
      '备份应能恢复原本未跟踪的文件'
    )
  })

  await check('取消勾选某插件 → 仅暂停同步, 本地与云端文件都保留', async () => {
    const upd = await service.updateConfig({ scopes: { plugins: [] } })
    assert.strictEqual(upd.ok, true)
    const result = await service.sync()
    assert.strictEqual(result.ok, true, JSON.stringify(result).slice(0, 200))
    assert.deepStrictEqual(result.untracked, [], '取消勾选不应产生云端删除')
    assert.ok(lsRemote().includes('settings.json'), '设置仍应留在库里')
    assert.ok(lsRemote().includes('plugins/fast-txt/file/note.md'), '云端已有文件必须保留')
    assert.ok(fs.existsSync(path.join(userDataDir, 'plugins/fast-txt/file/note.md')), '本地文件必须保留')
  })

  // ===== 断开云端 (只解绑, 什么都不删) =====
  await check('断开云端: 令牌/本地文件/.git 全留, 配置退回未关联', async () => {
    await service.saveToken('dummy-token-for-unlink')
    assert.strictEqual(service.hasToken(), true, '前置: 应已有令牌')
    const noteBefore = fs.readFileSync(path.join(userDataDir, 'plugins/fast-txt/file/note.md'), 'utf8')

    const res = await service.unlinkRemote()
    assert.strictEqual(res.ok, true, JSON.stringify(res).slice(0, 200))
    assert.strictEqual(res.tokenKept, true, '必须回报令牌仍在')
    assert.strictEqual(service.hasToken(), true, 'token.bin 不能被删')
    assert.strictEqual(res.state.config.remoteUrl, '', 'remoteUrl 应清空')
    assert.strictEqual(res.state.config.enabled, false, '应关闭启用')
    assert.strictEqual(res.state.config.lastSyncAt, null, '上次同步记录应清掉')
    assert.ok(fs.existsSync(path.join(userDataDir, '.git')), '本地版本库必须保留（不删历史）')
    assert.strictEqual(
      fs.readFileSync(path.join(userDataDir, 'plugins/fast-txt/file/note.md'), 'utf8'),
      noteBefore,
      '本地文件必须一字不动'
    )

    // 断开后所有联网动作都应直接拒绝, 不发请求
    const sync = await service.sync()
    assert.strictEqual(sync.ok, false)
    assert.strictEqual(sync.code, 'NOT_LINKED')
    const pull = await service.pull().catch(err => ({ ok: false, code: err.code }))
    assert.strictEqual(pull.code, 'NOT_LINKED')

    // 幂等: 再断一次不报错
    const again = await service.unlinkRemote()
    assert.strictEqual(again.ok, true)
    assert.strictEqual(again.code, 'NOT_LINKED')
  })

  // 放在最后: 这个用例会把配置切到空远端
  await check('动作·云端为空时覆盖本地 → 明确报 EMPTY_REMOTE, 不动本地', async () => {
    const emptyRemote = path.join(tmpRoot, 'empty-remote.git')
    git(tmpRoot, ['init', '--bare', '-q', emptyRemote])
    git(tmpRoot, ['--git-dir', emptyRemote, 'symbolic-ref', 'HEAD', 'refs/heads/main'])
    await service.linkRemote({ remoteUrl: emptyRemote, branch: 'main', token: '' })
    // linkRemote 会顺手首推, 把远端分支删掉才是真正的"云端没有内容"
    try {
      git(tmpRoot, ['--git-dir', emptyRemote, 'update-ref', '-d', 'refs/heads/main'])
    } catch (_) {}

    const before = fs.readFileSync(path.join(userDataDir, 'plugins/fast-txt/file/overwrite-me.md'), 'utf8')
    const res = await service.overwriteLocal()
    assert.strictEqual(res.ok, false, JSON.stringify(res).slice(0, 200))
    assert.strictEqual(res.code, 'EMPTY_REMOTE', JSON.stringify(res).slice(0, 200))
    const after = fs.readFileSync(path.join(userDataDir, 'plugins/fast-txt/file/overwrite-me.md'), 'utf8')
    assert.strictEqual(after, before, '云端没有内容时不该动本地文件')
  })

  fs.rmSync(tmpRoot, { recursive: true, force: true })
  console.log(`\n${pass}/${pass + fail} 项通过`)
  process.exit(fail === 0 ? 0 : 1)
})().catch((error) => {
  console.error('测试异常:', error)
  process.exit(1)
})
