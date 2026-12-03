/**
 * 整窗缩放禁用验证 (Electron 主进程, 退出码 0 = 全过)
 *
 * 与 src/main/index.js 的 disableWindowZoomShortcuts() 逻辑一致:
 *  1. 默认菜单含 zoomin/zoomout/resetzoom
 *  2. 重建后三者消失
 *  3. editMenu (复制/粘贴) 与 toggledevtools 等其余项保留
 *  4. 重复调用幂等
 */
const { app, Menu, MenuItem } = require('electron')

const results = []
const check = (name, cond, detail = '') => {
  results.push({ name, pass: !!cond })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`)
}

const zoomRoles = ['zoomin', 'zoomout', 'resetzoom']

// 与 src/main/index.js 保持一致
const disableWindowZoomShortcuts = () => {
  const menu = Menu.getApplicationMenu()
  if (!menu) return
  const viewItem = menu.items.find((item) => item.role === 'viewmenu')
  if (!viewItem || !viewItem.submenu) return
  if (!viewItem.submenu.items.some((item) => zoomRoles.includes(item.role))) return
  const template = viewItem.submenu.items
    .filter((item) => !zoomRoles.includes(item.role))
    .map((item) => ({ role: item.role, type: item.type }))
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu', submenu: template },
    { role: 'windowMenu' },
    { role: 'help' }
  ]))
}

app.whenReady().then(async () => {
  const viewOf = () => {
    const m = Menu.getApplicationMenu()
    return m.items.find((item) => item.role === 'viewmenu').submenu
  }

  // 1. 默认菜单含 zoom 三项 (Ctrl+=/Ctrl+-/Ctrl+0 的来源)
  const roles0 = viewOf().items.map((i) => i.role)
  check('默认菜单含 zoomin/zoomout/resetzoom',
    zoomRoles.every((r) => roles0.includes(r)), JSON.stringify(roles0))

  // 2. 重建后消失
  disableWindowZoomShortcuts()
  const roles1 = viewOf().items.map((i) => i.role)
  check('重建后 zoom 三项被移除', !zoomRoles.some((r) => roles1.includes(r)), JSON.stringify(roles1))

  // 3. 其余 accelerator 保留
  const editMenu = Menu.getApplicationMenu().items.find((i) => i.role === 'editmenu')
  const editRoles = editMenu.submenu.items.map((i) => i.role)
  check('editMenu 保留 (复制/粘贴等)', ['cut', 'copy', 'paste'].every((r) => editRoles.includes(r)),
    JSON.stringify(editRoles))
  check('DevTools 保留', roles1.includes('toggledevtools'))
  check('reload 保留', roles1.includes('reload'))

  // 4. 幂等
  disableWindowZoomShortcuts()
  disableWindowZoomShortcuts()
  const roles2 = viewOf().items.map((i) => i.role)
  check('重复调用幂等', JSON.stringify(roles1) === JSON.stringify(roles2))

  const failed = results.filter((r) => !r.pass)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  app.exit(failed.length ? 1 : 0)
})
