const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const { listDirectory } = require('../src/main/file-listing')

test('light file listing preserves names and order without reading metadata', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hundun-listing-'))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
  await Promise.all([
    fs.writeFile(path.join(directory, 'beta.txt'), 'sample'),
    fs.writeFile(path.join(directory, 'alpha.txt'), 'ok'),
    fs.writeFile(path.join(directory, '.order.json'), '{}'),
    fs.mkdir(path.join(directory, 'folder'))
  ])

  const calls = []
  const stat = fs.stat
  context.mock.method(fs, 'stat', async target => {
    calls.push(target)
    return await stat(target)
  })
  const expected = [
    { name: 'folder', isDirectory: true },
    { name: 'alpha.txt', isDirectory: false },
    { name: 'beta.txt', isDirectory: false }
  ]
  assert.deepEqual(await listDirectory(directory, { metadata: false }), expected)
  assert.deepEqual(calls, [])

  const result = await listDirectory(directory)
  assert.deepEqual(result.map(({ name, isDirectory }) => ({ name, isDirectory })), expected)
  assert.equal(result[1].size, 2)
  assert.equal(result[2].size, 6)
  assert.ok(result.every(entry => Number.isFinite(entry.mtime)))
  assert.equal(calls.length, expected.length)
  assert.deepEqual(await listDirectory(path.join(directory, 'missing')), [])
})
