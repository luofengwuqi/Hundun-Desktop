const assert = require('node:assert/strict')
const path = require('node:path')
const { app, BrowserWindow } = require('electron')

const plugins = [
  ['fast-image', 'main.html', '.logo', '.theme'],
  ['fast-txt', 'main.html', '.logo-text', '.toggle-label'],
  ['fast-cmd', 'main.html', '.logo-text', '.toggle-label'],
  ['task', 'main.html', '.toggle-label', '.toggle-label'],
  ['music', 'main.html', '.logo-text', '.toggle-label'],
  ['calculator', 'index.html', '.calc-title', '.calc-chip']
]

app.whenReady().then(async () => {
  const window = new BrowserWindow({ width: 800, height: 540, show: false })
  for (const [plugin, entry, title, label] of plugins) {
    await window.loadFile(path.join(__dirname, '..', 'plugins', plugin, entry))
    const result = await window.webContents.executeJavaScript(`(async () => {
      const loaded = await Promise.all([
        document.fonts.load('12px "Press Start 2P"', 'FastImage'),
        document.fonts.load('12px "Fusion Pixel CJK"', '深色')
      ])
      return {
        title: getComputedStyle(document.querySelector(${JSON.stringify(title)})).fontFamily,
        label: getComputedStyle(document.querySelector(${JSON.stringify(label)})).fontFamily,
        latinLoaded: loaded[0].length === 1,
        cjkLoaded: loaded[1].length === 1
      }
    })()`, true)
    assert.match(result.title, /Press Start 2P/)
    assert.match(result.title, /Fusion Pixel CJK/)
    assert.match(result.label, /Press Start 2P/)
    assert.match(result.label, /Fusion Pixel CJK/)
    assert.equal(result.latinLoaded, true)
    assert.equal(result.cjkLoaded, true)
    console.log('PASS ' + plugin + ' header pixel font')
  }
  window.destroy()
  app.exit(0)
}).catch(error => {
  console.error(error)
  app.exit(1)
})
