const fs = require('node:fs')
const path = require('node:path')

const maxLogBytes = 128 * 1024

function diagnosticCode(error, fallback) {
  return [error?.code, error?.message].find(value =>
    typeof value === 'string' && /^[A-Z][A-Z0-9_]{1,39}$/.test(value)
  ) || fallback
}

function recordDiagnostic(userData, component, event, code) {
  try {
    const directory = path.join(userData, 'logs')
    const file = path.join(directory, 'diagnostics.jsonl')
    fs.mkdirSync(directory, { recursive: true })
    if ((fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0) >= maxLogBytes) {
      fs.renameSync(file, path.join(directory, 'diagnostics.previous.jsonl'))
    }
    const entry = JSON.stringify({ time: new Date().toISOString(), component, event, code })
    fs.appendFileSync(file, `${entry}\n`, { mode: 0o600 })
  } catch (error) {
    console.warn('[Diagnostics] Failed to write local log:', error.code || 'IO_ERROR')
  }
}

module.exports = { diagnosticCode, recordDiagnostic }
