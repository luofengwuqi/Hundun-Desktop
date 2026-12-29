const { createHash } = require('node:crypto')

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function signatureOfFiles(files) {
  const rows = (Array.isArray(files) ? files : [])
    .map((file) => ({
      path: String(file.path || ''),
      sha256: String(file.sha256 || '')
    }))
    .filter((file) => file.path && file.sha256)
    .sort((first, second) => first.path.localeCompare(second.path))
  return sha256(rows.map((file) => `${file.path}\0${file.sha256}\n`).join(''))
}

function normalizeItem(item) {
  if (!item || !item.id) return null
  const files = Array.isArray(item.files) ? item.files : []
  return {
    ...item,
    files,
    signature: item.signature || signatureOfFiles(files)
  }
}

function sameSignature(first, second) {
  return !!first && !!second && first.signature === second.signature
}

/**
 * 三方集合合并（按“文档项”而不是裸文件）:
 *  - 同名同内容: 只保留一份
 *  - 仅一侧新增: 保留
 *  - 一侧删除、另一侧未改: 删除传播
 *  - 两侧都改且结果不同 / 删除与修改相撞: 逐项冲突
 *
 * 上游可以把一份 FastImage 文档 (成品 + 编辑态 + 原图) 打包为一个 item,
 * 这样合并与冲突天然以整个文档为最小单位。
 */
function mergeItemSets({ local, remote, base } = {}) {
  const localMap = new Map()
  const remoteMap = new Map()
  const baseMap = new Map()
  for (const item of local || []) {
    const normalized = normalizeItem(item)
    if (normalized) localMap.set(normalized.id, normalized)
  }
  for (const item of remote || []) {
    const normalized = normalizeItem(item)
    if (normalized) remoteMap.set(normalized.id, normalized)
  }
  for (const [id, item] of base instanceof Map ? base : new Map(Object.entries(base || {}))) {
    if (!item) continue
    const normalized = normalizeItem({ id, ...item })
    if (normalized) baseMap.set(id, normalized)
  }

  const ids = new Set([...localMap.keys(), ...remoteMap.keys(), ...baseMap.keys()])
  const results = new Map()

  for (const id of ids) {
    const localItem = localMap.get(id) || null
    const remoteItem = remoteMap.get(id) || null
    const baseItem = baseMap.get(id) || null

    let action = 'same'
    let reason = ''

    if (localItem && remoteItem) {
      if (sameSignature(localItem, remoteItem)) {
        action = 'same'
      } else if (baseItem && sameSignature(localItem, baseItem)) {
        action = 'cloud'
      } else if (baseItem && sameSignature(remoteItem, baseItem)) {
        action = 'local'
      } else {
        action = 'conflict'
        reason = baseItem ? 'both-changed' : 'both-added'
      }
    } else if (localItem && !remoteItem) {
      if (!baseItem) {
        action = 'local'
      } else if (sameSignature(localItem, baseItem)) {
        action = 'delete'
        reason = 'deleted-cloud'
      } else {
        action = 'conflict'
        reason = 'deleted-cloud'
      }
    } else if (!localItem && remoteItem) {
      if (!baseItem) {
        action = 'cloud'
      } else if (sameSignature(remoteItem, baseItem)) {
        action = 'delete'
        reason = 'deleted-local'
      } else {
        action = 'conflict'
        reason = 'deleted-local'
      }
    } else {
      action = 'delete'
      reason = 'gone-both'
    }

    results.set(id, {
      id,
      action,
      reason,
      local: localItem,
      remote: remoteItem,
      base: baseItem
    })
  }

  return results
}

module.exports = { mergeItemSets, signatureOfFiles, sha256, normalizeItem }
