const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { createSyncService } = require('../src/main/sync-service')
const { FastImageService } = require('../src/main/fast-image-service')
const { fastImageEditKey, legacyEditKey } = require('../src/main/fast-image-paths')
const { sha256 } = require('../src/main/sync-merge')
const gitService = require('../src/main/git-service')

let pass = 0
let fail = 0
const check = async (name, fn) => {
  try {
    await fn()
    pass++
    console.log(`PASS  ${name}`)
  } catch (error) {
    fail++
    console.log(`FAIL  ${name}\n      ${error.stack || error.message}`)
  }
}

const GIT = 'git'
const git = (cwd, args) => execFileSync(GIT, args, {
  cwd,
  encoding: 'utf8',
  env: {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_AUTHOR_NAME: 'T',
    GIT_AUTHOR_EMAIL: 't@t',
    GIT_COMMITTER_NAME: 'T',
    GIT_COMMITTER_EMAIL: 't@t'
  }
})

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hundun-collection-'))
const remoteDir = path.join(tmpRoot, 'remote.git')
const pluginsDir = path.join(tmpRoot, 'plugins')
const rootA = path.join(tmpRoot, 'A')
const rootB = path.join(tmpRoot, 'B')

const writeManifest = (id, name, extra = {}) => {
  const dir = path.join(pluginsDir, id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ id, name, ...extra }))
}
writeManifest('fast-txt', 'FastTXT', { sync: { paths: ['file/'] } })
writeManifest('fast-image', 'FastImage', {
  sync: {
    paths: ['file/', 'edits/', 'assets/'],
    ignore: ['.trash/', 'file/.trash/', 'file/.order.json', 'recent.json', 'edits/*-recovery-*'],
    documents: { library: 'file/', edits: 'edits/', assets: 'assets/', extensions: ['png', 'jpg', 'jpeg', 'pdf'] }
  }
})

const mk = (root, rel, content = 'x') => {
  const abs = path.join(root, rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  if (Buffer.isBuffer(content)) fs.writeFileSync(abs, content)
  else fs.writeFileSync(abs, content)
  return abs
}

git(tmpRoot, ['init', '--bare', '-q', remoteDir])
git(tmpRoot, ['--git-dir', remoteDir, 'symbolic-ref', 'HEAD', 'refs/heads/main'])

const makeService = (root) => createSyncService({
  userDataDir: root,
  pluginsDirs: [pluginsDir],
  safeStorage: null,
  fetchImpl: null,
  allowLocalRemote: true,
  log: () => {}
})

const serviceA = makeService(rootA)
const serviceB = makeService(rootB)

const lsRemote = () => {
  try {
    return git(tmpRoot, ['--git-dir', remoteDir, 'ls-tree', '-r', '--name-only', 'refs/heads/main'])
      .split('\n').filter(Boolean).sort()
  } catch (_) {
    return []
  }
}

const remoteShow = (file) => git(tmpRoot, ['--git-dir', remoteDir, 'show', `refs/heads/main:${file}`])

const baseScopes = { settings: false, installedPlugins: false, plugins: ['fast-txt'] }
const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const png1 = Buffer.concat([pngSig, Buffer.from('version-1')])
const png2 = Buffer.concat([pngSig, Buffer.from('version-2')])

;(async () => {
  mk(rootA, 'plugins/fast-txt/file/A.txt', 'A')
  mk(rootA, 'plugins/fast-txt/file/B.txt', 'B')
  mk(rootA, 'plugins/fast-txt/file/C.txt', 'C1')
  await serviceA.updateConfig({ scopes: baseScopes })
  await serviceA.linkRemote({ remoteUrl: remoteDir, branch: 'main', token: '' })

  await check('关联仓库时自动合并: 云端 ABC + 本地 D → ABCD', async () => {
    await serviceB.updateConfig({ scopes: baseScopes })
    mk(rootB, 'plugins/fast-txt/file/D.txt', 'D')
    const linked = await serviceB.linkRemote({ remoteUrl: remoteDir, branch: 'main', token: '' })
    assert.strictEqual(linked.ok, true, JSON.stringify(linked).slice(0, 400))
    const files = lsRemote()
    assert.ok(files.includes('plugins/fast-txt/file/A.txt'))
    assert.ok(files.includes('plugins/fast-txt/file/B.txt'))
    assert.ok(files.includes('plugins/fast-txt/file/C.txt'))
    assert.ok(files.includes('plugins/fast-txt/file/D.txt'))
    assert.strictEqual(fs.readFileSync(path.join(rootB, 'plugins/fast-txt/file/D.txt'), 'utf8'), 'D')
    assert.strictEqual(fs.readFileSync(path.join(rootB, 'plugins/fast-txt/file/A.txt'), 'utf8'), 'A')
    assert.strictEqual(fs.readFileSync(path.join(rootB, 'plugins/fast-txt/file/C.txt'), 'utf8'), 'C1')
  })

  await check('双端第一次同步后基线一致', async () => {
    const a = await serviceA.sync()
    assert.strictEqual(a.ok, true)
    assert.strictEqual(fs.readFileSync(path.join(rootA, 'plugins/fast-txt/file/D.txt'), 'utf8'), 'D')
  })

  await check('首次关联也逐项冲突，不拦截无冲突的文件上传', async () => {
    const rootC = path.join(tmpRoot, 'C')
    const serviceC = makeService(rootC)
    mk(rootC, 'plugins/fast-txt/file/C.txt', 'independent C')
    mk(rootC, 'plugins/fast-txt/file/independent.txt', 'independent file')
    await serviceC.updateConfig({ scopes: baseScopes })
    const linked = await serviceC.linkRemote({ remoteUrl: remoteDir, branch: 'main', token: '' })
    assert.strictEqual(linked.code, 'CONFLICT')
    assert.strictEqual(linked.conflicts.length, 1)
    assert.strictEqual(linked.conflicts[0].reason, 'both-added')
    assert.strictEqual(remoteShow('plugins/fast-txt/file/C.txt'), 'C1')
    assert.strictEqual(remoteShow('plugins/fast-txt/file/independent.txt'), 'independent file')
    await serviceC.resolveConflicts({ id: linked.conflicts[0].id, strategy: 'cloud' })
  })

  let conflictId = ''
  await check('并发修改: C 冲突, D/E 等非冲突内容照常同步', async () => {
    fs.writeFileSync(path.join(rootB, 'plugins/fast-txt/file/C.txt'), 'C2')
    mk(rootB, 'plugins/fast-txt/file/E.txt', 'E')
    const b = await serviceB.sync()
    assert.strictEqual(b.ok, true)
    assert.deepStrictEqual(b.conflicts, [])

    fs.writeFileSync(path.join(rootA, 'plugins/fast-txt/file/C.txt'), 'C1b')
    const a = await serviceA.sync()
    assert.strictEqual(a.ok, true)
    assert.strictEqual(a.code, 'CONFLICT')
    assert.strictEqual(a.conflicts.length, 1)
    assert.ok(a.conflicts[0].label.includes('C.txt'))
    conflictId = a.conflicts[0].id
    assert.strictEqual(fs.readFileSync(path.join(rootA, 'plugins/fast-txt/file/C.txt'), 'utf8'), 'C1b', '本地冲突文件保持原样')
    assert.strictEqual(fs.readFileSync(path.join(rootA, 'plugins/fast-txt/file/E.txt'), 'utf8'), 'E', '非冲突项应已下载')
    assert.strictEqual(remoteShow('plugins/fast-txt/file/C.txt'), 'C2', '云端保留自己的版本')
    assert.ok(lsRemote().includes('plugins/fast-txt/file/E.txt'))
    const log = git(rootA, ['log', '--format=%s', '-1'])
    assert.ok(!log.includes('CONFLICT'))
  })

  await check('待处理冲突随仓库同步到另一台设备，且直接同步不会覆盖双方候选', async () => {
    const b = await serviceB.sync()
    assert.strictEqual(b.ok, true)
    assert.strictEqual(b.code, 'CONFLICT')
    assert.strictEqual(b.conflicts.length, 1)
    assert.strictEqual(b.conflicts[0].id, conflictId)
    assert.strictEqual(b.conflicts[0].localExists, true)
    assert.strictEqual(b.conflicts[0].cloudExists, true)
    assert.strictEqual(fs.readFileSync(path.join(rootB, 'plugins/fast-txt/file/C.txt'), 'utf8'), 'C2')
    // 再同步一次不应把记录中的另一端候选覆盖成当前文件
    const again = await serviceB.sync()
    assert.strictEqual(again.conflicts[0].id, conflictId)
  })

  await check('“稍后处理”不改变冲突状态', async () => {
    const deferred = await serviceB.resolveConflicts({ id: conflictId, strategy: 'later' })
    assert.strictEqual(deferred.ok, true)
    assert.strictEqual(deferred.code, 'DEFERRED')
    assert.strictEqual(deferred.conflicts.length, 1)
  })

  await check('跨设备逐项裁决: 选定候选后只解决该项并推送', async () => {
    const resolved = await serviceB.resolveConflicts({ id: conflictId, strategy: 'local' })
    assert.strictEqual(resolved.ok, true, JSON.stringify(resolved).slice(0, 400))
    assert.strictEqual(resolved.resolved.length, 1)
    assert.strictEqual(resolved.conflicts.length, 0)
    assert.strictEqual(remoteShow('plugins/fast-txt/file/C.txt'), 'C1b')
    const a = await serviceA.sync()
    assert.strictEqual(a.conflicts.length, 0)
    assert.strictEqual(fs.readFileSync(path.join(rootA, 'plugins/fast-txt/file/C.txt'), 'utf8'), 'C1b')
  })

  await check('删除会传播到另一台设备', async () => {
    fs.unlinkSync(path.join(rootA, 'plugins/fast-txt/file/D.txt'))
    const a = await serviceA.sync()
    assert.strictEqual(a.ok, true)
    assert.ok(!lsRemote().includes('plugins/fast-txt/file/D.txt'))
    const b = await serviceB.sync()
    assert.strictEqual(b.ok, true)
    assert.ok(!fs.existsSync(path.join(rootB, 'plugins/fast-txt/file/D.txt')))
  })

  await check('删除与修改相撞 → 冲突，不能静默删除修改版', async () => {
    mk(rootA, 'plugins/fast-txt/file/F.txt', 'F1')
    await serviceA.sync()
    await serviceB.sync()
    fs.unlinkSync(path.join(rootA, 'plugins/fast-txt/file/F.txt'))
    fs.writeFileSync(path.join(rootB, 'plugins/fast-txt/file/F.txt'), 'F2')
    const b = await serviceB.sync()
    assert.strictEqual(b.ok, true)
    assert.strictEqual(b.code, 'OK')
    const a = await serviceA.sync()
    assert.strictEqual(a.code, 'CONFLICT')
    assert.ok(a.conflicts.some(c => c.label.includes('F.txt')))
    assert.strictEqual(remoteShow('plugins/fast-txt/file/F.txt'), 'F2')
    assert.ok(!fs.existsSync(path.join(rootA, 'plugins/fast-txt/file/F.txt')))
  })

  await check('解析删除/修改冲突为保留本地删除后，修改版被同步删除', async () => {
    const conflict = (await serviceA.status()).conflicts.find(item => item.label.includes('F.txt'))
    const resolved = await serviceA.resolveConflicts({ id: conflict.id, strategy: 'local' })
    assert.strictEqual(resolved.ok, true)
    assert.ok(!lsRemote().includes('plugins/fast-txt/file/F.txt'))
    await serviceB.sync()
    assert.ok(!fs.existsSync(path.join(rootB, 'plugins/fast-txt/file/F.txt')))
  })

  await check('取消勾选只暂停同步: 本地和云端已有文件都不删除', async () => {
    const beforeRemote = lsRemote()
    await serviceA.updateConfig({ scopes: { settings: false, installedPlugins: false, plugins: [] } })
    const a = await serviceA.sync()
    assert.strictEqual(a.ok, true)
    const afterRemote = lsRemote()
    for (const file of beforeRemote) assert.ok(afterRemote.includes(file), `${file} 不应从云端消失`)
    assert.ok(fs.existsSync(path.join(rootA, 'plugins/fast-txt/file/A.txt')))
    assert.ok(fs.existsSync(path.join(rootA, 'plugins/fast-txt/file/C.txt')))
  })

  await check('双端文本改名都作为新文件，旧文件仍留在集合中', async () => {
    await serviceA.updateConfig({ scopes: baseScopes })
    const folder = 'plugins/fast-txt/file/'
    const first = mk(rootA, `${folder}rename-first.txt`, 'first')
    const second = mk(rootA, `${folder}rename-second.txt`, 'second')
    await serviceA.sync()
    await serviceB.sync()
    fs.renameSync(first, path.join(rootA, `${folder}first-new.txt`))
    fs.renameSync(path.join(rootB, `${folder}rename-second.txt`), path.join(rootB, `${folder}second-new.txt`))
    await serviceB.sync()
    const synced = await serviceA.sync()
    assert.deepStrictEqual(synced.conflicts, [])
    for (const file of [first, second, path.join(rootA, `${folder}first-new.txt`), path.join(rootA, `${folder}second-new.txt`)]) {
      assert.ok(fs.existsSync(file), file)
    }
  })

  await check('检测到冲突的设备手动对齐云端后，冲突自动收敛', async () => {
    const rel = 'plugins/fast-txt/file/converge.txt'
    mk(rootA, rel, 'first')
    await serviceA.sync()
    await serviceB.sync()
    mk(rootA, rel, 'mine')
    mk(rootB, rel, 'theirs')
    await serviceB.sync()
    assert.strictEqual((await serviceA.sync()).code, 'CONFLICT')
    assert.strictEqual((await serviceB.sync()).code, 'CONFLICT')
    mk(rootA, rel, 'theirs')
    assert.strictEqual((await serviceA.sync()).code, 'OK')
    assert.deepStrictEqual((await serviceB.sync()).conflicts, [])
  })

  await check('目标被同名目录占用时，同步不会推送或部分覆盖本地', async () => {
    const folder = 'plugins/fast-txt/file/'
    mk(rootA, `${folder}blocked.txt`, 'cloud')
    mk(rootA, `${folder}alongside.txt`, 'cloud-only')
    await serviceA.sync()
    mk(rootB, `${folder}local-only-before-failure.txt`, 'local')
    fs.mkdirSync(path.join(rootB, `${folder}blocked.txt`))
    await assert.rejects(serviceB.sync(), { code: 'WORKSPACE_CHANGED' })
    assert.ok(!lsRemote().includes(`${folder}local-only-before-failure.txt`))
    assert.ok(!fs.existsSync(path.join(rootB, `${folder}alongside.txt`)))
    fs.rmdirSync(path.join(rootB, `${folder}blocked.txt`))
    assert.strictEqual((await serviceB.sync()).ok, true)
  })

  let editKey = ''
  const fileB = path.join(rootB, 'plugins/fast-image/file/doc.png')
  const asset = Buffer.concat([pngSig, Buffer.from('asset')])
  const assetId = sha256(asset)
  const assetPath = `plugins/fast-image/assets/${assetId}.bin`
  const orphan = Buffer.concat([pngSig, Buffer.from('orphan')])
  const orphanPath = `plugins/fast-image/assets/${sha256(orphan)}.bin`
  await check('首次勾选同步范围自动执行一次拉取→合并→推送', async () => {
    const filePath = mk(rootA, 'plugins/fast-image/file/doc.png', png1)
    editKey = fastImageEditKey(path.join(rootA, 'plugins/fast-image'), filePath)
    const legacyKey = legacyEditKey(filePath)
    const state = {
      schema: 1,
      baseHash: sha256(png1),
      sourceHash: sha256(png1),
      history: { actions: [{ kind: 'image', assetId }], cursor: 0 },
      revision: 2,
      savedRevision: 2,
      inFlight: null,
      workspaceId: '11111111-1111-4111-8111-111111111111',
      path: filePath
    }
    mk(rootA, `plugins/fast-image/edits/${legacyKey}/state.json`, JSON.stringify(state))
    mk(rootA, `plugins/fast-image/edits/${legacyKey}/original`, png1)
    mk(rootA, assetPath, asset)
    mk(rootA, orphanPath, orphan)

    const updated = await serviceA.updateConfig({
      scopes: { settings: false, installedPlugins: false, plugins: ['fast-image'] }
    })
    assert.strictEqual(updated.ok, true)
    assert.ok(updated.autoSync && updated.autoSync.ok, JSON.stringify(updated.autoSync).slice(0, 400))
    const files = lsRemote()
    assert.ok(files.includes('plugins/fast-image/file/doc.png'))
    assert.ok(files.includes(`plugins/fast-image/edits/${editKey}/state.json`))
    assert.ok(files.includes(`plugins/fast-image/edits/${editKey}/original`))
    assert.ok(!files.some(repoPath => repoPath.includes(legacyKey)))
    assert.strictEqual(JSON.parse(remoteShow(`plugins/fast-image/edits/${editKey}/state.json`)).path, 'file/doc.png')
    assert.ok(files.includes(assetPath))
    assert.ok(files.includes(orphanPath))
  })

  await check('另一台设备首次勾选 FastImage 自动下载，并可直接恢复编辑历史', async () => {
    const updated = await serviceB.updateConfig({
      scopes: { settings: false, installedPlugins: false, plugins: ['fast-image'] }
    })
    assert.strictEqual(updated.ok, true)
    assert.ok(updated.autoSync && updated.autoSync.ok, JSON.stringify(updated.autoSync).slice(0, 400))
    assert.ok(fs.existsSync(fileB))
    const keyB = fastImageEditKey(path.join(rootB, 'plugins/fast-image'), fileB)
    assert.strictEqual(keyB, editKey, '编辑目录键应只由库内相对路径决定，与机器绝对路径无关')
    assert.ok(fs.existsSync(path.join(rootB, `plugins/fast-image/edits/${editKey}/state.json`)))
    assert.ok(fs.readFileSync(path.join(rootB, assetPath)).equals(asset))
    assert.ok(fs.readFileSync(path.join(rootB, orphanPath)).equals(orphan))

    const imageService = new FastImageService(path.join(rootB, 'plugins/fast-image'))
    const opened = await imageService.open(1, fileB)
    assert.strictEqual(opened.revision, 2)
    assert.strictEqual(opened.history.actions.length, 1)
    assert.strictEqual(opened.history.cursor, 0)
    assert.strictEqual(opened.history.actions[0].assetId, assetId)
    imageService.close(1, opened.id)
  })

  await check('FastImage 的 PDF 书签随文档同步，不改 PDF 也不额外上传原件', async () => {
    const name = 'with-bookmarks.pdf'
    const file = `plugins/fast-image/file/${name}`
    const bytes = Buffer.from('%PDF-1.7\nbookmark metadata fixture\n')
    const localFile = mk(rootA, file, bytes)
    const root = path.join(rootA, 'plugins', 'fast-image')
    const local = new FastImageService(root)
    const document = await local.open(1, localFile)
    const bookmarks = [{ page: 1, label: '读到这里' }]
    await assert.rejects(local.setBookmarks(2, document.id, bookmarks), { code: 'DOCUMENT_CLOSED' })
    await assert.rejects(local.setBookmarks(1, document.id, [...bookmarks, ...bookmarks]), { code: 'INVALID_BOOKMARKS' })
    await local.setBookmarks(1, document.id, bookmarks)
    local.close(1, document.id)
    assert.deepStrictEqual(fs.readFileSync(localFile), bytes)
    assert.strictEqual((await serviceA.sync()).ok, true)
    assert.strictEqual((await serviceB.sync()).ok, true)
    const key = fastImageEditKey(root, localFile)
    assert.ok(!lsRemote().includes(`plugins/fast-image/edits/${key}/original`))
    const peer = new FastImageService(path.join(rootB, 'plugins', 'fast-image'))
    const reopened = await peer.open(2, path.join(rootB, file))
    assert.deepStrictEqual(reopened.bookmarks, bookmarks)
    assert.deepStrictEqual(reopened.bytes, bytes)
    assert.strictEqual(reopened.revision, 0)
    peer.close(2, reopened.id)
  })

  await check('FastImage 冲突以整份文档为单位，裁决后成品与编辑态一起落盘', async () => {
    const fileA = path.join(rootA, 'plugins/fast-image/file/doc.png')
    const stateA = path.join(rootA, `plugins/fast-image/edits/${editKey}/state.json`)
    const stateB = path.join(rootB, `plugins/fast-image/edits/${editKey}/state.json`)
    const stateObjA = JSON.parse(fs.readFileSync(stateA, 'utf8'))
    const stateObjB = JSON.parse(fs.readFileSync(stateB, 'utf8'))
    const sharedPath = mk(rootA, 'plugins/fast-image/file/shared.png', png1)
    const sharedKey = fastImageEditKey(path.join(rootA, 'plugins/fast-image'), sharedPath)
    const sharedStatePath = `plugins/fast-image/edits/${sharedKey}/state.json`
    mk(rootA, sharedStatePath, JSON.stringify({ ...stateObjA, path: 'file/shared.png' }))
    mk(rootA, `plugins/fast-image/edits/${sharedKey}/original`, png1)
    await serviceA.sync()
    await serviceB.sync()

    fs.writeFileSync(fileA, png2)
    fs.writeFileSync(stateA, JSON.stringify({
      ...stateObjA,
      sourceHash: sha256(png2),
      history: { actions: [{ kind: 'pen' }, { kind: 'text', text: 'A' }], cursor: 2 },
      revision: 3,
      savedRevision: 3
    }))
    const a = await serviceA.sync()
    assert.strictEqual(a.ok, true)

    fs.writeFileSync(stateB, JSON.stringify({
      ...stateObjB,
      history: { actions: [{ kind: 'image', assetId }, { kind: 'text', text: 'B' }], cursor: 2 },
      revision: 4,
      savedRevision: 4
    }))
    const b = await serviceB.sync()
    assert.strictEqual(b.ok, true)
    assert.strictEqual(b.code, 'CONFLICT')
    const docConflict = b.conflicts.find(item => item.kind === 'document')
    assert.ok(docConflict, JSON.stringify(b.conflicts))
    assert.ok(docConflict.label.includes('doc.png'))
    assert.strictEqual(JSON.parse(fs.readFileSync(stateB, 'utf8')).revision, 4, '未裁决前本地整份文档保持原样')
    assert.ok(remoteShow(`plugins/fast-image/file/doc.png`).includes('version-2'))
    assert.strictEqual(JSON.parse(remoteShow(`plugins/fast-image/edits/${editKey}/state.json`)).revision, 3)
    const registry = JSON.parse(remoteShow('.hundun-sync/conflicts.json'))
    assert.ok(registry.conflicts.find(item => item.id === docConflict.id).local.files.some(file => file.path === assetPath))

    const resolved = await serviceB.resolveConflicts({ id: docConflict.id, strategy: 'cloud' })
    assert.strictEqual(resolved.ok, true, JSON.stringify(resolved).slice(0, 400))
    assert.strictEqual(resolved.conflicts.length, 0)
    assert.ok(fs.readFileSync(fileB).equals(png2))
    assert.strictEqual(JSON.parse(fs.readFileSync(stateB, 'utf8')).revision, 3)
    assert.ok(fs.readFileSync(path.join(rootB, assetPath)).equals(asset))
    assert.ok(lsRemote().includes(assetPath))
    const reopened = await new FastImageService(path.join(rootB, 'plugins/fast-image')).open(2, fileB)
    assert.strictEqual(reopened.revision, 3)
  })

  await check('FastImage 改名后，新旧文档都可接回编辑历史', async () => {
    const imageRoot = path.join(rootB, 'plugins/fast-image')
    const imageService = new FastImageService(imageRoot)
    await imageService.rename('doc.png', 'renamed.png')
    assert.strictEqual((await serviceB.sync()).code, 'OK')
    for (const name of ['doc.png', 'renamed.png']) {
      const doc = await imageService.open(3, path.join(imageRoot, 'file', name))
      assert.strictEqual(doc.revision, 3, `${name} 应保留编辑修订`)
      imageService.close(3, doc.id)
    }
    for (const name of ['doc.png', 'renamed.png']) {
      assert.ok(lsRemote().includes(`plugins/fast-image/file/${name}`))
    }
  })

  await check('成品超限时，编辑态和原图也不会单独上传或覆盖', async () => {
    const imageRoot = path.join(rootB, 'plugins/fast-image')
    const bigFile = mk(rootB, 'plugins/fast-image/file/too-big.png', png1)
    fs.truncateSync(bigFile, 50 * 1024 * 1024 + 1)
    const key = fastImageEditKey(imageRoot, bigFile)
    const originalPath = `plugins/fast-image/edits/${key}/original`
    mk(rootB, originalPath, png1)
    const synced = await serviceB.sync()
    assert.ok(synced.skipped.some(item => item.path.endsWith('/too-big.png')))
    assert.ok(!lsRemote().some(repoPath => repoPath.includes('too-big.png') || repoPath === originalPath))
    const overwritten = await serviceB.overwriteLocal()
    assert.strictEqual(overwritten.ok, true)
    assert.ok(fs.existsSync(bigFile))
    assert.ok(fs.existsSync(path.join(rootB, originalPath)))
  })

  await check('未关联或仅取消勾选时，不会触发编辑器保存', async () => {
    const service = makeService(path.join(tmpRoot, 'prepare-check'))
    let prepares = 0
    const prepare = async () => {
      prepares++
      return { ok: false, code: 'PLUGIN_BUSY' }
    }
    await service.updateConfig({ scopes: baseScopes }, prepare)
    assert.strictEqual(prepares, 0)
    await service.linkRemote({ remoteUrl: remoteDir, branch: 'main' })
    await service.updateConfig({ scopes: { plugins: [] } }, prepare)
    assert.strictEqual(prepares, 0)
    const updated = await service.updateConfig({ scopes: baseScopes }, prepare)
    assert.strictEqual(prepares, 1)
    assert.strictEqual(updated.autoSync.code, 'PLUGIN_BUSY')
  })

  await check('Gitee 复用唯一仓库、多仓库供选择、固定名称只建一次且不回显令牌', async () => {
    const token = 'fixture-token-only'
    const expectedRepo = (name, owner = 'fixture') => ({
      full_name: `${owner}/${name}`, name, description: 'HundunDesktop 用户数据', owner: { login: owner }
    })
    const realRunGit = gitService.runGit
    const posts = []
    let repos = [expectedRepo('hundun-data'), expectedRepo('unrelated-owner', 'another')]
    let collision = false
    gitService.runGit = (root, args, opts) => realRunGit(root, args.map(arg =>
      /^https:\/\/[^/]*gitee\.com\/fixture\/hundun-data(?:-\d+)?\.git$/.test(arg) ? remoteDir : arg
    ), opts)
    try {
      const fakeResponse = (status, body) => ({ status, ok: status < 300, json: async () => body })
      const gitee = createSyncService({
        userDataDir: path.join(tmpRoot, 'gitee'),
        pluginsDirs: [pluginsDir],
        fetchImpl: async (url, init) => {
          const request = new URL(url)
          assert.strictEqual(request.hostname, 'gitee.com')
          if (request.pathname.endsWith('/user')) return fakeResponse(200, { login: 'fixture' })
          if (init.method !== 'POST') return fakeResponse(200, repos)
          const body = JSON.parse(init.body)
          posts.push(body.path)
          assert.strictEqual(body.name, 'hundun-data')
          assert.strictEqual(body.private, true)
          return collision ? fakeResponse(422, { message: token }) : fakeResponse(201, expectedRepo(body.name))
        }
      })
      const reused = await gitee.createGiteeRepo({ token })
      assert.strictEqual(reused.reused, true)
      assert.strictEqual(reused.linked.ok, true)
      assert.ok(!JSON.stringify(reused).includes(token))
      repos.push(expectedRepo('hundun-data-2'))
      const choose = await gitee.createGiteeRepo({ token })
      assert.strictEqual(choose.code, 'GITEE_REPO_CHOICE')
      assert.strictEqual(choose.repos.length, 2)
      const picked = await gitee.createGiteeRepo({ token, fullName: 'fixture/hundun-data-2' })
      assert.strictEqual(picked.fullName, 'fixture/hundun-data-2')
      assert.deepStrictEqual(posts, [])
      repos = []
      const created = await gitee.createGiteeRepo({ token })
      assert.strictEqual(created.reused, false)
      assert.deepStrictEqual(posts, ['hundun-data'])
      collision = true
      await assert.rejects(gitee.createGiteeRepo({ token }), error =>
        error.code === 'GITEE_NAME_TAKEN' && !error.message.includes(token))
      assert.deepStrictEqual(posts, ['hundun-data', 'hundun-data'])
    } finally {
      gitService.runGit = realRunGit
    }
  })

  fs.rmSync(tmpRoot, { recursive: true, force: true })
  console.log(`\n${pass}/${pass + fail} 项通过`)
  process.exit(fail === 0 ? 0 : 1)
})().catch((error) => {
  console.error('测试异常:', error)
  process.exit(1)
})
