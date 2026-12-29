const path = require('node:path')
const { createHash } = require('node:crypto')

function digest(value) {
  return createHash('sha256').update(value).digest('hex')
}

function toPosix(value) {
  return String(value).split(path.sep).join('/')
}

function legacyEditKey(filePath) {
  return digest(filePath)
}

function fastImageEditKey(root, filePath) {
  const relative = path.relative(root, filePath)
  if (relative && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) {
    return digest(`fast-image:${toPosix(relative)}`)
  }
  return legacyEditKey(filePath)
}

module.exports = { digest, fastImageEditKey, legacyEditKey }
