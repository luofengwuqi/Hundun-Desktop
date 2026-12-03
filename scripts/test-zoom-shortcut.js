/**
 * FastTXT 字号缩放快捷键端到端验证
 *
 * 用真实 main.html + 真实脚本 (events.js / keyboard.js / md-preview.js),
 * 通过页面内 dispatchEvent 派发 KeyboardEvent, 验证:
 *  1. editor 视图 Ctrl+= 放大字号, 且事件被 preventDefault (阻止整窗缩放)
 *  2. editor 视图 Ctrl+- 缩小字号, 且被 preventDefault
 *  3. Ctrl+Shift+= ('+') 也放大; Ctrl+Shift+- ('_') 也缩小
 *  4. 字号 clamp 在 8~32
 *  5. 主列表视图 (非 editor) 不拦截 Ctrl+= (职责边界: 只在编辑界面生效)
 *  6. 整窗 zoomLevel 全程不变 (证明没有触发 Electron 原生整窗缩放)
 *
 * 运行 (需先把 plugins/fast-txt 用静态服务挂到 5199):
 *   python3 -m http.server 5199 -d plugins/fast-txt &
 *   env -u ELECTRON_RUN_AS_NODE HOME=/tmp/... electron --no-sandbox --disable-gpu scripts/test-zoom-shortcut.js
 * 退出码 0 = 全过。
 */
const { app, BrowserWindow } = require('electron')

const results = []
const check = (name, cond, detail = '') => {
  results.push({ name, pass: !!cond })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`)
}

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 500, height: 400, show: false,
    webPreferences: { nodeIntegration: true, contextIsolation: false }
  })
  win.loadURL('http://127.0.0.1:5199/main.html')

  win.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const probe = `(() => {
          const out = [];
          out.push({ step: 'md-hook', registered: typeof mdFontZoomHook === 'function' });
          const ta = document.getElementById('editorTextarea');
          const fs = () => parseFloat(ta.style.fontSize || getComputedStyle(ta).fontSize);
          const setView = (v) => { currentView = v; };
          // dispatchEvent 返回 false 表示某监听器调用了 preventDefault
          const fire = (key, ctrl, shift) => {
            const ev = new KeyboardEvent('keydown', {
              key, ctrlKey: !!ctrl, shiftKey: !!shift, metaKey: false, altKey: false,
              bubbles: true, cancelable: true
            });
            return document.dispatchEvent(ev);
          };

          setView('editor');
          const base = fs();
          out.push({ step: 'base', size: base });

          let ok = fire('=', true, false);
          out.push({ step: 'ctrl+=', size: fs(), notPrevented: ok });

          ok = fire('=', true, false);
          out.push({ step: 'ctrl+= x2', size: fs(), notPrevented: ok });

          ok = fire('-', true, false);
          out.push({ step: 'ctrl+-', size: fs(), notPrevented: ok });

          ok = fire('+', true, true);
          out.push({ step: 'ctrl+shift+=', size: fs(), notPrevented: ok });

          ok = fire('_', true, true);
          out.push({ step: 'ctrl+shift+-', size: fs(), notPrevented: ok });

          // clamp: 狂按放大到上限
          for (let i = 0; i < 50; i++) fire('=', true, false);
          out.push({ step: 'clamp-max', size: fs() });
          for (let i = 0; i < 60; i++) fire('-', true, false);
          out.push({ step: 'clamp-min', size: fs() });

          // 非 editor 视图: 不应拦截
          setView('main');
          const beforeMain = fs();
          ok = fire('=', true, false);
          out.push({ step: 'main-view-ctrl+=', size: fs(), notPrevented: ok, before: beforeMain });

          return out;
        })()`
        const rows = await win.webContents.executeJavaScript(probe)
        const get = (s) => rows.find(r => r.step === s)
        const zoomLevel = win.webContents.getZoomLevel()

        check('md 实时渲染区字号同步钩子已注册', get('md-hook').registered === true)
        check('editor 基线字号 18', get('base').size === 18, 'size=' + get('base').size)
        const up1 = get('ctrl+=')
        check('Ctrl+= 放大字号', up1.size === 19, 'size=' + up1.size)
        check('Ctrl+= 被 preventDefault (阻止整窗缩放)', up1.notPrevented === false, 'notPrevented=' + up1.notPrevented)
        const up2 = get('ctrl+= x2')
        check('Ctrl+= 连续放大', up2.size === 20, 'size=' + up2.size)
        const dn = get('ctrl+-')
        check('Ctrl+- 缩小字号', dn.size === 19, 'size=' + dn.size)
        check('Ctrl+- 被 preventDefault', dn.notPrevented === false, 'notPrevented=' + dn.notPrevented)
        const plus = get('ctrl+shift+=')
        check('Ctrl+Shift+= (key=+) 放大', plus.size === 20 && plus.notPrevented === false, 'size=' + plus.size)
        const under = get('ctrl+shift+-')
        check('Ctrl+Shift+- (key=_) 缩小', under.size === 19 && under.notPrevented === false, 'size=' + under.size)

        check('放大 clamp 到 32', get('clamp-max').size === 32, 'size=' + get('clamp-max').size)
        check('缩小 clamp 到 8', get('clamp-min').size === 8, 'size=' + get('clamp-min').size)

        const main = get('main-view-ctrl+=')
        check('主列表视图 Ctrl+= 不拦截字号', main.size === main.before, `${main.before} -> ${main.size}`)
        check('主列表视图不 preventDefault', main.notPrevented === true, 'notPrevented=' + main.notPrevented)

        check('整窗 zoomLevel 全程不变 (=0)', zoomLevel === 0, 'zoomLevel=' + zoomLevel)

        const failed = results.filter(r => !r.pass)
        console.log(`\n${results.length - failed.length}/${results.length} passed`)
        app.exit(failed.length ? 1 : 0)
      } catch (e) {
        console.error('ERR', e.message)
        app.exit(1)
      }
    }, 1500)
  })
})
