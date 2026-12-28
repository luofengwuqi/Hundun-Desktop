const fs = require('node:fs/promises')
const path = require('node:path')

async function listDirectory(directory, { metadata = true } = {}) {
  let dirents
  try {
    dirents = await fs.readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const entries = dirents
    .filter(entry => !entry.name.startsWith('.'))
    .map(entry => ({ name: entry.name, isDirectory: entry.isDirectory() }))
    .sort((first, second) => {
      if (first.isDirectory !== second.isDirectory) return first.isDirectory ? -1 : 1
      return first.name.localeCompare(second.name)
    })
  if (!metadata) return entries

  const batchSize = 16
  for (let offset = 0; offset < entries.length; offset += batchSize) {
    await Promise.all(entries.slice(offset, offset + batchSize).map(async entry => {
      const stat = await fs.stat(path.join(directory, entry.name)).catch(() => null)
      entry.mtime = stat ? stat.mtime.getTime() : Date.now()
      entry.size = stat ? stat.size : 0
    }))
  }
  return entries
}

module.exports = { listDirectory }
