const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const { pathToFileURL } = require('node:url')
const vm = require('node:vm')
const { registerImportIPC } = require('../src/main/plugin-import')

async function fixture(context) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'hundun-import-'))
  context.after(() => fs.rm(root, { recursive: true, force: true }))
  const handlers = new Map()
  registerImportIPC({
    app: { getPath: () => root },
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    getPluginId: sender => sender.id
  })
  const invoke = (channel, ...args) => handlers.get(`files:${channel}`)({ sender: { id: 'fast-image' } }, ...args)
  return { root, invoke, library: path.join(root, 'plugins', 'fast-image', 'file') }
}

test('FastImage drop recognizes move-only, file-item, GNOME and URI-list paths', async context => {
  const { root, invoke, library } = await fixture(context)
  const first = path.join(root, '截图 #1.PNG')
  const second = path.join(root, 'second.pdf')
  const folder = path.join(root, 'drop folder')
  const third = path.join(folder, '.image.jpg')
  const fourth = path.join(folder, 'visible.jpeg')
  await fs.mkdir(folder)
  await Promise.all([first, second, third, fourth].map(file => fs.writeFile(file, path.basename(file))))
  const listeners = new Map()
  const window = { addEventListener() {}, hundun: { imports: { scanFolder: dir => invoke('scanFolder', dir) } } }
  const document = { addEventListener: (type, action) => listeners.set(type, action), getElementById: () => null }
  const source = await fs.readFile(path.join(__dirname, '../plugins/fast-image/js/importer.js'), 'utf8')
  vm.runInNewContext(source, { window, document, require })
  const names = []
  window.FastImageImporter.setup({
    isEnabled: () => true,
    onPaths: async (paths, skipped) => {
      assert.equal(skipped, 0)
      for (const file of paths) {
        const result = await invoke('importFile', file, '')
        assert.equal(result.ok, true)
        names.push(result.name)
      }
    },
    onNone: () => assert.fail('supported files were not recognized')
  })
  const eventFor = dataTransfer => ({ dataTransfer, preventDefault() {}, stopPropagation() {} })
  const gnomeDrop = {
    types: ['x-special/gnome-copied-files'], effectAllowed: 'move',
    getData: type => type === 'x-special/gnome-copied-files'
      ? `cut\r\n${pathToFileURL(first)}\r\n${pathToFileURL(folder)}\r\n${pathToFileURL(first)}` : ''
  }
  listeners.get('dragover')(eventFor(gnomeDrop))
  assert.equal(gnomeDrop.dropEffect, 'move')
  await listeners.get('drop')(eventFor(gnomeDrop))
  await listeners.get('drop')(eventFor({
    items: [{ kind: 'file', getAsFile: () => ({ path: second }) }]
  }))
  await listeners.get('drop')(eventFor({
    types: ['text/plain'], getData: type => type === 'text/plain' ? third : ''
  }))
  assert.equal(names.length, 3)
  await listeners.get('drop')(eventFor({
    types: ['text/uri-list'], getData: type => type === 'text/uri-list' ? String(pathToFileURL(third)) : ''
  }))
  await listeners.get('drop')(eventFor({
    types: ['application/x-fastimage-file', 'text/plain'], getData: () => first
  }))
  assert.deepEqual(names, [path.basename(first), 'visible.jpeg', 'second.pdf', '_.image.jpg'])
  assert.deepEqual((await fs.readdir(library)).sort(), names.sort())
  await assert.rejects(fs.access(first), { code: 'ENOENT' })
  await assert.rejects(fs.access(second), { code: 'ENOENT' })
  assert.equal(await fs.readFile(path.join(library, '_.image.jpg'), 'utf8'), '.image.jpg')
})

test('simultaneous same-name imports keep both files', async context => {
  const { root, invoke, library } = await fixture(context)
  const sources = [path.join(root, 'first'), path.join(root, 'second')]
  for (const folder of sources) {
    await fs.mkdir(folder)
    await fs.writeFile(path.join(folder, 'sample.pdf'), folder)
  }
  const results = await Promise.all(sources.map(folder => invoke('importFile', path.join(folder, 'sample.pdf'))))
  assert.ok(results.every(result => result.ok && !result.sourceRetained))
  assert.deepEqual(results.map(result => result.name).sort(), ['sample (2).pdf', 'sample.pdf'])
  const bytes = await Promise.all(results.map(result => fs.readFile(path.join(library, result.name), 'utf8')))
  assert.deepEqual(bytes.sort(), sources.sort())
})

test('reports a usable library copy when removing the source is denied', async context => {
  const { root, invoke, library } = await fixture(context)
  const source = path.join(root, 'readonly.png')
  await fs.writeFile(source, 'original')
  const unlink = fs.unlink
  context.mock.method(fs, 'unlink', target => target === source
    ? Promise.reject(Object.assign(new Error('access denied'), { code: 'EACCES' }))
    : unlink(target))
  const result = await invoke('importFile', source)
  assert.equal(result.ok, true)
  assert.equal(result.sourceRetained, true)
  assert.equal(await fs.readFile(source, 'utf8'), 'original')
  assert.equal(await fs.readFile(path.join(library, result.name), 'utf8'), 'original')
})
