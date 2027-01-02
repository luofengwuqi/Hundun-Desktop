# HundunDesktop - 更新日志

> 最后更新: 2027-01-02

---

## 2027-01-02（发行：2027.1.1）

- FastImage 的 PDF 书签长标题可在侧栏和抽屉里换行，卡片按内容增高，保留页码和改名按钮。
- 镜像货架区分「运行中」和「已挂起」；另一窗口继续使用、弹出或切换卡带时更新标记。
- FastImage 写回原文件后若未能确认恢复记录，重试会补做确认，不会重复覆盖原文件；重试期间发现外部修改时停止覆盖。
- 母程序和子程序的 CRT 过渡加了自动复位，避免动画出错后窗口卡成亮线。
- 保存和窗口过渡异常写入本机诊断日志，不记录文档名称、路径或内容。

---

## 2026-12-31（发行：2026.4.13）

- FastImage 底栏三等分各自增加左右内边距；工具和色板使用图标按钮，保留悬停提示与抽屉操作。
- FastImage 放大比例移到主显示区右下角，放大字号，且不拦截画布操作。
- FastImage 保存 PDF 书签成功后在画布右下角、缩放比例上方显示带勾提示；重复添加时提示本页已有书签。
- FastImage 工具栏、色板铺满底栏各自区域的高度，移除下方按钮，仅在空间不足时在同排显示展开入口。
- 设置 → 关于 → 检查更新：已是最新版时可重新下载安装当前版本，版本号不变。
- 子程序头部恢复像素字体：标题、版本徽章与深浅色标签使用 Press Start 2P，中文使用随包 Fusion Pixel CJK。

---

## 2026-12-31（发行：2026.4.12）

- 从系统打开 TXT / Markdown 时使用独立窗口，不打断正在运行的主程序或子程序；修复退出子程序后主窗口可能只剩一条亮线。
- FastImage 新增 PDF 书签：支持鼠标与键盘选中、改名和平滑跳页；空间不足时收进右侧抽屉。书签独立保存，不修改 PDF，并可随图库文档同步。
- FastImage 底栏三等分，工具和色板按宽度折叠，滑条保留可拖动宽度；写回失败时可在确认恢复记录已落盘后选择保留记录并退出。
- 正式版继续采用 `年.季度.次数`，不再使用年度里程碑作为更新目标。

---

## 2026-12-29（发行：2026.4.11）

- FastImage 接入母程序仓库：成品、原图、编辑与撤销历史、插图资源作为同一份文档同步，可在另一台设备继续编辑。
- 关联仓库或扩大同步范围时自动合并一次；同名异内容逐项裁决，可稍后处理，其余文件照常同步。取消勾选不删除数据，重命名视为新增。
- Gitee 优先复用当前账号的程序数据仓库；发现多份时由用户选择，无仓库时只创建固定名称 `hundun-data`。
- 同步前先保存并退出 FastTXT / FastImage 编辑器；保存失败会阻止同步。整体覆盖只影响勾选范围，并留下备份。

---

## 2026-12-26（发行：2026.4.10）

### fix: FastImage 旋转后的图片无法正常移动和缩放

- [x] **问题**: 图片旋转后再次拖动或缩放时操作会失效并卡住手势
- [x] **修复**: 导出 `FastImageModel.rotatedRectAABB`，恢复旋转选区的页面边界限制与拖动/缩放交互
- [x] **验证**: `scripts/test-fastimage.js` 21 组（新增旋转后拖动移动、等比缩放与撤销重做）、`npm run build`、`npm run check:main`、`npm run check:theme`、`git diff --check` 全通过；三平台安装包发布到 Gitee / GitHub

---

## 2026-12-25（发行：2026.4.9）

### feat: FastImage 图片蒙层、旋转与 PDF 双版本；抽屉排序、文本框与实时页长

- [x] **工具与色板抽屉**: 左侧工具栏与色板统一采用向上展开的抽屉，收起时显示最前四项；`Shift+WASD` / `Shift+方向键` 将当前项与相邻位置交换，工具顺序全局持久化，每种工具的色板顺序各自持久化
- [x] **文本框**: 拖动划定文本框大小，编辑期间可通过上方把手移动（含跨页移动），拖右下角改框尺寸，`Ctrl+滚轮` 调字号，底部色板改颜色；点击画面空白处或 `Ctrl+Enter` 确认，`Esc` 撤回本次编辑。文字按框宽换行，超出框高的部分保留并可在编辑时滚动查看
- [x] **选区编辑与等比例缩放**: 批注选择框只选中一个文本框时，按 `Enter` 或双击可修改内容、颜色、框大小和字号。批注选区和像素选区均支持跨页拖动，可将批注、文本框或像素连底图移到另一页；也可拖四角等比例缩放：批注连同笔迹粗细与字号缩放，像素选区连同底图缩放，均合并为一步撤销
- [x] **焦点页与页长滑块**: 当前页边框高亮，点击页面或中心滚动自动切换焦点。页长工具拖动实时写回原文件，上边缘固定；左滑裁短、右滑恢复先前裁掉的内容或追加白底，重开文件仍可恢复。最右端以同宽竖版 A4 为界：低于 A4 扩至 A4，等于或高于 A4 扩至两倍高度。滑到最左端立即提示删除，多页 PDF 可确认删页且至少保留一页。旋转或裁剪过的 PDF 页面按实际视觉方向改页长并写回；一轮页长调节在焦点回到画面或关闭文件时合并为一步撤销
- [x] **图片蒙层**: `Ctrl+V` 粘贴剪贴板图片或直接拖入图片，作为蒙层放到当前焦点页；默认居中并等比适配，可移动、缩放、旋转与删除。图层固定为底图 → 图片层（按 `z` 排序）→ 文本/线条批注；多图插入以 16px 偏移层叠，最后一张选中。存在选区时粘贴/拖入只在右下角轻提示，不打断当前操作；选中文本框时只粘贴文本，编辑框内保留原生粘贴
- [x] **图层排序快捷键**: 选中单张图片后，`Ctrl+W` / `↑` 上移图层、`Ctrl+S` / `↓` 下移图层；未选中图片时 `Ctrl+S` 仍为手动保存。主进程窗口菜单移除原生 `Close` 角色（不再占用 `Ctrl+W`），避免误关闭子程序
- [x] **旋转**: 选区旋转把手支持自由角度，按住 `Shift` 吸附 15° 步进，双击归零并合并为一步撤销；文本框编辑框跟随旋转并在确认/再次编辑时保持角度；图片与批注可跨层多选后一起移动、缩放、旋转，缩放限制在页内、旋转允许临时越界并按页面裁切保存；像素选区旋转即时栅格化、选区变为轴对齐外接框且可撤销
- [x] **PDF 双版本**: 原版 PDF 与分层编辑历史保存在隐藏工作区，可见文件始终写回「修改页整页栅格化、未修改页保留原文字/链接」的成品。PDF Info 写入 `FastImageWorkspace` 标记，重命名后仍能接回隐藏工作版及撤销栈；复制到别处且原路径存在时，以普通栅格 PDF 新开而不抢占原工作区
- [x] **验证**: `scripts/test-fastimage.js` 20 组、`scripts/test-zoom-disable.js` 8/8、`npm run build`、`npm run check:main`、`npm run check:theme`、`git diff --check` 全通过；三平台安装包发布到 Gitee / GitHub

---

## 2026-12-23（发行：2026.4.8）

### feat: FastImage 图片 / PDF 批注编辑器 + FastTXT / FastCmd 改名选区修复 + 母子主题联动

- [x] **新增 FastImage 卡带（默认排序第二，FastTXT 之后）**: 首页支持打开、拖入、最近列表进入 PDF / JPG / JPEG / PNG；拖入走主进程统一导入器移动到 `plugins/fast-image/file`。所有内容按图片处理，PDF 先以 pdfjs 渲染为可连续滚动的可见页面；编辑结果原位写回原文件（PDF 普通批注保留原有文字与链接，移动/删除底图像素后对应页面以图片写回原 PDF）。异常退出后重开同一文件可补写已记录的操作，外部修改冲突时保留本机编辑记录并提示
- [x] **编辑页交互**: 底部横向图片工具栏（水笔 / 荧光笔 / 文本框 / 批注选择框 / 像素选择框，悬浮显示原文本）与可展开 4×4 色板；批注选择框整条选择批注，像素选择框连同底图移动/截断（PNG 透明、JPEG/PDF 填白）；居中笔类粗细滑块每工具独立保存粗细与色板并持久化；`Ctrl+Tab` 在画面 / 工具栏 / 粗细 / 色板间循环，`Shift` 绘制吸附 0°/30°/45°/60°/75°/90° 直线，`Delete` / `Backspace` 删除选区，`Ctrl+滚轮` 缩放或调字号，`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` 撤销重做，`Ctrl+S` 手动保存
- [x] **默认色板与旧配置迁移**: 水笔默认红、蓝、绿、黑、白；荧光笔默认荧光黄 `#ffff00`、荧光蓝 `#00bfff`；文本框默认黑、红、蓝等；旧色板设置 v1→v2 自动迁移，自定义色位支持 `(25,25,25)` / `#fff` 等容错写法
- [x] **FastTXT / FastCmd 文件改名**: 选中时不预选扩展名，只选中文件主名，同步到双插件
- [x] **母子主题与视觉联动**: 切换母程序 → 子程序时主动传递深浅色状态，修复子程序关闭时变黑再打开的问题；浅色模式绿色改红色，插件头部统一默认字体
- [x] **验证**: `scripts/test-fastimage.js` 11 组、`scripts/test-fasttxt-rename-guide.js`、`scripts/test-fastcmd-platform.js`、`npm run build`、`npm run check:main`、`npm run check:theme`、`git diff --check` 全通过；三平台安装包发布到 Gitee / GitHub

---

## 2026-12-15（发行：2026.4.7）

### feat: 「打开方式」重构为文件模式 + 母子过渡动画 + 文件图标（决策80）

- [x] **推翻决策77 的搬运设计**: 77 把「用 HundunDesktop 打开」的文件搬进 FastTXT 数据目录并弹「移动 / 仅复制」询问，原文件被挪走、多出副本、每次都弹窗。现在带文件启动 = **文件模式**：文件留在原位置，不询问，`open-with.js` 只负责选子程序并把**绝对路径**交给插件；`importIntoLibrary` / `askImportMode` 与相关文案全部删除
- [x] **文件模式生命周期**: 冷启动 `process.argv` 带文件 → `index.js` 置 `fileMode=true`，`whenReady` **不创建母窗口**，只给 `PluginManager` 注册 `main:null` 的 `file` 会话（`addSession` 支持无母窗口），`startPlugin` 直接建子程序窗口；子程序关闭或打开失败（文件不存在 / 不支持 / 取消 / 启动异常）都 `app.quit()`，不留无窗口僵尸进程。普通启动 `fileMode` 恒为 false，母窗口 / 镜像 / 过渡 / 二次启动聚焦全部不变
- [x] **原位读写 API**: `plugin-preload` 暴露 `hundun.openFile.{getInitialPath,isFileMode,read,write,exitFileMode}` ↔ 主进程 `plugin:openFile.read/write/exit`；`PluginManager.openFileAuth` 按**窗口**登记宿主授权的绝对路径（插件不能借这条通道读写任意文件），`write` 走临时文件 + rename 原子写
- [x] **FastTXT 外部文档**: 新增 `js/external-doc.js`，外部文档与库内文件同构但带 `isExternal + absolutePath`，**不进 `files[]`、不写排序文件、不参与回收站 / 书签 / 同步**；`open-with.js` 收到路径直接进编辑器；自动保存 / `Ctrl+S` / `closeEditor` / `beforeunload` 识别外部文档走 `openFile.write`；编辑器内 Esc 与头部 ✕ 在文件模式下先保存再 `exitFileMode()`，普通模式照旧 `returnToParent`
- [x] **母子过渡动画（解决切换生硬）**: 原先进入是 `hide()` 母窗口 + `show()` 子窗口的硬切，母程序的 `LoadingMask` 与 `transition:exit` 监听都是死代码。现在**进入** = 蒙版 240ms 拉下盖住母程序后再启动子窗口，子窗口 `setOpacity(0)` → `show()` → 180ms 淡入，交接在蒙版之下；**退出** = 子窗口 180ms 淡出（主进程 `setOpacity`，不依赖插件实现蒙版）→ 母窗口出现并 300ms 滑开蒙版。返回总时长 **~500ms**（原 1800ms）
- [x] **修「返回母程序像先最小化再弹出」（CRT 关机/开机过渡）**: 子程序可以被拖到屏幕任意位置，而母窗口停在原处。**先试过让母窗口跟随子窗口位置**（`setBounds` / `setPosition`），实测在 Wayland 下**完全无效**——GNOME 合成器禁止客户端自行定位顶层窗口，`getBounds` 也不可靠（隐藏→显示后位置被重置）。改为**视觉衔接**掩盖位置跳变：子程序退场时宿主注入 **CRT 关机**动画（页面纵向收束成一条过曝亮线再淡出，`plugin:transition-enter` 触发，200ms，与 `:focus` 兜底同一条 `insertCSS` 注入链，插件无需实现）；母程序返回时播放 **CRT 开机**动画（`.console.crt-on`：从一条亮线纵向展开、亮度回落，300ms），蒙版同步快速淡出。用户注意力被「关机→开机」牵引，位置跳变不再突兀；X11/Windows 下 `setBounds` 可用，但统一走视觉方案保证各平台一致
- [x] **修「从插槽进入后子程序黑屏」+ `An object could not be cloned`**: 两个问题叠加。① `launchPluginWithTransition` 对**已可见**的窗口（从插槽「继续使用」/ 二次进入）也执行 `_fadeInPluginWindow`，把正在显示的窗口 `setOpacity(0)` 再淡入 —— Wayland 下透明窗口呈黑色，用户看到黑屏。修法 = 调用前判断 `reuseWindow`（窗口存在且可见且未最小化），复用时直接 `show()` 不碰 opacity。② 宿主在 `did-finish-load` 用 `executeJavaScript` 注入 `window.__hundunCrtOn = function () {…}`，赋值表达式的返回值是**函数**，Electron 把它克隆回主进程时报 `An object could not be cloned`；淡入触发处的 IIFE 返回 `undefined` 同理。修法 = 两处表达式末尾都补 `0`，保证返回可序列化值
- [x] **进入/退出统一为 CRT 关机⇄开机（去掉 Loading 蒙版）**: 进入时母程序不再拉下 Loading 蒙版，改为母程序自身播放 **CRT 关机**（`.console.crt-off`：界面纵向收束成一条过曝亮线，200ms）→ 主进程隐藏母窗口 → 子程序 **CRT 开机**（宿主注入的 `window.__hundunCrtOn()`，页面从一条亮线纵向展开、亮度回落，260ms）→ 淡入。退出则反过来：子程序关机收束 → 母程序开机展开。两个方向同一套视觉语言，`LoadingMask` 不再参与过渡（`maskPhase` 恒为 hidden）
- [x] **修「进入子程序白屏一下」**: 两层根因 —— ① 子窗口 `BrowserWindow` 没设 `backgroundColor`，Electron 默认白底，而插件 CSS 的深色背景要首帧渲染后才生效，`show()` 早于首帧的那一瞬露出白底；② 淡入在 `show()` 后立即开始，淡入的是一张还没内容的窗口。修法 = 创建子窗口时显式 `backgroundColor`（首帧前也是深底），淡入改为等 `did-finish-load` 后再让一帧才开始。插件可在 manifest 声明 `windowBackgroundColor` 覆盖
- [x] **修「母程序关机后子程序先显示一整块灰、然后才开机展开」**: 两层根因 —— ① 子窗口在开机动画之前就 `show()`：Wayland 下 `setOpacity(0)` 无效，窗口一显示就是底色；② **更要命的是插件 `body` 自带 `background:#141414`**，即使根元素已压扁成亮线，整块深灰仍铺满窗口 —— 这才是持续看到灰屏的真凶。修法 = 重排时序：窗口保持隐藏 → 页面 `did-finish-load` → `executeJavaScript` 把插件根元素**静态压扁成亮线**并给 `html` 加 `.hundun-crt-squashed`（`html/body` 背景强制 `transparent`，露出窗口的纯黑底）→ `show()`（此刻是黑屏 + 中央亮线，再无灰块）→ 下一帧播放 `.hundun-crt-on` 展开，260ms 动画结束后才移除 squashed 恢复 body 背景；窗口底色改纯黑（黑 + 亮线 = 「屏幕刚点亮」）。三条兜底（超时 / 加载失败 / 压扁 EJ 卡住）都走同一条「先压扁再 show」路径，绝不直接 show 整块底色。顺带修了三个潜伏 bug：① `querySelector('.a, .b, body')` 按文档顺序返回首个匹配，`body` 永远排在插件根元素前，动画全打在 body 上 → 抽出 `_crtSquashJs()` / `_crtExpandJs()` 逐个尝试取第一个存在的根元素；② `webContents.isLoading()` 在 `did-finish-load` 之后仍返回 true 数百毫秒，若用它判断「是否等事件」会永远等不到 → 改为 `did-finish-load` 里置显式标记 `__hundunPageLoaded`；③ `_fadeInPluginWindow` 改为返回 Promise（`show()` 后 resolve），`launchPluginWithTransition` await 它保住「返回即可见」语义，并补 `did-fail-load` / 5s 超时 / 400ms EJ 超时 / 窗口被关的兜底；子窗口定位 `setBounds` 改到 `show()` 之后（Wayland 下对隐藏窗口调用会被 clamp 到 minWidth/minHeight 且不可逆）
- [x] **母程序按 Esc / ✕ 退出也走 CRT 关机（音效不截断）**: `quitApp` 原先直接 `window-close`（延迟 1000ms 等退出音效），视觉上是硬切。现在与「进入子程序」「子程序退出」共用同一套 CRT 语言：0~200ms `crtOff` 收束成过曝亮线 → 200ms 通过新增的 `window-hide` IPC 隐藏窗口（渲染进程仍在，退出音效在后台继续播）→ 1000ms 音效播完后发 `window-close` 真正销毁进程。加 `isQuitting` 防连按重复关窗。
- [x] **文件图标（用户设想，采纳）**: 新增 `scripts/gen-file-icons.js`（零依赖手写 PNG/ICO，16×16 像素网格）：竖版纸张 + 右上折角 + 深色描边 + 奶油白纸面 + 底部品红色带，`.md` 纸面是霓虹青粗体 M，`.txt` 是四条错落文字线。Windows：NSIS 安装时释放 `file-icons/*.ico` 并把 ProgID `DefaultIcon` 从 `exe,0` 改为对应 ico，卸载清理；Linux：`extraResources` 带 `build/file-icons`，自定义 deb `afterInstall / afterRemove` 模板把 hicolor 图标装进 `/usr/share/icons/hicolor` 并刷新缓存（AppImage 无系统级安装，不处理）。**仍不抢默认关联**，只在用户自己选了本程序为默认后生效
- [x] **验证**: `scripts/test-open-with.js` 重写为 28 项（原位打开零弹窗 / 绝对路径 / 多候选 / 失败不影响原文件 / 旧搬运 API 已移除）；CDP 端到端：文件模式 11/11、普通模式 6/6、过渡时序 4/4；淡入时序专项（真实 BrowserWindow：压扁先于 show / 开机在 show 后 / 内联样式已清 / show 仅一次）5/5；Electron 回归 mirror-lock 20 / window-lifecycle 61 / settings-ipc 17 / fasttxt-rename-guide 15 / md-preview 48 全过；deb 构建通过，解包确认 `resources/file-icons/hicolor/*/mimetypes/` 与 postinst/postrm 内容正确（`test-mirror` 的「级联偏移」一项在改动前即失败，属 Wayland 定位差异，与本决策无关）
- [x] **发布**: 版本号改为 2026.4.7，构建三平台安装包并发布到 Gitee / GitHub，同时下线云端 2026.4.6 安装包

---

## 2026-12-03（第二次发行：2026.4.6）

### fix: 禁用整窗缩放并清除已持久化的缩放（决策79）

- [x] **问题**: 2026.4.5 只在 FastTXT 编辑器视图拦截了 `Ctrl+=` / `Ctrl+-`，但 Electron 默认菜单的 Zoom In/Out/Reset 绑定同样的按键，在文件列表视图和其他子程序里依然会把**整个窗口**放大缩小；Chromium 还会把缩放级别写进 `<userData>/Preferences` 的 `partition.per_host_zoom_levels`，用户误触 `Ctrl+-` 后即使更新、重启也回不到 100%
- [x] **第一道防线（启动早期）**: `src/main/zoom-guard.js` 的 `clearPersistedZoom()` 在创建任何窗口之前清空持久化记录 —— 必须建窗前清才能零闪烁，否则页面会先小一下再跳回；只改 `per_host_zoom_levels`，`Preferences` 其余字段原样保留，临时文件 + rename 原子写，文件损坏或被占用时放弃并交给第二道防线
- [x] **第二道防线（菜单）**: `disableWindowZoomShortcuts()` 重建应用菜单，只去掉 `viewMenu` 里的 `zoomin` / `zoomout` / `resetzoom` 三项，复制粘贴、DevTools、刷新等其余默认 accelerator 全部保留，重复调用幂等
- [x] **第三道防线（运行时兜底）**: 母窗口与每个子程序窗口 `did-finish-load` 后 `resetWebContentsZoom()`，发现非 0 则归零，`setZoomLevel(0)` 同时会再次清掉该 host 的持久化记录
- [x] **验证**: `scripts/test-zoom-guard.js` 17/17（纯 Node：清空持久化记录 / 保留其余字段 / 损坏文件不破坏 / 归零 / 幂等 / 异常不崩）；`scripts/test-zoom-disable.js` 6/6（Electron：zoom 三项消失、editMenu 与 DevTools 保留、幂等）

---

## 2026-12-03

### feat: FastTXT 编辑器字号快捷键（决策78）

- [x] **问题**: 编辑器只支持 Ctrl+滚轮缩放字号，键盘用户没有对应快捷键；直接绑 Electron 默认的 Zoom In/Out 会把整个 webContents 放大（窗口比例失衡）
- [x] **做法**: 抽出唯一入口 `adjustEditorFontSize(delta)`（字号 8~32px、行号行高同步、md 浏览模式同步活动块字号与字符宽度缓存）；`Ctrl/Cmd+=` / `Ctrl/Cmd+-`（含 Shift 变体 `+` / `_`）在 `keyboard.js` 里 `preventDefault + stopImmediatePropagation` 后走同一入口；Ctrl+滚轮、md 浏览区滚轮也收敛到它
- [x] **验证**: `scripts/test-zoom-shortcut.js`（真实 main.html + 真实脚本派发按键，6 组断言：放大/缩小/Shift 变体/8~32 clamp/主列表不拦截/整窗 zoomLevel 不变）
- [x] **文档**: 快捷键指南 zh/en 同步补 `Ctrl + = / Ctrl + -` 与 `Ctrl + 滚轮` 两行

### feat: 系统「打开方式」集成（决策77）

- [x] **目标**: 在文件管理器里右键「打开方式 / Open with」选中 HundunDesktop 后，程序自己判断用哪个子程序打开、并把文件放到子程序真正能读到的地方；不支持的类型与用户取消都要有正常反馈
- [x] **入口**: 冷启动 `process.argv`（兼容 Linux `.desktop` 的 `%U` → `file://` URI）、已在运行走 `second-instance` 的 argv、macOS 走 `open-file`；三条入口汇入 `src/main/open-with.js`，串行处理，不阻塞正常启动
- [x] **选子程序**: manifest 新增 `fileTypes`（FastTXT 声明 `.txt` / `.md`，安装侧加校验）；按扩展名 + `platforms` 筛候选，0 个提示「目前没有子程序能打开」并列出支持类型，1 个直接用（md 场景跳过选择），多个弹窗让用户按名字选
- [x] **搬文件**: 子程序只能读写自己的 `<userData>/plugins/<id>/file`，所以文件不在库里时问「移动并打开 / 仅复制并打开 / 取消」；已在库内完全不问。同名不同内容自动加 ` (2)`，同名同内容直接复用；移动时复制成功但删源失败不算失败，文件不会丢
- [x] **送到插件**: 新窗口用 `additionalArguments` 注入相对路径，`plugin-preload` 暴露 `hundun.openFile`；FastTXT 启动后自动打开该文件（先落盘未保存内容再切换）。窗口已经开着时改走 `plugin:open-file` IPC，实测第二次「打开方式」会把当前窗口切到新文件
- [x] **系统注册**: Linux `.desktop` 写入 `MimeType=text/plain;text/markdown;` 且 `Exec` 带 `%U`，`gio mime` 验证两个类型都能看到 HundunDesktop 候选；Windows 只写 `OpenWithProgids` / `SupportedTypes`，**不改默认关联**（不用 electron-builder 的 `fileAssociations`，它会抢走 `.txt` 默认程序）
- [x] **顺带修**: 单实例锁失败的第二个进程此前仍会建窗口、共用 userData；已在 `whenReady` 开头拦截，"打开方式"的第二次启动现在只把参数交给第一个进程
- [x] **验证**: `node scripts/test-open-with.js` 34/34；打包态 CDP 实测冷启动与二次启动两条链路，编辑器标题/内容/视图均正确并截图； deb 解包后 `gio mime` 核对注册候选

---

## 2026-12-01

### feat: 界面中文字体换成中文点阵像素字（决策76）

- [x] **问题**: 界面英文是 Press Start 2P 点阵像素字，中文却走 Noto Sans SC（系统无衬线）——同一行里「拖拽卡带到这里或按 Enter 插入」两种字形风格打架，且中文字形在小字号下与英文点阵颗粒完全不在一个体系里
- [x] **修法**: 随包内置 **Fusion Pixel Font 12px**（`fusion-pixel-12px-zh_hans.woff2`，694KB，SIL OFL 1.1，许可证见 `assets/fonts/LICENSE-fusion-pixel.txt`），注册成 `@font-face` 里的 `'Fusion Pixel CJK'`，插到 `--font-ui` 首位；渲染层所有硬编码字体栈（`'Noto Sans SC', 'Microsoft YaHei', …` 共 6 个文件 40 余处）统一收敛成 `var(--font-ui)`，原本 `'Press Start 2P', cursive` 的也改成 `'Press Start 2P', var(--font-ui)`，这样中文标题/按钮/菜单/徽章也跟着像素化
- [x] **只换中文，不动英文**: `@font-face` 用 `unicode-range` 只声明 CJK 区段（U+2E80-2EFF / 3000-303F / 31C0-31EF / 3400-4DBF / 4E00-9FFF / F900-FAFF / FE30-FE4F / FF00-FFEF），拉丁字母与数字照旧落到各元素原有的字体（多数是 Press Start 2P，少数是系统无衬线），宽度不变，混排行不会因为换字体而位移
- [x] **选 12px 而不是 10px（关键）**: Fusion Pixel 有 8/10/12 三种设计字号。10px 设计在界面主流的 11~12px 字号下会被抗锯齿抹成灰边，小字发虚（用户实测反馈「字小了看不清」）；12px 设计在 12px 字号下正好 **1 个点 = 1 个 CSS 像素**，且汉字点阵从 10×10 提到 12×12，笔画更舒展。故：
  - 10px / 11px 两类字号共 **39 处** 统一抬到 12px（导航标签、设置项标签、按钮文字、提示语、仓库页标签等）
  - 中文徽章「官方 / 使用中 / 已声明同步」由 9px、「运行中」由 8px 一并抬到 12px —— 原来这几个小到只剩一坨灰
- [x] **行盒对齐**: 像素字自带度量 1300/-300（=1.33em），比 Noto Sans CJK 的 1.48em 矮，会让卡片/行高缩 1~3px。`@font-face` 里补 `ascent-override: 116% / descent-override: 32% / line-gap-override: 0%` 顶成 1.48em，中英混排的行盒高度与改造前一致
- [x] **覆盖率实测**: 扫 `src/renderer` 全部 `.vue/.js/.html` 得到的 797 个 CJK 字符与中文标点，**缺字 0**（全在 zh_hans 子集内）；仍未命中的生僻字/emoji 继续落回系统字体，不会出豆腐
- [x] **验证**: 用 CDP 驱动真实窗口跑 8 个界面（主界面 / 设置-声音·主题·语言·插件·关于 / 仓库 / 帮助）逐个比对元素包围盒 —— **新增文本溢出 0**；主界面 74 个元素几何位移为 0；四套主题（馄饨黑/馄饨黄/掌机实装/接触印样）截图逐一复核；字形放大 4~6 倍确认 1:1 点阵无灰边
- [x] **已知的可见变化（均可接受）**: 12px 比原 11px 宽约 9%、比 10px 宽约 20%，几句长文案换行位置变了 —— 空插槽提示「拖拽卡带到这里或按 Enter 插入」变 3 行、仓库左栏「从云端覆盖到本地」的说明变 3 行，都仍在容器内、不溢出；仓库页 URL 行的省略号截断位置提前（该行本来就是 `text-overflow: ellipsis`）
- [x] **边界**: 只作用于母程序渲染层（`src/renderer`）。子程序（fast-txt / fast-cmd / music / task / calculator）各自带独立 CSS，**不动**；文本编译器里用户输入与编辑的正文因此不受影响；输入框仍是 `font-family: inherit`（继承 `--font-ui`），只是用户自己敲的中文也会是像素字形

## 2026-11-30

### feat: 仓库页新增「断开云端仓库」（决策75）

- [x] **问题（用户反馈）**: 仓库一旦关联上就断不开了 —— `linkRemote` 只把 `enabled` 置 true，界面上没有任何解绑入口，想换仓库只能删 `sync/config.json`
- [x] **修法**: `sync-service.js` 新增 `unlinkRemote()`，只清「绑定关系」（`remoteUrl / provider / username / createdAt / lastSyncAt / lastResult` + `enabled:false`），**访问令牌与本地数据全部保留**：`token.bin` 与 `tokenStorage` 不动、`userData/.git` 与已入库文件不动（不 reset、不 clean、不 rm），`scopes / branch` 属同步偏好故保留；断开是幂等的，重复调用回 `NOT_LINKED`
- [x] **入口**: 「只有勾选的子程序才会进仓库」那句下方新增品红危险按钮「断开云端仓库」，首击只上膛（变「再点一次断开」+ 脉冲辉光 + 红色说明），5 秒内再点才执行；断完回到未关联的两种接入界面，结果条提示「令牌和本地文件都还在」
- [x] **安全**: 新增 `sync:unlink` IPC，与两个「覆盖」动作一样要求 `confirm:true`（preload 固定带 confirm，主进程再校验一次）；右栏键盘序列尾部追加该项，`.kb-selected` 高亮走品红而非主色
- [x] **测试**: `scripts/test-sync-service.js` 新增用例「断开云端: 令牌/本地文件/.git 全留, 配置退回未关联」（含 `sync()`/`pull()` 断后直接 `NOT_LINKED`、重复断开幂等），**18 项全过**；`npm run build` 通过
- [x] **CDP 实测**: 隔离 HOME + 无密钥环（明文令牌降级路径）实跑 —— 按钮位于 scopeHint 之下、两击断开后页面回到接入界面、「创建并关联」仍可用（令牌还在）、左侧四个动作变灰禁用
- [x] **边界**: `.git` 与自动生成的 `.gitignore` 保留（断开不销毁历史），要彻底清掉得手动删 `userData/.git`

### fix: Music 音频文件不进入云端仓库同步（用户反馈）

- [x] **问题**: 用户反馈 Music 里存的音乐文件没同步到云端仓库。根因在 `plugins/music/manifest.json` 的 `sync.paths` 写成了 `[]` —— 按决策67 语义这是「只同步 `hundun.storage` 元数据 JSON、不传文件目录」，而音频文件实际落在 `userData/plugins/music/file/`（`music:importFile` 导入、`getFastTXTBasePath` 落盘），于是音频本体被 `.gitignore` 白名单整体排除，云端只有曲库/分组元数据（`hundundesktop-data/music.json`）
- [x] **修法**: `music/manifest.json` 的 `sync.paths` 改为 `["file/"]`，与 fast-txt / fast-cmd 一致 —— 音频文件随元数据一起进库。同步服务本身不改逻辑，只改声明；`sync-service.js` 里「如 Music 的音频」旧注释改为「如 TASK 的任务列表」
- [x] **文档校正**: `README.md`、`docs/PLUGIN_SPEC.md` 把 Music 从「只传 JSON」例子里拿掉、换成 TASK
- [x] **测试**: `scripts/test-sync-service.js` 夹具改为反映真实 manifest（music `{paths:["file/"]}`、task `{paths:[]}`、新增无 sync 的 calculator），并新增用例「勾选 Music 后音频文件进库；TASK `paths:[]` 只同步 JSON 不传文件」。**19 项全过**
- [x] **提醒**: 单文件 >50MB 仍会被跳过（`MAX_FILE_BYTES`）；音频以 git blob 形式入库，仓库体积会随音频增长，属预期权衡

### fix: 覆盖动作改为「完全覆盖」（镜像式，范围=勾选子程序）

- [x] **问题（用户反馈）**: 两个「覆盖」力度过轻 —— 从云端覆盖到本地用 `reset --hard` 但**不 clean**（本地多余的未跟踪文件留下来，效果像「追加」）；从本地覆盖到云端用 `push --force` 会把**云端未勾选子程序的文件也删掉**。用户要「完全覆盖」：以源端为准镜像式全量覆盖、删掉目标端多余文件，且**只覆盖本机勾选开启同步的子程序、未勾选的保持现状**，不合并、不弹冲突。
- [x] **核心实现**（`sync-service.js`）: 新增 `scopeTopPaths()`（勾选范围顶层路径）+ `buildMirrorTree()`（用临时 `GIT_INDEX_FILE` 构造合成 tree：范围内路径取 sourceTree、范围外保持 targetTree）+ `commitTree()`。两个方向对称复用：
  - `overwriteLocal` = 合成 tree（范围内=云端、范围外=本地 HEAD）→ `reset --hard` 合成 commit → `git clean -fd` 删本地范围内多余（尊重 `.gitignore`，被忽略的 Cache/超大文件/令牌不删）
  - `overwriteRemote` = 合成 tree（范围内=本地 HEAD、范围外=云端）→ `commit-tree`（parent=云端 HEAD）→ `push --force`
- [x] **底层扩展**（`git-service.js`）: `execGit` 支持 `opts.env`（临时 index 需要 `GIT_INDEX_FILE`），固定安全配置仍放最后、不可被覆盖
- [x] **区分两种覆盖**: 「完全覆盖」（overwrite）范围内整树替换、不合并不弹冲突；「冲突覆盖」（`resolveConflicts`）只处理 merge 后仍冲突的文件、按文件二选一
- [x] **测试**: `test-sync-service.js` 新增「完全覆盖·本地→云端：云端范围内多余文件被删、未勾选插件保持」「完全覆盖·云端→本地：本地范围内多余文件被删、未勾选插件保持」，改写原「未跟踪文件保留」用例为「完全覆盖删多余」。**21 项全过**；`npm run check:main` 通过
- [x] **已知语义边界**: 覆盖会造合成 commit，本地/云端范围外内容各自保持，故覆盖后两者历史分叉 —— 这是「未勾选保持现状」的必然结果；此后 `sync` 的 merge 会保留云端尚未同步的插件文件（防丢数据），"取消勾选的删除是否传到云端"只在无分叉的 fast-forward 下发生

## 2026-11-26

### release: 2026.4.4 发行（2026 Q4 第 4 次发行）

- [x] **包含**: 决策74（「检查更新」从「开浏览器」改为「下载并装好」：安装包定位 + 流式下载校验 + 按平台安装 + 三段进度弹窗）、关于页「版本」值右对齐（决策74 补充）、发版脚本 `publish-gitee-assets.js`（新增 `--force`）
- [x] **这一版起更新链路真正闭环**: 2026.4.4 装好后，之后每个版本都能「检查更新 → 立即更新 → 输一次管理员密码 → 自动装好并重启」，不再跳浏览器；Linux AppImage 与 Windows NSIS 走各自路径，连密码都不用
- [x] **升级说明**: 数据位置不变（Linux `~/.config/hundundesktop` / Windows `%APPDATA%\hundundesktop`），升级不丢数据；从 2026.4.2/4.3 升到本版仍需**手动装一次**（旧版本的更新器里没有安装能力），此后才是一键
- [x] **两个下载源**: Gitee Release 附件 + GitHub Release 资产（带 sha256 digest），更新器按 Gitee → GitHub 顺序取，国内默认走 Gitee

### fix: 「检查更新」从「开浏览器」改为「下载并装好」（决策74）

- [x] **问题来源（用户反馈）**: 2026.4.2 检查到 2026.4.3 后点「前往下载」，程序只是用浏览器打开了 gitee 页面；预期是程序自己把新版装好。两个原因叠加：① 更新流程里根本没有下载/安装环节，只有 `shell.openExternal`；② 2026.4.3 的 release **一个安装包资产都没上传**（GitHub 端 assets 为空，Gitee 端只有源码 zip），所以 `downloadUrl` 为空，代码只能退回「打开 release 页面」
- [x] **安装包定位**（`src/main/update-service.js`）: 新增 `detectTargetKind`（打包态 + 平台 + `$APPIMAGE` → `deb` / `appimage` / `exe` / `dmg`，dev 运行返回 null）、`resolveDownloadSources`（按 **Gitee → GitHub** 顺序取 latest，**只认 tag 与目标版本完全一致**的 release，避免下到旧包，同 URL 去重）、`collectAssetCandidates`（按类型后缀筛资产 + 下载域名白名单）、`planInstallSteps`（纯函数，安装命令计划可单测）
- [x] **流式下载**（`downloadTo`）: 写 `.part` 临时文件 → 校验 `content-length` 与实际字节一致 → 校验 `sha256`（GitHub 资产带 `digest` 时）→ 校验文件魔数（deb 认 `!<arch>`、AppImage 认 ELF、exe 认 MZ）→ 原子 rename。超时用**空闲超时**（45s 无数据才断），73MB 的包在慢网下不会因总时长被杀
- [x] **按平台装好**（新增 `src/main/update-installer.js`）: Linux deb → 先试 `sudo -n dpkg -i`（免密装机直接成），失败落 `pkexec dpkg -i`（系统授权框输一次密码），装完 `app.relaunch()`；AppImage → 原地替换 `$APPIMAGE` 文件（chmod 755 + 同目录 rename 原子替换）后以新文件重启（进程内路径是临时挂载点，不能用 `app.relaunch`）；Windows → NSIS `/S` 静默安装，拉起后进程主动退出交给安装器重启；macOS → 打开 dmg 由用户拖入。安装文件路径强制校验在 `<userData>/updates/` 内，安装前再验一次魔数
- [x] **界面**（`Settings.vue`）: 「发现新版本」主按钮改「立即更新」；点下去变成「下载进度条（百分比 + 已下载/总量）」→「正在安装（提示可能要输管理员密码）」→「已安装完成，应用即将重启…」；任何一步失败才弹「更新失败 + 手动下载」兜底。进度事件在 IPC 前**节流 10 次/秒**（73MB 会切上千块，逐块发会淹掉渲染进程）
- [x] **弹窗样式**（`Modal.vue`）: 无按钮弹窗不再渲染空的右栏与分割线；`.modal-message` 加 `overflow-wrap:anywhere`（更新失败会带安装包文件名，之前长路径把按钮挤出屏幕），`.modal` 宽度收成 `min(700px, 92vw)`
- [x] **发版配套**: 新增 `scripts/publish-gitee-assets.js`（把 `dist/` 里本版本的 deb / AppImage / exe 挂到对应 Gitee Release 附件，同名旧附件先删再传，>100MB 跳过并提示）；`build.electronLanguages` 收到 `["en-US","zh-CN"]`（locales 36MB → 860KB，AppImage 105MB → 96MB，否则超 Gitee 单附件 100MB 上限）。**今后每次发行都必须跑这个脚本**，否则「立即更新」只会报「该版本还没有上传可用的安装包」；GitHub 端用 `gh release upload v<版本> <deb> <AppImage> --repo luofengwuqi/Hundun-Desktop --clobber` 补同一对包（GitHub 为每个资产生成 sha256 digest，更新器下载时会校验）
- [x] **验证**: `npm run build` / `check:main` 通过；`scripts/test-update-install.js` **68 项** + `test-check-update` **46 项**全过；线上实测 `resolveDownloadSources` 能拿到 Gitee 的 deb 与 AppImage；用 2026.4.2 的测试包经 CDP 实点：发现新版本 → 立即更新 → 进度 6%（4.2MB / 64.4MB）→ 安装 → 落盘 deb 与 `dist/` 产物 **sha256 完全一致**；把提权命令换成返回 0 的桩再跑一遍，走到「已安装完成，应用即将重启…」并真实重启；提权命令换成返回 126 的桩，界面给出「已取消管理员授权」+「手动下载」
- [x] **已知边界**: ① 已装好的 2026.4.2/4.3 里是旧更新器，**第一次升级到带本修法的版本仍需手动装一次**，之后才是「一键装好」；② 两个源的安装包已齐（Gitee 附件 + GitHub Release 资产，互为兜底；本地 sha256 与 GitHub digest 一致），国内默认先走 Gitee；③ 应用内自动安装 deb 需要一次系统授权（`pkexec`），无法绕过

### fix: 旧安装包下线 + 更新链路不再依赖 latest 指针（决策74 补充）

- [x] **下线旧包**: 移除 v2026.4.1 / v2026.4.2 / v2026.4.3 的安装包（Gitee 6 个附件、GitHub 6 个资产），三个旧版本页首加一条「本版安装包已移除，请下载最新版 2026.4.4」提示；Gitee 自动生成的源码 zip/tar.gz 保留。现在两端只有 2026.4.4 提供二进制
- [x] **事故（本次踩到）**: 给旧 Release 加提示后，Gitee 的 `releases/latest` 从 v2026.4.4 变成了 v2026.4.3 —— Gitee 的 latest 取的是「最近发布/编辑」的那条，编辑旧 Release 正文会把指针顶飞。后果：更新器在 Gitee 侧报 `version-mismatch`，而国内 GitHub 不可达时会一直「已是最新」。已用「PATCH 最新版正文（带真实内容变更）重新发布」把指针顶回 4.4，并把这条坑写进 AGENTS
- [x] **修法**: ① `resolveDownloadSources` 改为**按 tag 精确取包**（`/releases/tags/{tag}`，Gitee/GitHub 都支持），取不到才退回 latest 并校验 tag 是否目标版本；② `checkForUpdate` 改为**两源并行查询、取版本最高者**，任一源 latest 过期/被顶飞都不会误报「已是最新」，`usedFallback` 仍表示主源是否失败
- [x] **验证**: `test-check-update` 46 → **50 项**、`test-update-install` 68 → **73 项**全过（新增：Gitee latest 落后仍以 4.4 为准 / GitHub 不可达时用 Gitee 且标记 usedFallback / tag 接口 404 退回 latest / tag 返回别的版本判 version-mismatch）；线上实测三类安装包均返回 `[gitee, github]` 双源，`checkForUpdate('2026.4.4')` 正确判为已最新

### fix: 关于页「版本」值贴在标签后面（用户反馈）

- [x] **问题**: 版本行的值 `v2026.4.3` 紧贴「版本」标签，右侧留一大片空白再接「检查更新」按钮；而下面「技术栈 / 系统」两行的值都是右对齐到卡片右缘（752）。原因是三个 flex 子项只有按钮带 `margin-left:auto`，值跟着标签走
- [x] **修法**: 让值接管 `margin-left:auto`（`.about-link.detail-item .link-value`），按钮的 `margin-left` 归零、间距交给 `.about-link` 的 `gap:12px`，值 + 按钮组成右侧群组。实测值右边缘 650.4 = 按钮左边缘 662.4 − 12
- [x] **备选（未采用）**: 把「检查更新」移到三行下方，三行值共用同一条右边缘（752）—— 列完全齐但多占约 40px 高度并引出滚动条，且推翻决策53「按钮在最右」的布局，用户选择保留行内按钮
- [x] **验证**: CDP 实测改前 `value.right=323`（贴标签）→ 改后 `value.right=650.4`、与按钮间距 12.0；截图核对三个主题下渲染无回归

## 2026-11-25

### fix: 字体本地化 + 更新检测 Gitee 备用源（决策73）

- [x] **问题来源（2026.4.2 用户反馈）**: ① 首次启动子程序白屏很长时间；② 母程序英文字体不是像素风格；③ 刚下载完没法检测最新 release
- [x] **根因**: 三者同源 —— 字体经 `fonts.googleapis.com` 在线加载（`<link>` 是 render-blocking 资源），中国大陆不可达 → 连接超时阻塞首帧渲染（白屏）+ `Press Start 2P` 加载失败退化为系统字体（像素风丢失）；更新检测走 `api.github.com`，国内网络同样不稳（检测失败）
- [x] **字体本地化**: 下载 `Press Start 2P` woff2（仅 latin 分片 12.5KB）随应用打包 —— 母程序放 `src/renderer/assets/fonts/`（`main.css` 内 `@font-face` + `font-display:swap`），内置子程序共享一份放 `plugins/fonts/`（新增 `fonts.css`，各 `main.html` 用 `../fonts/fonts.css` 引用）。移除母程序 `index.html` 与 calculator/task/fast-cmd/fast-txt 四处 `main.html` 的 Google Fonts `<link>`。`Noto Sans SC`（202 分片过大）改为系统字体 fallback（Microsoft YaHei / PingFang SC / Source Han Sans），中文显示不受影响
- [x] **更新检测 Gitee 备用源**: `update-service.js` 新增 `GITEE_FEED`（`gitee.com/api/v5/repos/luofengwuqi/chaos-lite/releases/latest`），主源 GitHub 失败时退回 Gitee 检测版本号；`extractReleaseInfo` 适配 Gitee 字段（无 `html_url` → 按 owner/repo/tag 拼、无 `published_at` → 退用 `created_at`）；白名单加 `gitee.com`；`checkForUpdate` 返回 `usedFallback` 标记。Gitee 无安装包资产（仅源码 zip），故 `downloadUrl` 为空，下载仍引导 GitHub release 页
- [x] **验证**: `npm run build` 通过，字体打包为 `out/renderer/assets/press-start-2p-*.woff2`（12.5KB）且产物无外网字体 `url()`；`check:main` 通过；`test-check-update` 46 项断言全过；新增 Gitee fallback 逻辑验证（主源 500 → 自动退 Gitee → hasUpdate=true / 主源成功不 fallback）

### release: 2026.4.3 发行（2026 Q4 第 3 次发行）

- [x] **包含**: 决策66 应用设置改存 `settings.json` + 决策67 用户数据仓库同步上移母程序（四个独立动作 / 覆盖类二次确认 + 备份 tag）+ 决策68 镜像锁改用「停放」语义 + 决策69 FastTXT 文件夹改名与快捷键指南 + 决策70 主题键盘导航两列网格 + 决策71 可复用帮助页（含 Gitee 令牌真实截图图文教程）+ 决策72 仓库页键盘适配，以及「保存令牌后创建并关联变灰」修复
- [x] **升级无感**: 数据仍在 `%APPDATA%\hundundesktop`（Windows）/ `~/.config/hundundesktop`（Linux），升级不丢数据；主题/语言等设置已从 localStorage 迁到 `settings.json`，老版本数据首次读取时自动补写（只补不覆盖）

### feat: 仓库页键盘适配（决策72）

- [x] **此前仓库页除 Esc 外没有任何键盘交互**：App.vue 全局键处理在 `repoVisible` 时只留了 Esc，其余按键一律吞掉。现在 SyncView 自建一套与设置页同款的「左栏 / 右栏」两区键盘模型
- [x] **左栏（四个同步动作）**：`↑`/`↓`（W/S）选动作，`Enter` 执行（危险动作照旧走「上膛」二次确认），`→`（D）进入右栏。未关联时动作不可用，Enter 给一声 error 提示而不是静默
- [x] **右栏（扁平的聚焦项，随关联状态/冲突动态伸缩）**：`↑`/`↓` 选、`→` 也前进、`←`（A）回左栏、`Enter` 执行或聚焦。聚焦项 = 令牌输入 → 保存令牌 → 接入表单（未关联）或 同步范围勾选 + 插件勾选 + 冲突解决按钮（已关联）。**不支持同步的子程序不进键盘序列**（跳过置灰行）
- [x] **输入框处理**：`Enter` 聚焦输入框（含 `select()` 全选），聚焦后键盘交给原生（输入 / Tab 换焦点），方向键不再被劫持；Esc 由 App.vue 全局关页
- [x] **焦点高亮**：新增 `.kb-selected` —— 左栏动作复用 hover 的左侧色条 + 描边（危险动作用品红）；右栏输入/按钮用主色描边 + 辉光，scope 勾选行用底色 + 内描边。纯视觉提示、不改布局
- [x] **页脚提示**：`ESC 返回` → `↑↓ 移动 · Enter 确认 · ESC 返回`（i18n 新增 `keys.repoNav`，zh/en）
- [x] **验证**：`npm run build` 通过；CDP 驱动真实 dev 应用实测 11/11（打开仓库页 / 左栏 ↑↓ / 进右栏选令牌框 / ↓ 选保存按钮 / ← 回左栏 / Enter 聚焦输入框 / 输入态不劫持 / Esc 关闭）+ 已关联态下 scope 勾选行 ↓ 遍历 3/3，全过

## 2026-11-24

### fix: 仓库页「保存令牌」后按钮变灰，看起来像没保存（决策67 修复）

- [x] **现象**: 填令牌点「保存」，输入框被清空、提示说已保存，但「创建并关联」立刻变灰点不了，看起来像保存失败
- [x] **根因**: 两层叠加 —— ①「创建并关联」的禁用条件只看输入框 `!tokenInput.trim()`，而保存成功后输入框会清空（防泄露设计）→ 按钮立刻被锁死；②令牌状态只看 `config.tokenStorage`，解密失败/换机器后它仍是 `safeStorage`，hint 撒谎说「已保存」。**主进程链路本身是好的**（`updateConfig({token})` 实测写 `token.bin`、trim/清除都正确，`createGiteeRepo` 早有 `readToken()` fallback）
- [x] **修法**: ①新增 `hasToken` 真实状态（取自 `status().hasToken`，保存/清除/建库时同步更新），hint 与按钮都以它为准 —— 有已保存令牌时「创建并关联」保持可点，title 提示「使用已保存的令牌」；②`createGiteeRepo`/`link` 传 token 改为 `tokenInput.trim() || undefined`，留空即用主进程已保存的；③placeholder 跟随状态（已保存时显示「已保存的令牌（留空再保存 = 清除）」）；④保存成功文案改为「令牌已加密保存到本机，可直接点「创建并关联」」，清除时单独提示「已清除保存的令牌」
- [x] **测试**: 新增 `scripts/test-token-save.js` **10 项**（Electron 真实交互）—— 已保存令牌 / 首次保存两种状态各 5 项：初始按钮状态、保存后输入框清空、**保存后按钮可点（核心回归）**、hint 反映真实令牌、结果条给出可继续的提示。`test-sync-service` 17 项回归全过
- [x] **坑**: 多用例 Electron 测试脚本里 `win.destroy()` 关掉最后一个窗口会触发 `window-all-closed` → app 自动退出，**后面的用例根本没机会跑**（静默只跑第一组）；必须 `app.on('window-all-closed', () => {})` 拦住。另一个坑：两个窗口用同一个 preload 路径会命中模块缓存串状态，每个用例要独立文件名

### feat: 可复用帮助页 + Gitee 访问令牌图文教程（决策71）

- [x] **三层可复用结构**: 内容注册表 `src/renderer/help/topics.js`（一篇教程 = 一条配置，正文 `{zh,en}`，含步骤 / 线稿 / 外链 / 补充说明）→ 通用渲染 `src/renderer/components/HelpView.vue`（与设置页/仓库页同壳，`z-index:1003` 盖在最上层）→ 全局主机 `App.vue` 顶层挂一份并 `provide(HELP_PROVIDE_KEY, openHelp)`。任何组件两行就能挂一个问号：`const { openHelp } = useHelp()` + `@click="openHelp('gitee-token')"`，不用自己渲染覆盖层、不用管 z-index
- [x] **新增一篇教程只改 `topics.js`**：组件与主机零改动。步骤可配 `art`（内置线稿 key）或 `image`（真实截图路径，填了就优先用图），未来换真截图不用动组件
- [x] **首篇 `gitee-token`**: 4 步（头像 → 设置 / 私人令牌 → 生成新令牌 / 只勾 `projects` / 立刻复制、只显示一次）+ 3 条补充（GitHub 的生成路径、留空保存会清除令牌、无密钥环时界面标「明文保存」）+ 「在浏览器打开 Gitee 令牌设置」外链（走既有 `app:openExternal`，https 白名单）
- [x] **图 = 真实 Gitee 截图（前三步）+ SVG 线稿（第 4 步）**：前三步用隔离的 Edge 实例 + CDP 实际截取 Gitee「头像下拉 / 私人令牌页 / 生成表单」，裁剪到只留操作区域、头像打码，仓库名与令牌列表等账号信息一律不入图；生成表单先真实点击成「只勾 projects」再截（Gitee 的 user_info 是基础权限不可取消）。第 4 步「令牌只显示一次」必须真生成一枚令牌才截得到，故保留 `help/art.js` 线稿。`step.image` 优先于 `step.art`，`maxWidth` 控制每步显示宽度；教程文案与真实界面对齐（「账号设置」而非「设置」）
- [x] **入口**: 仓库页令牌栏 label 旁一个圆形问号，未关联引导语旁再一个（第一次接触令牌的人最需要帮助）
- [x] **键盘**: 帮助页打开期间 ESC 优先关闭、其余键一律吞掉不透传底层页面；打开即聚焦「返回」按钮，纯键盘用户按 Enter 就能退出
- [x] **验证**: 深色中文 / 浅色英文 / 未关联态截图逐张核对（4 步 4 图 3 补充 1 外链齐全），ESC 后回到仓库页，焦点行为正确，控制台零错误；`npm run build` 与 `check:main` 通过，sync/settings 回归全绿

### fix: 设置→主题键盘导航改两列网格语义 + README 去掉「游戏掌机」表述（决策70）

- [x] **键盘逻辑不合理在哪**: 主题卡是 `grid-template-columns: 1fr 1fr` 的**两列网格**，而通用列表导航是「↑↓ 逐个 / ← 直接回左栏」—— 套在网格上就斜着跳：↓ 从右列卡跳到下一行的**左列**卡；← 永远无法在行内左移（一动就退出到标签栏）
- [x] **网格语义导航**: 新增纯函数 `src/renderer/utils/grid-nav.js`（`gridNavigate(index, count, cols, key)`，无依赖）—— ↑/↓ 整行跳（±2，越界钳边）、→ 行内右移（最右列与奇数末尾单项不动）、← 行内左移（**最左列再按 ← 才退回左侧标签栏**，保留全局返回语义）；WASD 归一化为方向键；非方向键返回 null 交给通用分支（Enter 仍执行选中项）
- [x] **顺带修「激活后高亮跳卡」**: 官方/非官方激活态切换会改变列表形状（官方卡显隐 + 恢复入口增减），原扁平下标会指到另一张卡上。新增 `activateTheme(action)`：应用主题后按主题 id 在**新列表**里重新定位 `detailIndex`，高亮始终跟着刚激活的主题走；三处模板点击与键盘 Enter 都走它
- [x] **README 去掉「游戏掌机」**: 标语改「复古像素风的桌面效率工具」，简介改「卡带式桌面效率应用」（保留卡带隐喻、不再提掌机/游戏掌机），计算器一行改「复古像素风计算器」
- [x] **测试**: 新增 `scripts/test-grid-nav.js` **25 项**（纯 Node，直接 `require()` ESM 纯函数）—— 不斜跳/钳边/最右列不动/最左列退出/WASD 归一化/Enter 透传/空列表与越界/3 项列表形状，全过；`npm run build` 前台构建通过
- [x] **跑法**: `node scripts/test-grid-nav.js`

### feat: FastTXT 文件夹改名 / Ctrl+Tab 切换浏览编辑 / 首启投放快捷键指南（决策69）

- [x] **fix 文件夹改名无效**: 两处拦截 —— ①`startRename` 开头 `if (file.isFolder) return` 直接吞掉文件夹；②键盘 `M` 分支与 ✎ 按钮都写着 `!file.isFolder`。现改为**文件和文件夹都能改名**，只拦回收站/已删除项（`file.deleted`），不再按 `isFolder` 挡
- [x] **fix「改名了但刷新就变回去」的老隐患**: `loadFilesFromDisk()` 每次重建 `files` 数组里的对象，而由 `v-for` 渲染出来的卡片闭包里握着的是**上一批对象**（孤儿对象）。`confirmRename` 改的是孤儿 → 内存看着成功、磁盘没动。现 `startRename` 先按 `id` 从当前 `files` 里解析出 `target`，后续全部读写走 `target`；`confirmRename` 开头再解析一次兜底
- [x] **feat 文件夹改名要连带子条目**: 目录改名后子项的 `parentPath` / `id` 会指向旧路径。重命名成功后遍历 `files`，把 `parentPath === oldId` 的子项改写成新 `id`；若当前正处在被改名的那个文件夹里（`isFolderMode && currentFolderPath === oldId`），同步把 `currentFolderPath` 也换掉
- [x] **改名参数校验**: 新增 `INVALID_NAME_RE = /[\\/:*?"<>|]/`，拒绝含路径分隔符与 Windows 非法字符的名字、拒绝 `.`/`..`；`api.rename` 返回 `false` 时不再静默，弹「磁盘上改名失败」；两条新文案进 i18n（`modal.renameInvalid` / `modal.renameDiskError`，zh/en）
- [x] **feat Ctrl+Tab 切「浏览 ⇄ 编辑」**: 编辑器视图的分支里新增 Ctrl/Cmd+Tab —— 仅对 `.md` 文件生效，按一次切一次（`setMdMode(mdMode === 'browse' ? 'edit' : 'browse')`），非 `.md` 文件按了不改变任何状态。两处让路：`handleEditorKeydown` 开头对 Ctrl/Cmd+Tab 立即 return（否则会被当成「插入两个空格缩进」）；`md-preview.js` 里 md 预览 textarea 的 keydown 开头同样直接 return，不与全局抢。浏览/编辑两个按钮补 `title="Ctrl+Tab"`
- [x] **feat 首启投放《快捷键操作指南.md》**: 新增 `plugins/fast-txt/js/shortcuts-guide.js`（中英两套正文 + `getShortcutGuide()` 按当前 locale 选文件名：中文 `快捷键操作指南.md` / 英文 `Shortcut Guide.md`）；`filesystem.js` 新增 `ensureShortcutGuide()` 与标记文件 `.shortcuts-guide.v1`
- [x] **只投一次，不反复回灌**: 标记文件存在就直接跳过 —— 用户把指南删了、改名了、拖进回收站清空，都不会再长出来。老用户也补投一次（不覆盖已有同名文件）
- [x] **顺带修「默认文件重复生成」**: `createDefaultFiles()` 原判断 `existing.length > 0` 会被 `.order.json` 这类隐藏文件骗过，导致默认三件套重复写；改为「只按非隐藏文件判断有无内容」
- [x] **测试**: 新增 `scripts/test-fasttxt-rename-guide.js` **15 项**（mock `window.hundun.fs` 加载真实 `main.html`）—— 指南存在 / 删掉不复活 / ✎ 可改文件夹 / 子条目 id 重写 / 磁盘目录确实改名 / `M` 可改文件夹 / 非法名被拒 / 同目录重名被拒 / `.md` 的 Ctrl+Tab 两向切换 / 编辑态不插缩进 / 非 `.md` 不改变视图，全过；`scripts/test-md-preview.js` 48/48 回归通过。跑法：`env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron --no-sandbox scripts/test-fasttxt-rename-guide.js`

### fix: 镜像锁改用「停放」语义，杜绝同一插件被两个窗口各开一份（决策68，修订决策65）

- [x] **回归现象**: 决策65 用「窗口可见」判定占用。但过渡动画里窗口**已创建、还没 show**（那 900ms），可见性判定为"没人用" → 镜像窗口趁这个空档又建了一份，同一个插件出现两个窗口；界面上两边插槽还都装着它
- [x] **新口径（语义标记，不看可见性）**: 新增 `parkedPlugins: Set<pluginId>` —— 只有「用户点了返回母程序」或 `suspendPlugin` 才把实例标为停放、不算占用；其余一切状态（可见 / 最小化 / 动画中未 show）都算在跑。`isPluginHeld()` 简化为「窗口存在且未停放」
- [x] **维护点**: `returnToParent`（两个分支，按会话批量停放）/ `suspendPlugin` 置位；`startPlugin` 复用分支、`launchPluginWithTransition` 出场、`resumePlugin`、窗口 `closed`、`_discardHiddenInstance`、`removeSession` 复位
- [x] **接管可见性**: `_discardHiddenInstance` 向原会话母窗口发 `plugin-reclaimed`，渲染层 `releaseSlot()` 收回插槽 —— 不再出现「两边插槽都装着同一个应用」
- [x] **自愈兜底**: 渲染层把 foreign 列表写入统一走 `applyForeignIds()`，插槽里的卡带一旦出现在「别处运行」列表就自动收回（漏事件也能自愈）
- [x] **测试**: `scripts/test-mirror-lock.js` 扩到 20 项 —— 新增「过渡中（未 show）的实例不能被镜像抢」「接管时原会话收到 plugin-reclaimed」「接管后旧实例销毁」；`test-mirror` 61 项、`test-window-lifecycle` 61 项回归全过
- [x] **真实 UI 实测**: 主窗口启动 FastTXT → 开镜像（镜像只显示「运行中」徽章、点它是被拒）→ 主窗口返回 → 镜像接管成功、主窗口插槽自动清空、徽章转给对方；`/json` 目标确认磁盘上只有 **一个** fast-txt 子窗口

### feat: 母程序内置「用户数据仓库」同步（决策67）

- [x] **入口**: 底部按钮群第 4 个「仓库」（`+ / 设置 / 仓库 / 插槽`），键盘 `←/→` 可选中，回车打开全屏仓库页（`SyncView.vue`，与设置页同壳：50px 头 / 圆角 50px / 主题开关复用全局 `.toggle-*`）
- [x] **页面布局（左 1/3 四动作 + 右 2/3 详情）**: 左栏四个等分按钮 —— 「从云端拉取到本地 / 从本地推送到云端 / 从云端覆盖到本地 / 从本地覆盖到云端」；右栏上栏是扁的 Gitee 令牌输入（存/清），下栏是已关联信息 + 已装子程序勾选清单（不支持同步的置灰并标「未声明同步」），底部一条结果条 + footer 的 git 版本 LED 与 ESC 提示
- [x] **仓库根 = userData 本身**: 直接在 `<userData>` 原地 `git init`，不做副本、不搬目录 —— 归档的位置永远是真实数据的位置，不存在「两份数据谁是准的」这种问题
- [x] **白名单而非黑名单**: `.gitignore` 先 `*` 排除一切，再逐级 `!` 重新包含：`settings.json`、`hundundesktop-data/*.json`、用户勾选插件的目录。**Cache / Local Storage(leveldb) / 未勾选插件 / 令牌文件 / sync 配置自身** 一律不进库（已用 `git ls-tree` 逐项验证）
- [x] **子程序靠 manifest 声明**: 新增 `sync` 字段（见 `docs/PLUGIN_SPEC.md` 3.5）。fast-txt `{paths:["file/"], ignore:[".trash/",".order.json",".bookmarks.json",".git/"]}`、fast-cmd `{paths:["file/"]}`、task 与 music `{paths:[]}`（数据全在 `hundun.storage`，只传 JSON）。不写该字段 = 不可同步
- [x] **两种接入**: ① Gitee 代建（填令牌 → `POST /user/repos` 建私有空库 → 立即关联）② 已有仓库（填地址+令牌，拉取合并）。令牌优先 `safeStorage` 加密存 `sync/token.bin`，无系统密钥环时降级明文并标记 `tokenStorage:'plain'`
- [x] **四个动作各管一件事（不再有"全自动同步"）**: `pull` = 本地改动先落成提交 → `fetch` → `merge`，**不推**；`push` = `add -A` → 有暂存才 commit → `push`，**不拉**（被拒回 `REJECTED` 让人先拉）；`overwriteLocal` = `fetch` → 打备份 tag → `reset --hard FETCH_HEAD`（**不 clean**，未跟踪文件保留）；`overwriteRemote` = 提交 → 打备份 tag → `push --force`
- [x] **覆盖类动作三层保护**: ① 界面上要点两次 —— 第一次"上膛"（按钮整块转品红、图标换警告三角、文案变「再点一次确认」，5 秒不点自动撤回）② preload 对这两个方法固定传 `{confirm:true}`，主进程再校验一次（不是 `true` 就回 `NEED_CONFIRM`）③ 执行前自动打本地备份 tag `hundun-backup-<动作>-<时间戳>`，结果条里把 tag 名报出来，随时 `git reset --hard <tag>` 回滚
- [x] **云端分支不存在的判定**: 不能只看 `fetch` 的 stderr —— 本地目录远端或裸仓库没有该分支时 git 可能"静默成功"却什么都没拿到。`fetchRemoteBranch()` 之后必须再 `git rev-parse --verify --quiet FETCH_HEAD` 验一次，为空则回 `EMPTY_REMOTE`，此时「云端覆盖本地」明确拒绝、不动本地一个字节
- [x] **不静默删东西**: 取消勾选时用 `git rm --cached` 移出索引、**本地文件保留**，结果里回报 `untracked` 清单；>50MB 文件跳过并列入 `.gitignore`，本地文件不动；任何"删除"都在返回结构里逐条说出来
- [x] **安全**: `sync:*` IPC 全部经 `isMainWindowSender` 守卫；错误统一过 `gitService.sanitize(err, {token})` 抹令牌；一律 `execFile` + 参数数组（无 shell），渲染进程传不进 git 参数；`GIT_TERMINAL_PROMPT=0` 禁交互
- [x] **测试**: `scripts/test-sync-service.js` **17 项集成**（本地裸仓库当远端真实跑 git）—— 白名单只放行该放的、令牌不进 `.git/config`、无改动不产生空提交、远端他人提交能合并、冲突报 CONFLICT 不自行丢改动、按「保留本地」解决后推送成功、取消勾选后文件出库但本地保留；**另加四个动作各一项**：推送不拉取 / 拉取不推送 / 本地未提交改动先落提交再合并（不丢）/ 本地覆盖云端后远端被替换且留下备份 tag / 云端覆盖本地后本地被替换而未跟踪文件保留 / 云端为空时覆盖本地报 `EMPTY_REMOTE` 且不动本地。全过

### remove: 移除 FastTXT 云端文档库（同步能力上移母程序）

- [x] **原因**: 决策56 的云端库是「一个插件一个远端仓库」的思路，只能同步 `fast-txt/file/`，其他子程序的数据要同步就得各写一套。现在统一到母程序「仓库」按钮（决策67），FastTXT 不再保留自己的一套
- [x] **移除面（前端）**: 底部 ☁ 按钮、`css/cloud.css`、`js/cloud.js`、`main.html` 的云端视图与引用、`app-state.js` 的云按钮与标题栏绑定、`init.js`/`theme-sync.js` 的 `themeToggleCloud`、`keyboard.js` 的 `currentView === 'cloud'` 转发、`i18n.js` 中英两套 `cloud.*` 文案（约 225 行）
- [x] **移除面（主进程）**: `registerFastTXTCloudIPC()` 整段（250 行：`readCloudConfig`/`writeCloudConfig`/`withCloudLock`/`cloudErrorPayload`/`sanitizeCloudOptions`/7 个 `fasttxt:cloud:*` 通道）、`plugin-preload.js` 的 `window.hundun.cloud`、`git-service.js` 中仅供云端库使用的 `setupRepo`/`syncRepo`/`resolveConflicts`/`repoState`/`disable`/`commitAll`/`ensureIgnoreFile`/`mergeRemote`/`fetchRemote`/`pushBranch`/`aheadBehind`/`lastCommit`/`currentBranch`/`changedFiles`/`mergeInProgress`/`cloudSiblingPath`/`IGNORE_LINES`（文件从 687 行降到 262 行，只留 `detectGit`/`runGit`/`readConflicts`/`buildAuthUrl`/`sanitize`/`classifyNetworkError` 等母程序仓库同步复用的部分）
- [x] **老用户遗留物**: `plugins/fast-txt/cloud.json` 与 `file/.git/` **保留不删、也不再读取**。想彻底清掉可手动删除这两个，文档不受影响（`STORAGE.md` 第 14 节已写明）
- [x] **验证**: 全插件 JS `node --check` 通过；FastTXT 页面实测初始化无 JS 错误（4 个底部按钮，无云端入口）；`test-sync-service`（17）与 `test-settings-store`（21）回归通过；`npm run build` 通过

### feat: 应用设置改存 `settings.json`，与子程序数据同级（决策66）

- [x] **原因**: 主题 / 语言 / 音效 / 插件排序一直存在渲染进程 `localStorage`，实际落点是 `<userData>/Local Storage/leveldb/` —— Chromium 引擎内部格式，用户既看不懂也没法单独备份，还没法纳入「用户数据同步」（子程序数据全是 `user-data` 下的纯 JSON）
- [x] **新位置**: `<userData>/settings.json`（与 `hundundesktop-data/<plugin-id>.json` 同级）。结构 `{ schema, updatedAt, theme, locale, sound{soundEnabled,volume}, plugins{order,removed,orderVersion}, meta }`
- [x] **主进程负责写**: 新增 `src/main/settings-store.js`（不依赖 electron，可纯 Node 单测）—— 键白名单 + 值归一化（音量钳到 0~100、插件顺序丢脏项/去重）+ **原子写**（临时文件 + rename）。三条硬约束：① 文件不存在**不创建、不写默认值**（真正发生用户操作才落盘）② 解析失败把坏文件改名 `settings.json.corrupt-<时间>.json` 留存，**绝不在坏文件上写** ③ `schema` 比当前新时字段原样保留、schema 不降级
- [x] **渲染层同步取值**: preload 在加载阶段用一次 `sendSync('settings:get-sync')` 拿整份快照挂到 `window.electronAPI.settings`，之后 `get()` 全在内存 —— 主题/语言 store 仍是**同步**初始化，首帧不闪。写走 `invoke`（主进程校验）并广播 `settings:changed`，镜像窗口跟着换主题
- [x] **老数据迁移（只补不覆盖）**: 新增 `src/renderer/utils/app-settings.js` 门面 + `getSettingMigrating()`。`settings.json` 没有该项时读老 `localStorage` 键补写一次（theme/locale 是裸字符串，sound/plugins 是 JSON，orderVersion 是数字字符串，各按原格式解码）；**已有值优先、老键保留不删**（可回滚），并写一条 `meta.localStorageMigratedAt` 痕迹
- [x] **改动面**: `stores/theme.js`、`utils/sound-settings.js`、`i18n/index.js`、`stores/plugin.js` 四处 6 个键的读写全部改走门面；`src/main/index.js` 新增 5 个 IPC；旧 `CONFIG_KEY/REMOVED_KEY/ORDER_VERSION_KEY` 常量删除
- [x] **测试**: `scripts/test-settings-store.js`（21 项，纯 Node）+ `scripts/test-settings-ipc.js`（17 项，真实 preload/IPC/跨窗口广播）+ `scripts/test-settings-migration.js`（20 项，夹具页 import 真实门面验证只补不覆盖）。全部通过；`test-userdata-policy.js`（25）与 `test-check-update.js`（46）回归通过；真实 dev 应用启动后确认 5 个老键全部迁入 `settings.json`

### fix: 镜像模式「子程序运行锁」误锁多个应用（决策65）

- [x] **现象**: 主窗口 A 反复进出几个子程序后，镜像窗口 B 里**一堆应用同时显示「运行中」**、点进去被拒。实际 A 屏幕上只有一个子程序在跑
- [x] **根因**: 子程序「返回母程序」走 `returnToParent`，只是 `hide()` 窗口，实例仍留在 `windows` 里（这是为「返回后可瞬间切回」保留的）；而占用判定用的是「`windows` 里存在窗口」→ 历史上开过的每一个应用都被算作 occupied，`getForeignPlugins` 把它们全部推给镜像窗口
- [x] **新口径**: 新增 `isPluginHeld(pluginId)` —— 只有**可见**或**最小化**（可从任务栏恢复）的窗口才算「真在跑」；纯 hide 的保留实例不算。`getOccupiedPlugins()` 改用它，`getForeignPlugins` / `_broadcastPluginState` 随之正确
- [x] **跨会话接管**: 启动守卫拆两档 —— 对方会话真在跑 → 照旧拒绝并提示；对方只剩隐藏实例 → 新增 `_discardHiddenInstance()` 回收（先解绑 `windows`/`pluginOwner` 再 `close()`），本次启动照常进行。`closed` 回调加身份校验（`windows.get(id) !== pluginWindow` 则跳过清理），避免旧窗口的清理把接手者的新记录删掉
- [x] **推送时机**: `startPlugin`（含「已在运行」复用分支）、`launchPluginWithTransition`（隐藏旧插件后）、`returnToParent`（两个分支）、`suspendPlugin` 后各补一次 `_broadcastPluginState()`，镜像徽章才能及时释放
- [x] **测试**: 新增 `scripts/test-mirror-lock.js`（13 项）—— 基线占用 / 返回后释放 / 进出三应用只锁当前 / 接管隐藏实例并销毁旧窗口 / 接管后原会话再启被拒 / 最小化仍算占用；既有 `test-mirror.js`（61 项）与 `test-window-lifecycle.js`（61 项）回归全过

### feat: 应用默认排序改为 FastTXT → Music → TASK → FastCmd → CALC（决策64）

- [x] **原因**: 原顺序来自 `fs.readdirSync` 的目录返回顺序（`calculator, fast-cmd, fast-txt, music, task`，与字母序也不保证一致），既不是产品意图，也不稳定
- [x] **基线**: `stores/plugin.js` 新增 `DEFAULT_ORDER = ['fast-txt','music','task','fast-cmd','calculator']` —— 磁盘扫描合并结果一律按基线稳定排序（未列出的用户安装插件保持原相对顺序排尾部）；`DEFAULT_PLUGINS` 兜底数组同步重排
- [x] **一次性迁移**: 新增 localStorage 键 `hundundesktop-plugin-order-version`（当前 `2`）。老配置里 `hundundesktop-plugins` 保存的旧顺序会盖掉新默认值，故 `init()` 末尾在 `loadFromStorage()` 之后检查版本，低于当前值时按基线重排一次并回写；此后用户拖拽排序不再被打回（`migrateDefaultOrder()`）
- [x] **不动的东西**: 拖拽 / Ctrl+↑↓ 排序（决策46）语义不变；已移除名单、enabled、customSettings 均保留；设置页插件列表与卡带货架读同一 store 顺序，无额外改动
- [x] **验证**: 纯逻辑用例覆盖「磁盘 readdir 序 / 旧默认序 / 带第三方插件 / 全未知 / 已是最新序」五种输入，输出均为目标顺序且第三方插件相对顺序保持

---

## 2026-11-18

### release: 2026.4.2 发行（2026 Q4 第 2 次发行）

- [x] **包含**: 决策61 非官方主题「接触印样」+ 决策62 检查更新接通 GitHub Releases + 决策63 Windows 数据目录改落 `%APPDATA%`
- [x] **产物**: `HundunDesktop Setup 2026.4.2.exe`（NSIS，x64）、`hundundesktop_2026.4.2_amd64.deb`
- [x] **升级注意（重要）**: 2026.4.1 及更早的 Windows 用户数据仍在 `<安装目录>\user-data`，**必须先运行 2026.4.2 安装包**（安装器的 `customInit` 会在旧卸载器动手前把数据复制到 `%APPDATA%\hundundesktop`）；**不要先手动卸载旧版**，否则数据会随安装目录一起被删除

### fix: Windows 卸载 / 覆盖安装会清空 user-data（数据目录改落 %APPDATA%，决策63）

- [x] **问题定位**: 决策47 的便携判定是「exe 旁目录可写即便携」，而 electron-builder 默认 `perMachine:false` → per-user 装到 `%LOCALAPPDATA%\Programs\HundunDesktop`（用户可写）→ 判为便携 → 数据放 `<安装目录>/user-data`。而 NSIS 卸载器执行 `RMDir /r $INSTDIR`，**覆盖安装（升级）也会先跑旧卸载器** → 数据随安装目录一起被删。wine 实测复现：卸载清空、重新安装同样清空
- [x] **新策略**: `paths.js` 抽出纯函数 `shouldUsePortableMode()` —— 开发态恒便携；**Windows 打包态一律非便携**（数据固定落 `%APPDATA%\hundundesktop`，与安装位置无关）；AppImage 非便携；deb 按安装目录可写性判定（行为不变）。便携需求改为**显式开关** `--portable` / `--portable-mode` / `HUNDUN_PORTABLE=1`，此时卸载清空数据由用户自担
- [x] **旧数据迁移**: 新增 `migrateLegacyUserData()` —— 打包态非便携时首次启动把 `<exe目录>/user-data` **补齐**到新目录（`force:false` 不覆盖已有文件、跳过 Cache/GPUCache/Crashpad 等纯缓存目录、写标记 `.user-data-migrated-from-install-dir` 只迁一次、原目录保留不删）
- [x] **安装器救援**: 新增 `build/installer.nsh` 的 `customInit` —— 升级跑的是**旧版卸载器**，应用侧迁移来不及，故在 `.onInit`（install Section 之前）先 `xcopy` 复制 `$INSTDIR\user-data` 到 `$APPDATA\${APP_PACKAGE_NAME}`；失败只记日志不中断安装。（`customUnInstall` 在 `RMDir` 之后执行，救不了；只有 `customRemoveFiles` 能替换 RMDir）
- [x] **验证**: `scripts/test-userdata-policy.js` 25 项断言（策略矩阵 / 开关解析 / 迁移补齐·不覆盖·跳缓存·标记·幂等·同目录·缺目录）；wine 端到端「装旧版 → 造数据 → 装新版」数据出现在 `%APPDATA%\hundundesktop` 且内容正确、安装目录 user-data 已消失；「卸载」后 `%APPDATA%` 数据幸存；打包态启动实测使用 `%APPDATA%\hundundesktop`（生成 Cache/Local Storage/installed-plugins），启动迁移补齐遗留文件并写标记
- [x] **注意**: 已发布 2026.4.1 及更早的 Windows 用户，升级前**不要手动先卸载**（否则新版安装器没机会兜底）；升级完成后数据才真正搬到 `%APPDATA%`

### feat: 设置 → 关于页「检查更新」真实可用（GitHub Releases 更新源，决策62）

- [x] **更新源**: 暂用 GitHub Releases `api.github.com/repos/luofengwuqi/Hundun-Desktop/releases/latest`（公开仓库匿名限额 60 次/小时/IP，检查频度足够）；feed 抽成 `UPDATE_FEED` 常量（`type/owner/repo/api/page`），日后换自建服务器只需换配置 + 在 `ALLOWED_HOSTS` 放行域名，IPC 与渲染层契约不变
- [x] **主进程模块**: 新增 `src/main/update-service.js`，零依赖、`fetchImpl` 注入以便单测
- [x] **安全约束**: URL 白名单（必须 https 且 host ∈ `api.github.com` / `github.com`）；10s `AbortController` 超时；返回 `{ ok, reason }` 结构不抛异常
- [x] **版本比较**: 按「年.季度.次数」三段**数字**比较（`2026.4.10 > 2026.4.9`，不是字符串比较）；`v` 前缀归一；带 prerelease 后缀或非三段号一律判为不可用
- [x] **按平台选包**: win32 → `.exe`（`.exe.blockmap` 不会误中）、linux → `.deb` 优先退回 `.AppImage`、darwin → `.dmg`；选中资产的 `browser_download_url` 一并返回
- [x] **交互**: 点「检查更新」先弹「🔍 正在检查」→ 结果分态弹窗（🆕 发现新版本带「前往下载」/ 以后再说、✅ 已是最新、⚠️ 检查失败含 reason）；「前往下载」直接打开 Release 页；流程内用 `closeModalSilent` 切换弹窗避免叠 exit 音效，`checkingUpdate` 防重入
- [x] **IPC**: 主进程 `ipcMain.handle('update:check')` → `updateService.checkForUpdate(app.getVersion(), process.platform)`（平台取主进程真实值）；preload 暴露 `electronAPI.checkForUpdate()`
- [x] **i18n**: zh/en 移除 `updateTitle` / `updateMsg`（开发中），新增 `updateChecking*` / `updateFound*` / `updateGoDownload` / `updateLater` / `updateLatest*` / `updateFail*`（占位 `{version}` / `{current}` / `{reason}`）
- [x] **测试**: `scripts/test-check-update.js`（纯 Node）46 项断言 —— 版本解析/比较、白名单、平台选包、payload 抽取、六条失败路径（URL 不放行 / 404 / 403 限流 / 超时 / 网络 / 坏 payload）与端到端四场景；另 `scripts/test-check-update-ipc.js`（Electron）5 项验证 preload 暴露与 IPC 往返
- [x] **已知**: tag 必须为 `v?数字.数字.数字`（prerelease 后缀拒绝）；网络不通时弹「检查失败 (timeout)」，用户可重试


### feat: 新增非官方主题「接触印样 / CONTACT SHEET」（布局级重排，决策61）

- [x] **概念**: 母程序换成一册摊在灯箱上的 35mm 接触印样 —— 卡带货架 = 一条斜过整张纸的胶片，卡带 = 一格横向画幅，选中 = 红墨框住这一格，插槽 = 待装帧的空位，底栏 = 片边压字
- [x] **布局破坏（DOM 与键盘导航零改动，仅 CSS 层）**: 内容区左右留白归零 → 胶片条**整幅出血**并整体倾斜 -1.5°（两端被窗口边缘裁掉，像片还在窗外）；卡带 128×192 竖卡 → **162×108 横画幅**（3:2 片格），间距收窄到 6px 只剩片基；信息栏从居中 24px 像素字改为**左对齐 33px 压缩体 + 蜡笔划线**，右上补 `SHEET 01 / 35MM / ISO 400` 注记；底部三个圆按钮改为**滚花旋钮**（`repeating-conic-gradient` 齿纹）+ LOAD/SET/MIRROR 铭牌，整行与插槽同轴；插槽换成斜纹占位 + 虚线裁切框（转 1.2°）
- [x] **材质**: `.console::before` 由 CRT 扫描线改为 24px/120px 双层**灯箱坐标纸**；胶片条上下**齿孔按 35mm 片规**（间距 20px ≈ 4.75mm，背光透白）；每格左下角留一道插件主色**校色块**；机身 50px 圆角 → 3px 纸张倒角 + 四角十字规；弹窗 = 裁好的相纸（1px 墨线 + 硬投影 + 虚线分隔）
- [x] **选中态**: 画幅内侧 2.5px 红墨描边（保留画幅自带 1px 墨边）+ 格号转红加粗 + 画幅提亮上浮；格名仅悬停时浮在片边。早期试过「手绘椭圆蜡笔圈」，粗且必然溢出画幅压到片基与邻格，已弃用
- [x] **接入**: `THEME_REGISTRY` 新增条目（带 `preview` 字段）→ `themeBodyClass` / `THEME_BODY_CLASSES` 支持 `contact-mode`；i18n `settings.contactSheet`（馄饨…→「接触印样」/ CONTACT SHEET）；设置页非官方卡预览皮改由注册表驱动，新增 `.theme-preview.contact`（斜置胶片 + 红圈）
- [x] **修复（溢出）**: ①`.cartridge-row` 只写 `min-width:100%` 会覆盖基样式 `max-content`，而它是 `.cartridge-shelf`（flex 容器）的 flex item、默认 `flex-shrink:1` → 片基被压回窗口宽度、画幅仍按内容宽排出去，滚到末端就出现「画幅悬在纸面上」（实测 #004 之后没有片基）；改为 `width:max-content + min-width:100% + flex-shrink:0`：少卡时铺满整幅，多卡时片基跟着内容走。②信息栏标题补 `min-width:0`，长插件名才会省略号截断，不至于把右侧 `SHEET 01 / 35MM / ISO 400` 顶出纸外
- [x] **修复（信息栏大字顶部被裁）**: `.cartridge-info-name` 为做省略号带 `overflow: hidden`，而 `line-height: 1.04` 比字形还矮 —— CJK 墨迹顶出行盒就被裁平，「设」字最上一笔削掉约 1.5px（`overflow: visible` 对照渲染实测高出 3 个设备像素）。改 `line-height: 1.22` + `padding-top: 2px` 给足行盒余量，同时把 `.cartridge-info` 的 `margin-top` 由 14px 提到 19px，整行大字往下挪 8px、离头部不再贴边
- [x] **修复（头部与四角）**: ①机身圆角 `3px` → **`18px`**（设置页 `settings-view` 同步，开关时圆角不跳），内圈纸边细框随之给 `9px` 内圆角，看得出是"切圆的相纸"；②撤掉 `.console::after` 上那 8 道十字规短线 —— 实际尺寸下它们只在角落空白处露头，左上那道竖线正好落在「馄饨黑」标签下方，像掉了个标点；③顶栏那条实心通栏细线改为**两端 9% 淡出的折痕线**，不再和纸边细框凑成"双层框"（底栏仍保留实线，它是片边压字的地脚）
- [x] **验证**: 无头 Chromium 按 800×540 实拍主界面 / 设置页 / 弹窗三屏核对，修掉三处问题（选中圈被基样式底色填成灰椭圆、滚花过厚、遮罩被 scoped 样式压回 0.85 黑）；`esbuild` 语法校验 theme.js / i18n / main.css 全通过

## 2026-11-17

### feat: Music 键盘操作重做（焦点分区 + 键盘焦点环，决策60）

- [x] **主页面**: 进入默认选中「播放/暂停」；第一行 ←→ 走 `上一首 / 播放暂停 / 下一首 / 播放模式 / 队列`，第二行只有 `音乐库`，`↓` 下去、`↑` 回来；空格或 Enter=确认当前项（空格不再固定播/暂停，而是跟焦点走）
- [x] **音乐库**: 进入后默认选中当前分组第一首；`Esc` 回主页面（焦点回到音乐库把手）。左列 `新建分组 / 全部音乐 / 其他分组`，右列 `搜索框 / 歌曲列表`，底部 `导入 / 打开文件夹 / 刷新`；`←→` 换列、`↑↓` 换行，列表到底再 `↓` 落到按钮群、按钮群 `↑` 回到歌曲列
- [x] **分组列**: ↑↓ 直接切组（切完歌曲列回到该组第一首），`→` 进歌曲列，Enter 在「新建分组」上开输入框
- [x] **搜索**: `↑` 从第一首进搜索框、`/` 或 `f` 直接进；`Esc`/`Enter` 结束输入并选回当前组第一首
- [x] **歌曲**: Enter/空格入播放队列（沿用 `queuePlayTrack`，不打断正在播的），Delete 走原删除确认
- [x] **走带按钮样式**: `.tp-play` 去掉 `border-width: 3px / border-color: accent / color: accent`，只保留更大尺寸；未选中时与其它键同款灰边 —— 避免"看起来永远是选中态"
- [x] **队列**: 沿用旧逻辑（↑↓ 选、Shift+↑↓ 排序、Delete 移除、Enter 播放）
- [x] **焦点环**: 新增 `css/keyboard.css` —— **单环**：选中时只把边框点亮成主色（外加一圈弱辉光），不再叠第二层阴影环；播放键的常驻主色边框去掉，未选中时边框/文字与其它走带键一致，"当前选中"完全由焦点环表达。只在键盘操作时渲染（`pointerdown` 收起并把状态对齐到点到的控件，纯鼠标操作不会冒焦点框）
- [x] **健壮性**: `renderSongs` 里把越界的选中行收回到最后一条（删最后一首后不会留下空选中）
- [x] **验证**: Electron 实拍 + DOM 断言走了 40 余步键盘序列（默认焦点、走带行移动、进出库、分组切换、搜索输入、入队、删除、底部按钮群、空库兜底），全部符合预期；`node --check` 16 个脚本语法通过

## 2026-11-13

### chore: 主程序版本号改为「年.季度.次数」（决策59）

- [x] **规则**: 一次发行 = 一个版本号 `YYYY.Q.N`。`YYYY` = 发行年份（4 位），`Q` = 发行日所在自然季度（`1` = 1–3 月 / `2` = 4–6 月 / `3` = 7–9 月 / `4` = 10–12 月），`N` = 该季度内第几次发行（从 `1` 起，每次发行 +1，换季度归零）。例：2026 年 Q4 首次发行 = `2026.4.1`，同季度再发一次 = `2026.4.2`，2027 年 Q1 首次 = `2027.1.1`。**只数发行次数，与发行当天是几号无关**，替代原「主版本.年.月日」的 `26.2.1024` 式日期版本
- [x] **本次迁移**: `26.2.1024` → **`2026.4.1`**（2026 Q4 第 1 次发行）；同步 `package.json`、`package-lock.json`（顶层 + `packages[""]` 两处）、`plugins/fast-txt/manifest.json`、FastTXT 头部徽章 `v26.2` → `v2026.4.1`
- [x] **文档**: `README.md` 新增「版本号规则」小节（季度对照表、示例、唯一事实源）；`AGENTS.md` 追加决策59 并更新最后更新日期
- [x] **不改**: 其他内置卡带 manifest 的 `1.0.0`（插件自身版本）；决策56 与 2026-10-24 日志中的旧版本号（历史留痕）；其他馄饨系列软件（用户要求暂不动）

## 2026-11-11

### refactor: 以 Music 为规范统一 FastTXT / FastCmd 的文件导入（决策58）

- [x] **背景**: FastTXT / FastCmd 的拖入导入还是最早期的写法 —— `FileReader.readAsText()` 读文本再 `api.writeFile()` 重写盘，然后在渲染层 `require('fs').unlinkSync()` 删源文件；Music 的 `importer.js` 已经是一套成熟规范，三者不一致
- [x] **旧实现的问题**: 丢 BOM / 改编码（PowerShell 5.1 依赖 UTF-8 BOM）、重名直接覆盖、写盘失败仍删源文件、不支持文件夹、无成功/失败反馈、Linux `text/uri-list` 无兜底、类型过滤各写一份
- [x] **主进程**: 新增 `registerImportIPC()` —— `files:scanFolder` 递归扫描（深度 4 / 上限 2000 / 忽略隐藏）、`files:importFile` 白名单终审 → 字节级复制 → 成功后删源。扩展名白名单按 `pluginId` + 平台决定（FastTXT `.txt/.md`；FastCmd Linux `.sh` / Windows `.bat/.cmd/.ps1`，读 `FASTCMD_PLATFORM` 与插件内平台覆盖保持一致）；重名加 `" (2)"` 不覆盖；`targetDir` 走越界校验；源文件已在库内直接拒绝，防止复制后删源破坏原文件；返回 `relPath`
- [x] **preload**: `window.hundun.imports = { scanFolder, importFile }`，与 `music` API 同构
- [x] **插件**: 新增 `plugins/{fast-txt,fast-cmd}/js/importer.js`，与 Music 同构 —— 同步 `snapshotDrop`（`Files` / `webUtils` / `File.path` / `text/uri-list` / `text/x-moz-url` / `text/plain`）、`webkitGetAsEntry` 文件夹兜底、批量 `importPaths` 计数 + `finalizeFsChange` 收尾 + toast、动态拖入蒙层（主题变量自适应）、捕获阶段 `dropEffect='copy'`
- [x] **不破坏内部拖拽**: 捕获阶段 `onDrop` 用 `hasFiles()` 区分 —— 外部文件才 `stopPropagation()`，应用内排序/回收站/碎纸机的 drop 原样放行
- [x] **入口收拢**: 删除 `file-actions.js` 里的 `handleGlobalDrop` / `importFile` 与 `events.js` 里 document 级的 dragover/drop 监听；`init.js` 调 `setupDragImport()`；`main.html` 引入 `importer.js`
- [x] **配套**: FastTXT 新增 `toast.js` + `toast.css`（独立类名前缀，深浅色变量自适应）；两插件 i18n（zh/en）新增 `import.*` 键
- [x] **验证**: 20 项自动检查全绿（14 个 JS 语法、两页脚本合并编译无重复顶层声明、i18n 键、渲染层 uri-list/快照/过滤/批量、主进程真实代码的 BOM 保留 / 重名 / 白名单 / 越界 / 库内拒绝 / 身份反查 / 子目录 / 目录扫描 / FastCmd 平台白名单）；真实 XDND 端到端：外部拖入 → `importFile` 调用 + 成功 toast + 统一收尾，同时应用内拖拽冒泡 drop 未被误拦
- [x] **未移植**: Music 的「文件/文件夹选择对话框」菜单入口未加 —— 两插件的 `+` 菜单是新建专用，加入口要改键盘导航与 i18n，本轮聚焦拖入链路；如需可用主进程 dialog 能力补上

### fix: 全局清除点击后的 UA 焦点描边（那圈黄框）

- [x] **现象**: 点击按钮 / 输入框后，元素边缘出现一圈突兀的黄橙色边框，和界面配色完全不搭
- [x] **原因**: 全项目（母程序 + 4 个子程序）都没有 `:focus` 复位。Chromium 默认描边用 `-webkit-focus-ring-color`，这个值取自**系统 GTK 主题的高亮色** —— 换台机器/换个主题就变成黄、橙、蓝；另外 `element.focus()` 这类程序化聚焦也会被判为键盘模态而画出描边
- [x] **修复**: 统一在样式入口加 `:focus, :focus-visible { outline: none }` —— `src/renderer/assets/styles/main.css`（母程序）、`plugins/{music,task,fast-txt,fast-cmd}/css/base.css`、`plugins/calculator/index.html` 内联样式、`hundundesktop-prototype.html`
- [x] **兜底**: `plugin-manager.js` 的 `did-finish-load` 里 `insertCSS` 同一条规则，覆盖用户自己装的第三方插件（内置插件仍保留各自那份，方便插件作者在更高优先级下自定义）
- [x] **清理**: 删掉 `Settings.vue` 里按类名逐个 `outline: none` 的补丁（`button/nav-tab/theme-option/...` 列了一串，漏一个就冒框），改由全局规则做唯一来源
- [x] **文档**: `docs/PLUGIN_SPEC.md` 新增 4.4「焦点描边（必加）」，告诉插件作者带上这两行、键盘反馈改用类名或 `border-color`
- [x] **验证**: postcss 解析 6 处样式全部通过；`out/renderer` 实拍点击 `.slot-btn`、music 点击 `#pinBtn`，`document.activeElement` 的 `outline` 均为 `none 0px`；`npm run build` + `check:main` 通过
- [x] **备注**: 本机无头环境复现不出黄框（Chromium 对鼠标点击 `<button>` 不套 `:focus-visible`），黄框来自系统主题高亮色、属于环境相关，所以按根因做全局兜底而不是逐个元素打补丁

### fix: Music 空态右栏相对磁带垂直居中

- [x] **现象**: 音乐库为空时，右栏「还没有音乐」+「打开音乐库」看起来比左侧磁带偏上一截，两块内容对不齐
- [x] **原因**: `player.css` 的空态覆盖 `.music-app.library-empty .stage-panel { justify-content: center }` 居中的是**整个 stage-panel 盒子**（中心 257px），而磁带是贴底摆放的（中心 300px），两者天然差着约半个磁带高度；内容越少，这点偏差越明显
- [x] **走错的弯路**: 先按「底部对齐」改成 `flex-end + padding-bottom:18px`，实测按钮底边与磁带底边同为 430px 是齐了，但短内容整块沉到右下角，构图偏沉 —— 否决，改为居中
- [x] **修复**: `padding-bottom: calc(18px + 130px)` 把内容块底边压到磁带中心线（18 = 与左栏共用的底边内缩，130 = 磁带 260px 高的一半），再用 `.panel-inner { transform: translateY(50%) }` 把块自身中线抬到该线上。用 translateY 而不是算 padding，块高度随文案/i18n 变化都不用重调
- [x] **验证**: Electron 实拍 + `getBoundingClientRect()` —— `.panel-inner` 中心 300px = `#cassette` 中心 300px（深/浅色一致）；播放态不受影响（选择器只作用于 `.library-empty`）
- [x] **坑**: 无头截图里浅色主题的按钮会是荧光绿 —— `--accent-primary` 过渡未重绘的旧图层缓存，改窗口尺寸强制重绘后即恢复 `rgb(195,39,43)`，不是样式问题

## 2026-11-10

### feat: 弹窗类提示同样优先用 SVG 图标（切换卡带/插槽/移除）

- [x] **问题**: 卡带本体已经用上 SVG，但**切换卡带确认弹窗**里 `.modal-message` 仍是 `${icon} ${name}` 拼出来的字符，同一个插件在货架上是蓝音符、进弹窗就变回 emoji，观感割裂
- [x] **正文内联**: 新增 `pluginIconHtml(plugin, px)` —— 有 `iconSvg` 就输出带内联样式的 `<span>` + 补过 `width/height` 的 svg（原字符串没有尺寸，缺省会按 300×150 撑开），否则回退转义后的 emoji。覆盖切换卡带 `current/target`、镜像互斥/已在运行两处 `busyOtherMsg`、设置页移除确认与移除成功文案（共 8 处）
- [x] **弹窗大图标**: `Modal.vue` 增加 `iconSvg` / `iconColor` prop，有 SVG 就渲染图片（56×56，颜色走 `--modal-icon-color`），`icon` 仅兜底；`showModal()` 尾部追加这两个参数，插槽「运行中」大弹窗已接入
- [x] **安全**: 插件名统一 `escapeHtml`（原本 `${plugin.icon} ${plugin.name}` 是直接拼进 `v-html` 的）；图标色只接受 `#RGB/#RRGGBB` 形式，否则回落 `currentColor`
- [x] **坑**: 两处 `v-html` 内容都在 scoped 组件内，svg 不带 `data-v-*`，尺寸/颜色必须 `:deep()`（与上一版设置页同一个坑）
- [x] **验证**: Electron 实拍 —— 切换卡带弹窗里 Music 前是 18px 蓝音符、FastCmd 正确回退 ⚡；插槽大弹窗 56×56 蓝音符，深色带辉光、浅色 `brightness(0.72)` 压深后仍清晰。`npm run build` + `check:main` 通过

### feat: 插件图标支持内联 SVG（Music 换成蓝色音符）

- [x] **动机**: 上一版把 `🎵` 换成 `🎼` 只是「能看清」，但乐谱 emoji 带白纸底、字形发灰，在卡带里显得脏；用户要一个干净的蓝色音符
- [x] **协议**: manifest 新增两个**可选**字段 —— `iconSvg`（内联 SVG 字符串，用 `currentColor` 上色）与 `iconColor`（图标单色，缺省回落 `color`）。`icon` 保留为纯文本兜底，toast / 弹窗等只能放字符串的地方继续用它
- [x] **渲染**: `panel → App.vue` 的卡带 `.cartridge-icon`、插槽 `.slot-cartridge-icon`、`Settings.vue` 的 `.plugin-icon` / `.removed-icon` 统一改为「有 `iconSvg` 就 `v-html`，否则回退文本」；图标色以 `--icon-color` 变量下发
- [x] **图形**: 连梁八分音符，`viewBox 0 0 24 24`，两个椭圆符头 + 符干 + 斜连梁，`fill: currentColor`。深色下 `#4DA3FF` + 6px 蓝色辉光；浅色下 `brightness(0.72)` 压深一档（不写死第二种蓝，换任何色相都不糊）
- [x] **坑**: `Settings.vue` 是 `<style scoped>`，而 `v-html` 插入的 svg **拿不到 `data-v-*` 作用域属性**，普通后代选择器不命中（实测 `width: 0`、颜色回落成文字色）。改用 `:deep(.icon-svg svg)` 才对
- [x] **验证**: Electron 实拍 —— 母程序深色 46×46 `rgb(77,163,255)` + 辉光、浅色压深后仍清晰；设置页插件列表 22px 与其它 emoji 图标等高对齐；插件头部 18px 蓝音符 + MUSIC 文字位置正常。`npm run build` + `check:main` 通过

### fix: 馄饨黑下 Music 卡带图标看不清（深色 emoji 落在近黑底）

- [x] **现象**: 深色模式下母程序 `#005 Music` 卡带的图标几乎不可见；切到馄饨黄就正常
- [x] **原因**: 图标是裸 emoji `🎵`（U+1F3B5）。Windows 的 Segoe UI Emoji 把它渲染成**深酒红色**，而卡带图标框在馄饨黑下是 `#0a0a0a`，两者几乎同亮；`🎶` 同样深。其它插件是 ⚡ 橙 / 📄 白 / 📋 浅棕 / 🔢 蓝白，都是亮色，所以只有 music 暴露
- [x] **修复**: 换成 `🎼`（U+1F3BC 乐谱）—— 深色底上白谱纸醒目，浅色底上靠深色谱线与灰纸边勾勒依然可辨。`plugins/music/manifest.json`（母程序卡带 / 设置页 / 弹窗）与 `plugins/music/main.html` 的 `.logo-icon`（插件自身头部）同步替换
- [x] **验证**: Electron 实拍 —— 母程序深色下 Music 图标亮度与 📄 / 📋 持平；浅色下乐谱轮廓清楚；插件头部 18px 呈浅色小方块可辨；`npm run build` + `check:main` 通过
- [x] **经验**: emoji 配色由系统字体决定（Windows Segoe UI Emoji / macOS Apple Color Emoji / Linux Noto Color Emoji），选图标要避开深色字形，否则换个主题或换个系统就会重现同类问题

### feat: 合入 Music 插件（远端 5f5ce5b）+ 与云端文档库并存


- [x] **改动来源**: 远端 `origin/master` 新增 `5f5ce5b`（音乐插件，2026-11-09 提交）。本地 决策56 的云端文档库尚未入库，先提交为 `ca760e7` 再合并，避免工作区被覆盖
- [x] **冲突**: 2 文件 4 处，全部是「两侧在同一位置各插一个 `registerXXX(pm)`」的**结构性**冲突 —— git 把共用的 `senderPluginId` 序言对齐了，直接「保留双方」会拼出语法错误的代码，因此改为「以本地完整版为底、把音乐那段按原位置补进去」
- [x] **解冲突**: `src/main/index.js` —— electron 导入补 `dialog`；注册区连续调用 `registerFastTXTCloudIPC` 与 `registerMusicIPC`；FastTXT 云端 IPC 与 Music IPC 各自独立成段。`src/main/plugin-preload.js` —— `window.hundun` 下 `cloud` / `music` 两个 API 对象并存
- [x] **验证**: 两文件 `node --check` 通过、`npm run build` 通过、`check:main` 的 11 个主进程模块相对 require 全部可解析、`test-fasttxt-cloud` **79/79 通过**
- [x] **文档**: `.gitignore` 补 `.workbuddy/`（项目数据不入库）；README 插件表、AGENTS.md 决策57 与目录树同步音乐插件

### feat: Music 子程序 (800×540, 决策57)

- [x] **库** — 磁盘 `user-data/plugins/music/file/` 是曲目事实来源（`hundun.fs`），分组存 `hundun.storage` 单键 `music-library`，**播放队列仅内存**（关窗即清空）；支持全部/分组过滤 + 字符级乱序模糊搜索（`f` / `/` 唤起）
- [x] **界面** — 音乐库 / 播放队列两个抽屉，队列支持拖拽排序；`sequence` / `shuffle` 两种播放模式
- [x] **导入 = 移动语义** — 主进程 `music:pickAudio` / `music:pickFolder` / `music:scanFolder` / `music:importFile`，复制到插件数据目录后**删除源文件**，重名自动递增 `(2)`；身份由 `event.sender` 反查，复用 `getFastTXTBasePath` 定位数据目录
- [x] **键盘** — WASD/方向键导航、Enter 播放/入队、Delete 移除、空格播放暂停、Esc 关抽屉
- [x] **主题** — 只继承官方基底 dark/light（`music-theme` 本地记忆），与决策55 一致

## 2026-10-24

### feat: FastTXT 云端文档库 (git) + 项目版本号 26.2.1024 (决策56)

- [x] **入口**: 底部按钮区刷新右侧新增 ☁ 云按钮 → 全屏 Cloud Link 页面 (`#view-cloud`)，✕ 只回文件列表；启用后按钮带绿点
- [x] **默认关闭 + 首次引导**: 首次进入只显示说明与三个选项 —— ① 我没有仓库，新建一个 ② 我已有云端仓库 ③ 暂不启用；选 ③ 直接返回主页且**不写任何状态**（下次点击仍从引导开始）
- [x] **关联表单**: 远程地址（https / ssh）、分支、用户名（可空）、访问令牌（可空，可切换明文）；提示"先在 GitHub/Gitee 建空仓库（别勾初始化 README）"
- [x] **关联语义**: 选项 ① 与 ② 同一实现 —— 新库 `git init` + 首推；云端已有内容则 `merge --allow-unrelated-histories`（两端历史无共同祖先），合并成功再 push，冲突则进冲突页
- [x] **手动同步**: 「立即同步」= `add -A` + commit → `fetch` → 需要时 `merge` → `push`；编辑与保存完全不联网（用户拍板）
- [x] **冲突四策略**（用户拍板）:
  - **2.0 自动合并** — 交给 git，保留 `<<<<<<<` 标记后提交，文件留待用户手改
  - **2.1 以云端为准** — 冲突文件 `checkout --theirs`（云端已删则跟随删除）
  - **2.2 以本地为准** — 冲突文件 `checkout --ours`，**云端其它不冲突改动照常并入**（不做 force push，避免误删队友改动）
  - **2.3 两端都保留** — 原文件留本地内容，云端版本另存 `文件 (云端).txt`（重名递增 `(云端2)`）
  - 冲突页展示每个文件的 `本地 / 云端` 预览片段与 git 状态码（UU/AA/DU）
- [x] **合并与推送分离**: 解决冲突只生成合并提交，不自动 push；仪表盘显示「待推送 N」，避免一次点击产生远程副作用
- [x] **同步范围**: 只同步 `.txt/.md` 与文件夹结构；`.trash/`、`.order.json`、`.bookmarks.json` 写入 `.gitignore`（本地视图状态）
- [x] **主进程 git 服务** `src/main/git-service.js`（零依赖，可纯 Node 测试）: `execFile` 参数数组调 git（无 shell）、固定基础配置（关 CRLF 转换/分页/凭据助手）、状态解析（dirty/ahead/behind/最近提交/合并中）、冲突读取（stage2/3 预览）、四策略解析、错误分类（AUTH / NETWORK / REJECTED / NO_REMOTE_BRANCH）
- [x] **安全**: IPC 仅在 `senderPluginId === 'fast-txt'` 受理；渲染进程只能发语义化动作，不能传 git 参数或路径；令牌只出现在单次网络命令 argv，不写 `.git/config`，回传只有 `hasToken` 布尔；stderr 全量脱敏；`GIT_TERMINAL_PROMPT=0` + `credential.helper=` 保证缺凭据立刻失败不卡死；配置存 `user-data/plugins/fast-txt/cloud.json`（0600）
- [x] **键盘**: ↑↓/WASD 选择、Enter 执行、Esc 逐层返回（表单→引导→主页面 / 冲突→状态）、表单内 Tab 切换字段、输入框内不劫持按键
- [x] **视觉**: 官方基底（馄饨黑/馄饨黄）下都可用；链路流动虚线、呼吸 LED、等宽状态值、终端式 SYNC LOG、冲突页策略行常驻（文件清单内部滚动）
- [x] **版本号**: `package.json` / `package-lock.json` / `plugins/fast-txt/manifest.json` → **26.2.1024**，插件头部徽章 `v1.0` → `v26.2`
- [x] **测试**: 新增 `scripts/test-fasttxt-cloud.js`（纯 Node，本地 bare 仓库模拟远端）—— 首次关联空库 / 忽略规则 / 反向同步 / 四种冲突策略（含"2.2 保留云端非冲突改动"、"2.3 另存内容正确"）/ 令牌注入与脱敏 / 关闭后文档与历史仍在，**68/68 通过**；`npm run build` 通过；Electron `capturePage` 实拍引导/表单/仪表盘/冲突页（深浅两套）

### fix: 构建产物漏复制 `git-service.js`，主进程启动即崩

- [x] **现象**: `npm run build` 后启动，弹窗「A JavaScript error occurred in the main process — Error: Cannot find module './git-service'」（`out/main/index.js:9`），窗口完全不出现；`npm run dev` 却正常（dev 直读 `src/`）
- [x] **原因**: 主进程除入口外由 `electron.vite.config.js` 的 `copyMainModules()` **原样复制**到 `out/main/`，而它是**硬编码清单**，新增 `git-service.js` 时没登记
- [x] **修复**: 改为**目录扫描** —— `src/main/*.js`（排除入口 `index.js` / `preload.js`）+ `src/shared/plugin-loader.js` 全部复制；以后新增主进程模块无需动配置（AGENTS 构建管线一节同步补充此坑）
- [x] **兜底**: 新增 `scripts/check-main-build.js` 与 `npm run check:main`，构建后校验 `out/main/*.js` 里每个相对 `require` 是否可解析（已实测：删掉 `git-service.js` 能准确报出 `index.js → ./git-service`，退出码 1）
- [x] **验证**: `rm -rf out && npm run build` 后 `out/main` 11 个模块、相对依赖全部可解析；启动日志到 `[Main] Plugin manager initialized` 不再有模块错误；`test-fasttxt-cloud` 68/68、`test-platform-support` 21/21 复跑通过

### fix: 云端页用方向键选择时"一闪一闪"

- [x] **现象**: 首次进入 Cloud Link（引导页），按 ↑↓/WASD 切换选项时整页闪一下，三个选项卡像重新浮出来
- [x] **原因**: 两个因素叠加 —— ① `renderCloud()` 每次都用 `innerHTML` **整块重建** DOM；② `.cloud-option` 上无条件挂着 `animation: cloudRise ... both`（入场动画）。每次按键重建 ⇒ 动画从头播 ⇒ 三个卡片从 `opacity:0` 重新浮现。同时 `body.scrollTop = 0` 和焦点也被重置；`.cloud-uplink` 流向线、仪表盘 LED 呼吸等无限动画同样被重启
- [x] **修复**: ① 新增 `cloudUpdateSelection()`，只切 `.selected` 类 + `scrollIntoView({block:'nearest'})`，**不碰 DOM 结构**；键盘 ↑↓ 与点选冲突策略都改走它 ② 入场动画收进 `.cloud-body.is-enter .cloud-option`，只在换页时由 `renderCloud()` 加类、460ms 后移除（同一页面内的重渲染也不再重播）
- [x] **验证**: Electron 实跑（桩宿主 API）9/9 —— ↓ 后节点标记仍在（未重建）、选中项正确、`getAnimations()` 里 CSSAnimation 为 0、连按 6 次不重建、换页时 `is-enter` 正常挂上、冲突页 ↓ 只切选中；`npm run build` + `check:main` 通过

### fix: 底部按钮改为「先选中、再确认」；修好 Enter/空格打开云端页无响应；云端页打开变快

- [x] **按 Enter 没反应**: 键盘 `case 'Enter'` 只调了 `btn.action()`，漏了 `updateUI()`。云按钮的 action 只是把 `currentView` 切成 `'cloud'` 并把 loading 渲染进隐藏容器 → 视图永远不切，看起来像「按了没反应」。鼠标点击路径本来就有 `updateUI()`，所以只有键盘坏
- [x] **空格无效**: 主视图的键位归一化只做了 WASD → 方向键，没做空格 → Enter（弹窗/新建菜单里是有的）。已补 `' ' / 'Spacebar' → 'Enter'`，与母程序「空格 = 执行」一致
- [x] **两步交互**: 底部按钮改回手柄语义 —— 首次点击只选中（信息栏显示按钮名 + `btn-focused` 高亮），再点一次才执行；已是选中态时单击直接执行。避免误触设置/粉碎，也和母程序「选中 → Enter 插入」一致
- [x] **打开变快**: `repoState()` 原来串行 spawn 6~~8 次 git（Windows 每次 100~~300ms）。`currentBranch / mergeInProgress / changedFiles / aheadBehind / lastCommit` 互不依赖，改 `Promise.all` 并行；`cloudRefresh` 里 `detect` 与 `state` 也并行发出。实测 804ms / 841ms → **257ms / 264ms**（约 3 倍）
- [x] **验证**: Electron 实跑 8/8 —— ↓→→→→ 选中云按钮、Enter 打开、Esc 返回、空格打开、首点只选中、二点才进入、其他按钮同样两步；`npm run build` + `check:main` 通过；`test-fasttxt-cloud` 68/68 复跑通过

### fix: 装了 git 却提示"未检测到 git"（并发探测竞态）

- [x] **现象**: 本地 git 正常（`git --version` 可用、在系统 PATH 里），但云端页一直显示"未检测到 git"
- [x] **原因**: 上一条把 `cloudRefresh` 的 `detect()` 与 `state()` 改成并行，而 `state → repoState → detectGit()` 与之并发。`detectGit()` 的结构是「已检查就早退」在前、探测在后：A 调用把 `_gitChecked` 置 true 并清空 `_gitPath` 后 await 探测，B 调用立刻走早退分支读到 `_gitPath === null`，返回 `available: false` → `state.gitAvailable = false` → 横幅报未检测到。实测 `Promise.all([detectGit(), detectGit()])` 必现 `[true, false]`
- [x] **修复**: 引入进行中的探测 Promise `_gitProbe`，并把判断顺序改为「先共享进行中的探测，再看已检查缓存」，`finally` 里清空。现在多路并发、强制重探与普通调用混合都返回同一结果
- [x] **回归**: `scripts/test-fasttxt-cloud.js` 新增 `[0] 并发探测` —— 三路并发 detectGit 全部可用、版本一致、`detect` 与 `repoState` 并发时 `gitAvailable` 不丢（用例总数 68 → 71）
- [x] **验证**: 单独脚本实测三路并发 `[true,true,true]`、强制重探 + 普通调用并发 `[true,true]`；`npm run build` + `check:main` 通过。**注意**: 已装的包需重新构建/重启（探测结果缓存在进程内）

### style: 云端文档库字号上调（最小 8px → 11px 可读基线）

- [x] **问题**: 页面里大量 6~10px 的文字（选项描述、状态键值、冲突预览、策略说明、页脚提示），在 800×540 下明显偏小
- [x] **字号**: ≤10px 一律 +2（6→8 / 7→9 / 8→10 / 9→11 / 10→12），11~13 +1，标题类 +2（Hero 24→22 先按视觉收敛、面板标题 9→10、序号 9→10）；正文描述统一 **12px**，键值 11→12px
- [x] **留白重排**: 字号变大后四屏都会溢出，逐屏压缩垂直空间 —— 页面内边距 14/18/18 → 10/16/12、引导页 hero 内边距与标题外边距收紧、选项内边距 12/14 → 8/11、表单字段间距 10 → 7、仪表盘 gap 10 → 6、面板内边距与标题间距收紧；并把 hero 的三个 chip 从独立一行挪到 kicker 同一行（省 28px）
- [x] **验证**: 逐屏量 `body.scrollHeight vs clientHeight` —— 引导 387/387、表单 387/387、仪表盘 387/387、冲突 387/387，四屏**均无纵向滚动**；Electron `capturePage` 实拍深浅两套共 8 张核对排版；确认选项卡入场动画结束后 opacity=1（截图前需等动画完成，否则拍到透明帧）

### fix: 认证失败文案指路 + 按平台给正确的用户名/令牌提示

- [x] **现象**: 填了 `https://github.com/<user>/<repo>.git` 直接关联，报「认证失败：请检查仓库地址、用户名与访问令牌权限」，下面是 `remote: Invalid username or token. Password authentication is not supported for Git operations.` —— 不知道到底错在哪
- [x] **真实原因**: 令牌留空。GitHub / Gitee 早已停用账号密码，匿名 push 一定 401；而旧文案把「没填令牌」「令牌无效」「仓库不存在」混为一谈
- [x] **文案分流** (`classifyNetworkError` 现在接收 cfg): ① 出现 `Password authentication is not supported` / `Invalid username or token`，且**没有令牌** → 「没有填写访问令牌，请填 PAT（GitHub 勾 repo；Gitee 用私人令牌）」；② 有令牌 → 「令牌无效或权限不足，确认未过期且勾 repo，用户名建议 x-access-token」；③ `Repository not found` → 「仓库不存在或无权访问，先去建空库」；④ 断网/拒绝/分支不存在等保持原分类
- [x] **表单提示按主机变**: GitHub → PAT + `x-access-token`；Gitee → 私人令牌 + Gitee 用户名（明确写「不要填 oauth2」）；其他（GitLab/自建）→ oauth2 + PAT。用户名占位符同步变化，输入仓库地址时**原地**更新提示（不重建表单，不会闪、不丢焦点）
- [x] **默认用户名兜底**: `buildAuthUrl` 在用户名为空时按主机选 —— github.com 用 `x-access-token`，其它用 `oauth2`（原来一律 oauth2，GitHub 上属误导）
- [x] **回归**: `scripts/test-fasttxt-cloud.js` 新增 `[7] 认证失败文案` 5 条 + 鉴权 URL 3 条（GitHub/GitLab 默认用户名、无令牌不注入凭据），旧断言「默认用户名 oauth2」同步修正为 x-access-token，**79/79 通过**；表单在 GitHub/Gitee 两种提示下均无纵向滚动（387/387）

## 2026-10-23 (二)

### feat: 官方样式体系 (馄饨黑/馄饨黄) + 非官方主题「掌机实装」(决策55, 取代决策54)

- [x] **官方样式确立**: 原深色 → **馄饨黑** / 原浅色 → **馄饨黄**, 视觉不变仅正名; 设置页官方卡带「官方」徽标
- [x] **非官方主题「掌机实装」(handheld)**: 纯 CSS 全拟物整机 —— 注塑塑料机身、呼吸电源 LED、LCD 磷光绿信息屏、3D 键帽物理按压行程、弹簧卡带 (cubic-bezier 过冲弹出)、沉头金属螺丝、扬声器格栅; **破坏排列规则**: 货架整体倾斜 1.2° + 卡带 3 周期错位, 打破网格均质感; DOM 与键盘导航完整保留
- [x] **主题注册表**: `THEME_REGISTRY` (官方/非官方/基底/文案键), 为未来用户自定义母程序主题留位
- [x] **设置页规则**: 非官方主题激活时**隐藏馄饨黑/黄**, 显示「恢复官方样式」虚线入口卡; 键盘导航随可见卡片动态伸缩
- [x] **母子主题彻底解耦**: 撤销运行中主题广播链; 子程序启动只继承官方基底 (馄饨黑→dark / 馄饨黄→light), 之后插件主题完全自管
- [x] 移除上一版 neon/gameboy 全部产出 (决策55: 不保留)

## 2026-10-23

### feat: 四主题系统 — 赛博霓虹 + GameBoy 经典绿 (决策54)

- [x] **新主题 × 2**: 设置 > 主题 从二卡扩为四卡 (2×2 grid, 键盘可达)
  - **赛博霓虹 (neon)**: 深紫夜幕机身 (三段渐变 + 紫罗兰/青双色径向光晕) + 品红 #ff2ec4 / 青 #00f0ff 霓虹描边, 卡带 hover/选中双色发光, 信息栏名称霓虹 text-shadow, 扫描线加重 (0.05); 全部效果遵守决策51 (圆角外零绘制, 只用渐变/内阴影/机身内部发光)
  - **GameBoy 经典绿 (gameboy)**: 初代 DMG 四阶绿 (#0f380f/#306230/#8bac0f/#9bbc0f) + 4px 点阵网点纹理 + 卡带硬边框像素风 (无圆角无发光, hover 位移替代), 扫描线 0.06 还原 LCD 质感
- [x] **架构**: 主题 = CSS 变量块 (契约不变, 26 变量) + body class (`light-mode`/`neon-mode`/`gameboy-mode`, dark 走 :root); theme store 二值 → 四值, `isDarkMode` 保留为基底语义 (`dark/neon`=暗), 顶部拨动开关仍只切暗/亮, 精确主题从设置页四卡选; localStorage 存原始主题名, 非法值回退 dark
- [x] **子程序全量适配**: fast-txt / fast-cmd / task / calculator 的 `applyTheme` 兼容 boolean(旧) 与主题名(新), 各自 CSS 补 neon/gameboy 变量块; 插件本地拨动开关语义不变 (本地切换过则忽略母程序广播)
- [x] **修复: 主题运行中不同步到已打开子程序** (theme-changed 事件原先无任何发送方): 现在 `setTheme` → `ipc 'theme:changed'` → 主进程校验发送方为母窗口后转发给全部运行中插件窗口; 插件不可反向驱动全局主题; `theme:get-response` 应答从二值改为真实主题名
- [x] **验证**: node --check / npm run build 全量 / 生产产物启动冒烟 (Session added + Plugin manager initialized 正常); i18n zh/en 补 `settings.neon`/`settings.gameboy`


## 2026-10-21

## 2026-10-21

### 修复: deb / AppImage 安装后应用没有图标 (决策50)

- [x] **症状**: `.deb` 安装后应用菜单显示通用图标 (无自有图标), 桌面/任务栏同样无图标
- [x] **根因**: `build.linux.icon` 指向**单个 PNG** (`src/renderer/public/icon.png`) — electron-builder 的 `FpmTarget` 用 `icon.size` 拼 hicolor 目录 (`hicolor/${size}x${size}/apps/`), 而 app-builder 的 `icon --format set` 对**单文件**输入**解析不到尺寸 → 返回 `size: 0`**, 图标最终被装到 `usr/share/icons/hicolor/0x0/apps/hundundesktop.png` — `0x0` 不是合法图标尺寸目录, 桌面环境按图标主题规范查找时必然落空
  - 实测复现: `node_modules/app-builder-bin/linux/x64/app-builder icon --format set --input <任意 PNG>` 恒返回 `{"size":0}`; 换成**目录**输入 (文件名 `<size>x<size>.png`) 才解析出 16/24/32/48/64/128/256/512
- [x] **修法**: 新增 `build/icons/` **图标集目录** (16/24/32/48/64/128/256/512 各一份 `<size>x<size>.png`), `build.linux.icon` 改指 `"build/icons"` → deb 装到 `hicolor/16x16 … hicolor/512x512/apps/hundundesktop.png`; AppImage 内嵌同名目录结构 (两者共用 `LinuxTargetHelper.icons`, 一处修两个产物)
- [x] **图标生成**: `scripts/gen-linux-icons.py` (Pillow, LANCZOS + `reducing_gap=3.0`, 源图 `src/renderer/assets/logo-512.png`) 产出图标集并同步刷新 `src/renderer/public/icon.png` (256, 窗口图标/vite publicDir); `npm run gen-icons` 触发; **产物已入库**, 构建不依赖 Pillow (仅换 logo 时需重跑)
- [x] **验证**: 重建 `dist/hundundesktop_1.0.0_amd64.deb` → `dpkg-deb -c` 见 8 个 hicolor 尺寸目录; `HundunDesktop-1.0.0.AppImage --appimage-extract` 内嵌同样 8 个目录; 桌面文件 `Icon=hundundesktop` 命中标准查找路径
- [x] **文档**: AGENTS.md 新增决策50 + 头部状态行更新; README 构建小节补图标集说明

### 修复: 母程序圆角外有一层半透明灰色 (决策51)

- [x] **症状**: 母程序窗口圆角之外 (四个窗口角的 notch 区域) 有一层半透明灰边, 期望「圆角外什么都没有」(完全透明, 直接透出桌面)
- [x] **根因**: `.console` 的 **外阴影** `box-shadow: 0 10px 40px rgba(0,0,0,0.5)` —— 外阴影按圆角矩形的 alpha 遮罩绘制, 会溢出到圆角缺口内, 于是窗口四角出现模糊黑灰 (实测缺口 alpha 9→35 渐变, 叠在浅色桌面上是可见灰晕)
- [x] **修法**: 外阴影改**内阴影** (`--console-shadow` 变量, 深/浅色各一套), 只在机身内侧起体积感, 轮廓外零绘制; `BrowserWindow` 补 `backgroundColor: '#00000000'` (显式全透明, 防 Windows 平台透明窗口残留灰底)
- [x] **验证**: 用 Electron `capturePage` 抓真实渲染层 (生产构建 + 桩 preload) 对比修复前后 —— 缺口区 alpha 由 9/13/21/30/35 全部降为 **0**, 其余像素不变
- [x] **文档**: AGENTS.md 新增决策51 + 头部状态行更新

### feat: 母程序与全部子程序新增「最小化」按钮 (决策52)

- [x] **需求**: 母程序以及所有子程序, 在 ✕ 按钮左侧增加最小化按钮
- [x] **UI**: 母程序 `.header-buttons` 顺序改为 📌 置顶 → — 最小化 → ✕ 关闭 (flex 排列, 最小化紧邻 ✕ 左侧); 四个内置子程序的头部按钮为绝对定位, 统一调整为 **✕ right:12px / — right:48px / 📌 right:84px** (fast-txt 两个头部: 主视图 + 编辑器视图各一组)
  - 图标 = **CSS 伪元素横线** (`::before`, `width:0.72em; height:2px; border-radius:1px; background:currentColor`), 按钮为空内容; 宽度约 8.6px 与 ✕ 字形相当且严格居中; 字号与 ✕ 一致 (`12px` bold) 使横线随字号缩放 — 试过 `▁`(U+2581, 墨迹偏下) 与 em dash `—`(U+2014, 12px 下偏宽) 均弃用
  - 母程序: `src/renderer/App.vue` 新增 `.header-min-btn` + `minimizeApp()` (走 `window-minimize` IPC) + `main.css` 样式 + i18n `app.minimize` (zh/en)
  - calculator (单文件): `.calc-min-btn` + `#minBtn` 监听
  - fast-cmd: `.fcmd-min-btn` + `setupMinButton()` (app-state.js) + i18n `header.minimize`
  - fast-txt: `.ftxt-min-btn` + `#minBtn` / `#editorMinBtn` 两个按钮 + i18n `header.minimize`
  - task: `.task-min-btn` + `setupMinButton()` + i18n `header.minimize`
- [x] **语义 (会话内互斥不变式, 决策38/45)**: 子程序最小化后 `isVisible()` 为 false, 该会话将没有可见窗口 → **母程序自动恢复显示**; 子程序随后从任务栏恢复时, 母程序被再次隐藏 (互斥保持)
  - `plugin-manager.js`: 新增 `pluginMinimized` 标记 (Electron 的 `isVisible()` 在 `minimize()` 之后有状态延迟, 用自有标记做判定, 避免母程序恢复被时序打断); `minimizePlugin()` 最小化 + 恢复母程序; 插件窗口 `restore`/`show` 监听 → 清标记 + 藏母程序; `startPlugin()` 已运行分支补 `restore()` (show() 不会解除最小化); `_recoverMainWindowIfIdle()` 增加 reason 参数
  - `getVisiblePluginWindows()` 排除已最小化的插件
- [x] **IPC 归位**: `plugin:close` / `plugin:minimize` / `plugin:maximize` 三个处理器从 `index.js` 移到 `PluginManager._registerIPC()` (与其它插件 IPC 同源, 单测/脚本可直接复用, 避免重复注册)
- [x] **健壮性**: fast-cmd / fast-txt 的窗口按钮绑定从 `init()` 末尾**提前到最前** —— 原先若异步 fs 初始化失败, 按钮监听器永远不会挂上 (按钮完全失效)
- [x] **测试**: `scripts/test-window-lifecycle.js` 新增 J 段 (真实点击四个子程序的 `#minBtn` → 断言窗口已最小化 / 母程序恢复可见 / 恢复子程序后母程序再隐藏 / 互斥不变式) + 母程序按钮静态断言 → **61/61 通过** (原 32/32)
- [x] **回归**: `test-mirror` 61/61、`test-plugin-uninstall` 22/22、`test-task` 64/64、`test-fastcmd-platform` 32/32、`test-sound-settings` 9/9、`test-md-preview` 48/48、`test-md-scroll` 12/12、`test-platform-support` 通过
- [x] **文档**: AGENTS.md 新增决策52; `docs/PLUGIN_DEVELOPMENT.md` 增补窗口按钮布局约定与「按钮要早绑定」提醒; `docs/PLUGIN_SPEC.md` 注明最小化语义

### feat: 设置·关于页改版 (logo + 版本号 + 检查更新 + 关于作者) (决策53)

- [x] **logo**: 原 🎮 emoji → 应用实际使用的插画 logo (`src/renderer/assets/logo-512.png`, 与窗口图标/NSIS 图标同源); 删除硬编码的 `v1.0.0-alpha` (与实际版本不符)
- [x] **logo 明暗处理 (用户拍板)**: **统一使用原图 (亮色) logo**, 不做暗色/亮色变体; 浅色模式下曾加 `filter: brightness(0.72) saturate(1.6)` 提高对比, 按用户要求已移除
- [x] **版本号上移**: 版本行置于信息行最上方 (在「技术栈」之上), 取值走主进程 `getAppVersion()` → `app.getVersion()` (显示 `v1.0.0`), 不再硬编码
- [x] **检查更新按钮**: 位于版本行最右侧, 功能暂未实现 → 点击弹「开发中」提示弹窗 (复用 Settings 的 Modal); 图标 `↻` (`🔄` 缺字形会渲染成豆腐块)
- [x] **措辞调整**: 「平台」→「系统」 (win32 映射为 Windows/macOS/Linux 等可读名), 「引擎」→「技术栈」 (显示实际主版本 `Electron 28 + Vue 3`)
- [x] **关于作者板块**: 头像 + 名字「芜柒」+ 签名「音乐区最失败的程序员」+ Gitee/GitHub/Bilibili 三链接 (点击走 `openExternal`, 主进程只允许 http/https)
  - **头像移入项目**: `~/桌面/b_d81010724cbc9da5062ab5681cc4ec4d.jpg` → `src/renderer/assets/author-avatar.jpg` (原件) + `author-avatar.png` (Pillow 居中正方形裁剪 + 椭圆 alpha 遮罩 = **圆形裁剪, 不抠背景**)
- [x] **键盘可达**: 关于页右栏可交互项由 0 → 4 (检查更新 + 3 个链接), `executeDetailAction()` 补 case 4, ↑↓/Enter 可操作
- [x] **i18n**: 删除 `settings.engine` / `settings.platform`, 新增 `stack` / `system` / `checkUpdate` / `updateTitle` / `updateMsg` / `author` (zh/en)
- [x] **验证**: 生产构建通过; Electron `capturePage` 实拍深色/浅色/英文三种渲染; 回归 window-lifecycle 61/61、mirror 61/61、task 64/64、sound-settings 9/9、plugin-uninstall 22/22

### 修复: test-fastcmd-platform 末项因语言环境误判为失败

- [x] **现象**: `显示"当前系统不受支持"` 在英文系统恒失败 (31/32), 与本次改动无关 (已用 `git stash` 在干净 HEAD 复现)
- [x] **根因**: ①子程序 UI 语言跟随系统 `navigator.language` (本机 en-US → 渲染 `Unsupported OS`), 断言却硬编码中文; ②改写断言时模板字符串里多带一个 `)`, 使表达式语法错误被 `waitFor` 吞掉 → 现改为中英文都接受, 并用字符串拼接避免嵌套模板/括号错位
- [x] **结果**: test-fastcmd-platform **32/32 通过**

### 新增 opencode skill: 子程序开发 (hundundesktop-plugin-dev)

- [x] **新增** `.opencode/skill/hundundesktop-plugin-dev/SKILL.md`: 子程序 (插件) 开发实操手册 —— 插件目录结构与 manifest 字段、**窗口按钮组规范** (📌 ▬ ✕ 位置/样式/伪元素横线/早绑定/no-drag)、母/子窗口互斥语义 (最小化→母程序恢复、恢复→母程序再隐藏、`pluginMinimized` 标记)、数据目录规则 (storage → `hundundesktop-data/<id>.json`, fs → `user-data/plugins/<id>/file/`)、i18n/主题/音效、平台差异、插件级回归测试写法、常见坑速查表
- [x] **交叉引用**: packaging skill 增加「子程序开发请用 hundundesktop-plugin-dev」指引; AGENTS.md 文档结构表 + README 文档章节列出两个 skill
- [x] 全局指针 skill (`~/.config/opencode/skills/hundun-lite-packaging/`) 同步修正陈旧路径 (决策49 改名后应为 `hundundesktop-packaging`) 与图标路径说明 (Linux 图标 = `build/icons` 目录), 并指向新的插件开发 skill (本地文件, 不入库)

---

## 2026-10-20

### 文档整理与 README 重写

- [x] **目录整理**: `QUICKSTART.md` / `PLUGIN_DEVELOPMENT.md` / `PLUGIN_SPEC.md` 移入 `docs/`；`DEVELOPMENT_REPORT.md` 归入 `docs/archive/` 并标注历史存档
- [x] **README 重写**: 更新窗口尺寸（800×540）、内置四张卡带、镜像模式、插件安装与管理、数据目录、跨平台打包与测试命令；加入 Logo、技术栈徽章、GitHub 告警块与文档导航
- [x] **文档同步**: 快速开始 / 插件开发指南按当前 `window.hundun` API 重写；插件规范补充 `fs` / `sound` / `info` API、平台校验、zip 安装与解压限制；修正 STORAGE.md、plugin-installer.js、AGENTS.md 中的文档路径引用

---

## 2026-10-16

### 全面改名: Hundun Lite → HundunDesktop (决策49)

- [x] **UI 显示名**: 页脚 / 设置·关于页 / i18n `app.title` 大写标题 `HUNDUN LITE` → `HUNDUN DESKTOP`；`index.html` `<title>`、start.sh 注释、各文件头注释 `Hundun Lite` → `HundunDesktop`；4 个插件 manifest 与 4 个默认插件 author 同步
- [x] **打包标识 (package.json + package-lock)**: `name: hundundesktop`、`appId: com.hundun.desktop`、`productName`/`nsis.shortcutName: HundunDesktop`、`linux.executableName` 与 `deb.packageName: hundundesktop`、maintainer/author/description 同步 → 产物变为 `HundunDesktop Setup 1.0.0.exe` / `HundunDesktop-1.0.0.AppImage` / `hundundesktop_1.0.0_amd64.deb`（**deb 包名变化，旧 hundun-lite 包不会被自动升级覆盖，需手动卸载**）
- [x] **数据键 (改名不迁移)**: localStorage `hundundesktop-settings` / `hundundesktop-theme` / `hundundesktop-locale` / `hundundesktop-plugins` / `hundundesktop-plugins-removed`；数据目录 `hundundesktop-data/`（database.js + 测试同步）；插件 fast-txt/fast-cmd/task 的 i18n 读 `hundundesktop-locale` 同步 — **旧键/旧目录直接丢弃，无迁移代码**
- [x] **连带改名**: `huntun-lite-prototype.html` → `hundundesktop-prototype.html`（内部标题/页脚文字同步）；`.opencode/skill/hundun-lite-packaging/` → `hundundesktop-packaging/`（SKILL name/description 同步）；临时目录前缀 `hundundesktop-install-` / `hundundesktop-appimage-`；调试句柄 `__huntunAudio` → `__hundunAudio`；删除误操作残留文件 `et --hard HEAD~1`
- [x] **文档**: AGENTS.md（新增决策49 + 全量替换）、README / QUICKSTART / DEVELOPMENT_REPORT / PLUGIN_SPEC / PLUGIN_DEVELOPMENT / fast-txt STORAGE.md、本 CHANGELOG 历史条目旧名回溯改写
- [x] **刻意保留**: `window.hundun.*` 插件 API 命名空间 / `--hundun-window` 参数 / `hundun-notification` CSS 类（插件兼容面，本就不含 lite）、git remote `chaos-lite.git`、`user-data/` 用户数据
- [x] **回归**: `npm run build` 通过；`test-mirror` 61/61、`test-window-lifecycle` 32/32、`test-plugin-uninstall` 22/22、`test-sound-settings` 9/9、`test-task` 64/64、`test-platform-support` 21/21、`test-fastcmd-platform` 32/32、`test-md-scroll` 12/12、`test-md-preview` 48/48（`test-safe-resolve` 为改名前既有的失效测试 — `safeResolve` 早在 20aba2e 已从 index.js 移除，与本次无关）

---

## 2026-10-15

### 跨平台打包三件套: Windows NSIS + Linux AppImage/deb (决策47)

- [x] **架构修复 (阻断点)**: 打包态原一律 `exe目录/user-data`，装进 Program Files / /opt / AppImage 只读位置会启动即写失败 — `src/main/paths.js` 新增 `isPackagedPortableMode()` (APPIMAGE 环境或 exe 目录 mkdir+探针文件试写失败 → 回退) + `resolveUserDataDir()` (便携 = `<可写根>/user-data` 原行为; 回退 = `app.getPath('userData')` 默认值, 取值在 `setPath` 之前) + `resolveInstallPluginsDir()` 回退 `<userData>/installed-plugins` (**不能用 `<userData>/plugins`** — 与插件数据目录 `<userData>/plugins/<id>/file` 同名, 卸载删数据会误删代码); `index.js` 顶部改 `resolveUserDataDir()` 单点决策 + 回退模式启动日志 + gpu-cache 建目录 try/catch; **开发态恒便携, `npm run dev` 零影响**
- [x] **图标**: 零依赖 `scripts/gen-icon.js` (手写 PNG/ICO 编码 + 像素掌机图案) → `src/renderer/public/icon.png` (vite publicDir 拷入 `out/renderer/`, 修 `createWindow` icon 指向 — 原 `../renderer/assets/icon.png` 路径根本不存在) + `src/renderer/assets/icon.ico` (win.icon); 附 `npm run gen-icon` — ⚠️ 该像素图标已被**决策48 插画 logo** 取代 (见下方「应用 Logo 更换」, 勿再跑)
- [x] **package.json build 配置**: 补 `homepage` (fpm/deb 必填, 缺失直接 `Please specify project homepage` 报错)、`linux` target `["AppImage","deb"]` + icon/category/description/maintainer/executableName `hundundesktop`、`deb.packageName`、`nsis.artifactName` `${productName} Setup ${version}.${ext}`; `build:win` 改 `--win nsis --x64` (原 `--universal` 无意义), 新增 `build:setup` 一次出三件套; `build.files` 白名单 `out/plugins/sounds` + `!node_modules` 不变 (零原生模块)
- [x] **构建环境 (Linux 出 win 包)**: NSIS 的 rcedit 改 exe 图标/版本在 Linux 必须 wine → 装 `wine64` 10.0 + `wineboot --init`; apt 官方/TUNA 源被网关 403 → `/etc/apt/sources.list.d/ubuntu.sources` 切 `https://mirrors.aliyun.com/ubuntu/` (原文件备份 `.bak-MMDD`); GitHub 直连下载超时 (昨日断点) → `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/` + `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`
- [x] **产物 (`dist/`, 均已验证)**: `HundunDesktop Setup 1.0.0.exe` 76.7MB (Nullsoft 签名 + 内嵌 productName + exe 版本资源/图标 6 处 PNG) / `HundunDesktop-1.0.0.AppImage` 104.5MB (`--appimage-help` 正常) / `hundundesktop_1.0.0_amd64.deb` 72.7MB (control Depends/Homepage 正确); 打包版冒烟: 便携模式 user-data 正确落 exe 旁, 主进程日志正常
- [x] 回归: `test-window-lifecycle` 32/32, `test-mirror` 61/61, `test-plugin-uninstall` 22/22, `npm run build` 通过
- [x] **文档**: AGENTS.md 新增决策47 + 开发/打包路径表更新 (便携/回退) + 新增「打包构建」小节


### AppImage 双击无法启动修复 (决策47⑥)
- [x] **现象**: 双击 `HundunDesktop-1.0.0.AppImage` 无反应 (终端跑报 `dlopen(): error loading libfuse.so.2`)
- [x] **原因1 (FUSE)**: 系统只有 fuse3，AppImage type2 runtime 需要 libfuse2 → 装 `libfuse2t64`
- [x] **原因2 (沙箱)**: 装 fuse 后报 `FATAL:setuid_sandbox_host ... chrome-sandbox ... owned by root and has mode 4755` → `No usable sandbox!`。Ubuntu 24.04+ `kernel.apparmor_restrict_unprivileged_userns=1` 禁 user namespace，AppImage 只读挂载内 chrome-sandbox 无法 SUID；`app.commandLine.appendSwitch('no-sandbox')` 无效（JS 在沙箱初始化后才跑，实测主进程代码未执行，FATAL 先出）
- [x] **修复**: 新增 `scripts/patch-appimage.js` 并挂 `build.afterAllArtifactBuild` — 解包 AppImage → AppRun 两处 `exec "$BIN"` 补 `--no-sandbox` → electron-builder 缓存 mksquashfs 重打包 → `--appimage-offset` 切原 runtime 拼接写回（幂等；菜单 .desktop 本就带 `--no-sandbox`，双击直跑 AppRun 不走它）；deb 不需补丁（postinst chmod 4755 + root 属主）
- [x] **验证**: 重新构建后无参运行 AppImage → `[Main] Non-portable install detected` / `[PluginManager] Session added` 正常；解包确认 AppRun 两处 exec 与 .desktop Exec 均含 `--no-sandbox`
- [x] **运行端依赖**: AppImage 需系统 libfuse2（`sudo apt install libfuse2t64`）

### 子程序头部字体统一改用默认字体 (不再使用像素字体)
- [x] **需求**: 子程序 (plugins 二级目录) 的**头部部分**字体一律使用默认字体
- [x] `plugins/fast-txt/css/header.css` / `plugins/fast-cmd/css/header.css` / `plugins/task/css/header.css`: `.logo-text` (标题) 与 `.logo-chip` (版本徽章) 的 `font-family: 'Press Start 2P', monospace` → `'Noto Sans SC', 'Microsoft YaHei', sans-serif` (与 base.css body 默认字体一致)
- [x] `plugins/calculator/index.html`: 头部 `.calc-header` 补默认字体 (覆盖 body 的 Press Start 2P，使头部内置顶/关闭按钮也走默认)，`.calc-title` / `.calc-chip` 同改
- [x] **未改动 (非头部, 保留像素风)**: overlays 弹窗标题、drop-zones 碎纸机/垃圾桶标签、fast-cmd 扩展名徽章、TASK 表单序号/键位帽、计算器正文与按键；各插件 main.html 的 Google Fonts `Press Start 2P` 引入保留 (上述区域仍需)
- [x] **文档同步**: AGENTS.md (文件结构注释 + 决策17 追加 2026-10-15 说明)、plugins/fast-txt/STORAGE.md

### 应用 Logo 更换: 桌面插画抠图 (保留主体, 其余透明, 决策48)
- [x] **需求**: 用桌面 `一五馄饨设计与技术问答.png` (1536×1536, 烧录棋盘假透明底 + 「豆包AI生成」水印) 作为应用 logo — 只保留馄饨主体, 其余全透明
- [x] **抠图 (零依赖纯 Python + Pillow, 一次性脚本, 未入仓库)**:
  1. **背景判据 = 自图像四边 flood fill**, 「接近棋盘白 (254,254,254) / 灰 (234,235,237) 参考色, 容差40」才剔除 — 关键在**连通性**: 奶白内芯与背景之间隔着实心朱红描边, 永远连不到四边, 因此内芯/描边抗锯齿不会被误抠 (纯色键控会把奶白当白底吃掉, 已验证否决)
  2. **保留最大连通域** → 剔除「豆包AI生成」水印 (中灰 171,172,175 与棋盘灰不同色, 留成孤岛) 与四边杂点
  3. **去灰边**: 迭代剔除「紧邻背景且亮 (lum>180) 且低饱和 (sat<45)」的过渡像素, 实心描边即止 (实测仅 16px, 容差40 已基本吃干净); **体内孔洞质检 = 0**
  4. **缩放**: 主体 bbox + 48px 留白取正方形画布 → LANCZOS (`reducing_gap=3.0` 抑制振铃); 透明区 RGB 预填**朱红描边色 (211,33,47)**, 避免缩放时透明区白底泛入边缘
- [x] **产出 (三件套)**:
  - `src/renderer/assets/logo-512.png` — 512×512 透明主体源图 (留档, 后续改图标以此为源)
  - `src/renderer/public/icon.png` — 256×256 (窗口图标 `index.js` `out/renderer/icon.png`、vite publicDir、**Linux 构建图标** `build.linux.icon`)
  - `src/renderer/assets/icon.ico` — 256 PNG-in-ICO (Windows NSIS `build.win.icon`)
  - 质检: @256 不透明 38.1%, **紧邻透明的灰边像素 = 0**, 体内孔洞 = 0; 深/浅底预览无白边、无水印、无棋盘残留
- [x] `npm run build` 通过, `out/renderer/icon.png` 已刷新 (开发态窗口/任务栏图标即生效)
- [x] **⚠️ `npm run gen-icon` 不要再跑**: `scripts/gen-icon.js` 仍是旧「像素掌机」图标生成器, 运行会覆盖新 logo 三件套 (已在脚本头部加警告注释)

## 2026-10-14

### 设置·插件页管理: 实时状态 / 拖拽排序持久化 / 移除+userdata 询问+可恢复 (决策46)
- [x] **修复"永远空闲"**: 原状态读 `plugin.store.state` — App.vue 直接走 IPC 启动插件、store.state 从未更新 → 恒显示空闲。改为**全局 occupied 语义** (存在插件窗口 = 运行中, 含镜像另一窗口与 returnToParent 后的隐藏窗口): 新 IPC `plugin-manager:getOccupied` 初始拉取 + **index.js 订阅 PluginManager `plugin-started`/`plugin-closed` 转发所有母窗口** (复活 preload 从未被触发的 onPluginStarted/onPluginClosed 死监听); Settings 订阅事件实时增删 `occupiedIds` → `使用中` / `○ 空闲`
- [x] **排序 (拖拽 + 键盘 + 持久化 + 货架体现)**:
  - 卡片**左侧拖拽柄 ⣿** (整卡 HTML5 拖拽): dragover 按指针上/下半区显示插入指示线 (drop-before/drop-after), drop 计算最终下标 (源在前左移补偿), 选中跟随被移动项; 卡片本身可点击选中 (原 div 点不中, 顺带修)
  - **键盘 `Ctrl+↑/↓`** (仅插件页右侧栏): 上下移动并持久化, detailIndex 同步; 普通 ↑/↓ 导航不变
  - **持久化**: `hundundesktop-plugins` **数组顺序即显示顺序** — `saveToStorage` 本就全量按序写, `loadFromStorage` 新增按保存顺序重排 (保存后新装的插件自动追加尾部)
  - **货架体现**: App.vue 新增 `watch(插件 id 序列)` → `syncShelfWithStore()` (同时兜住移除/恢复/安装的货架同步; 插槽中卡带已从 store 消失 → 清幽灵插槽)
- [x] **移除 (全可移除 + 数据保留询问 + 已移除/恢复)**:
  - 入口: 卡片**右侧 ✕ 按钮** + 键盘 `Delete/Backspace` (原全仓空闲键位); **运行中拦截** (occupied 命中 → 弹「正在运行 (含其他镜像窗口), 无法移除」)
  - 确认弹窗 (Settings 内嵌 Modal, 三按钮): 「是否保留 \<name\> 在 user-data 中的数据?」→ `[保留数据]` `[删除数据]` `[取消]`; 弹窗打开时设置页键盘让路 (Modal 自带 document 监听)
  - 主进程 `plugin-installer.js uninstallPlugin(id, {removeData})`: **ID_RE 校验 (拒绝路径穿越) + 安装目录越界防护**; registry (`installed-plugins.json`) 有记录 → **删安装目录 + 删记录** (真卸载); **内置/手动放置 → 不删目录** 返回 `builtin:true` (app 文件/源码安全); `removeData` → 删 `user-data/plugins/<id>/` + `Database.deleteAll(id)` (清缓存删 hundundesktop-data/<id>.json)
  - **配置汇总核心 — 已移除名单** `hundundesktop-plugins-removed` (`{id,name,icon,version,removedAt}`): `init` 默认插件与 `scanDiskPlugins` 合并后过滤 → **挡 DEFAULT_PLUGINS/磁盘扫描回灌** (原 removePlugin 只改内存, 重启即复活); 目录已删的安装插件 `trackRemoved:false` 不进名单 (重装 zip 即回), 重装成功自动 `clearRemovedId`
  - **已移除+恢复区**: 插件页底部折叠「已移除 (N)」逐条 + `恢复` 按钮 (清名单 + refreshFromDisk; 文件已删弹「请重新安装 (.zip)」)
- [x] **跨窗口同步 (镜像模式联动)**: 排序/移除/恢复/安装 → `plugins:notify-changed` → 主进程向**其他**母窗口广播 `plugins:config-changed` → 各窗 `refreshFromDisk()` + `syncShelfWithStore()` (localStorage 同源共享, 内存 store 需 reload; 顺带修掉镜像下 A 装插件 B 不更新的既有缺口)
- [x] **i18n**: `settings.remove*/keepData/dataKept/dataDeleted/removedSection/restore*` 中英文 16 键
- [x] **测试**: 新增 `scripts/test-plugin-uninstall.js` (隔离 userData + 伪安装目录 finally/exit 兜底清理) — 真卸载删目录删记录删数据 / keepData 保留数据 / 内置不删目录 / 内置删数据 / 非法 id 三项拒绝 → **22/22 通过**
- [x] 回归: `test-mirror` **61/61**, `test-window-lifecycle` **32/32**, `npm run build` 通过
- [x] **已知取舍**: 插件自身 localStorage 键 (`*-theme`/`*-locale`/`task-data`) 无法按插件定位, 删除数据时不清理 (Chromium 分区不可寻址); `enabled:false` 插件仍显示货架 (历史行为, 未动)

### 镜像模式: 底部新增「镜像模式」按钮, 开启与原进程并行的镜像窗口 (决策45)
- [x] **需求**: 母程序底部新增「镜像模式」按钮 — 点击开启与原进程(A)并行的新窗口(B), 用户对 B 与 A 的体验完全一致; 约束: A 正在运行的子程序 a, B 不允许运行 (对称: 同一子程序同时只归属一个会话); 全局只允许一个镜像窗口
- [x] **可见性模型 (拍板)**: **会话内互斥, A/B 可同屏** — A组(A母 XOR A子)与 B组(B母 XOR B子)各自维持决策38 的母子互斥不变式, 跨组不受限 (真·并行分屏); 决策38 由"全局单窗口可见"降维为"每会话单窗口可见"
- [x] **PluginManager 会话化重构** (`src/main/plugin-manager.js`):
  - `this.mainWindow` 单引用 → **会话注册表** `sessions = Map<母窗口, {label, main, activePluginId, pinnedMain}>` + `pluginOwner = Map<pluginId, 归属会话>`; `addSession / removeSession / setPrimarySession / sessionForSender / getPluginOwner`
  - 中央 show 拦截 (原构造函数内) 移入 `addSession`, 按会话判定 `hasVisiblePluginWindow(session)`; `_hideMainForPlugin / _hideAllPluginWindows(session, except) / _recoverMainWindowIfIdle(session)` 全部会话化; `returnToParent` 只藏**本会话**插件 (原: 全部); 插件窗口居中用**归属会话**母窗口坐标
  - **归属校验**: `startPlugin()` 开头发现 `pluginOwner` 已被其他会话持有 → 抛 `插件 "x" 正在另一个窗口中运行` → `launchPluginWithTransition` 返回 `{success:false}` → 母程序弹错误弹窗 (拦截发生在藏母之前, 两窗口状态均不被污染)
  - `plugin:playSound` / `plugin:getTheme` 转发到**归属会话**的母窗口 (原: 固定 this.mainWindow)
  - 新增 `getOccupiedPlugins()` (存在未销毁插件窗口=被占用) / `getForeignPlugins(session)` (相对某会话"在别处运行"的插件) / `_broadcastPluginState()` — 按会话视角逐窗口推送 `plugin-state-changed` (各窗口收到的列表不同)
- [x] **镜像窗口管理器** (`src/main/mirror-manager.js`, 依赖注入可单测): `open()` 已存在→聚焦所在会话窗口(可见子程序优先)返回 `exists`, 否则创建返回 `created` (级联偏移 +48,+48); `handleWindowClosed(win)` = 注销会话(其名下子程序一并关闭) + 主窗口关闭且镜像在→**镜像升格** (镜像槽释放, 可再开新镜像); `createWindow` 统一接线 closed → handleWindowClosed
- [x] **index.js 会话化**:
  - `createWindow(label)` 参数化: `additionalArguments: ['--hundun-window=main|mirror']` 注入渲染进程角色; 会话注册、closed 接线、ready-to-show/did-finish-load 按窗口显示 (`maybeShowMainWindow(reason, win)` 按该窗口会话判定互斥)
  - 窗口控制 IPC 按 `event.sender` 反查窗口 (原 `window-minimize/maximize/close/pin/start-drag/resize` 全部硬编码 mainWindow → 镜像窗口点✕会关错窗口)
  - 新 IPC: `mirror:open` / `mirror:state`; 镜像开合向两窗口广播 `mirror:state-changed`; 升格向被升格窗口发 `window-role-changed`
  - `plugin-manager:launch/start/returnToParent/getActive` 经 `sessionForSender(event.sender)` 会话化; 新增 `plugin-manager:getForeign`; `second-instance` 聚焦主会话 (主会话没了则首个会话); `theme:get-request` 转发归属会话母窗口, `theme:get-response` 任一母窗口回复均受理
- [x] **preload.js**: `window.nodeInfo.windowRole` ('main'|'mirror') + `mirrorOpen / getMirrorState / onMirrorStateChanged / onWindowRoleChanged / getForeignPlugins / onPluginStateChanged`
- [x] **母程序 UI (App.vue + main.css + i18n)**:
  - 底部按钮行扩为 4 列: `+ / ⚙ / 🪞 / 插槽` (col0-3); `bottomRowNames` 改 i18n 计算属性 `['添加应用','设置','镜像模式','卡带插槽']`; 键盘右移钳制 2→3, Enter 分发补 case2(镜像)/case3(插槽)
  - **镜像受限 (拍板: 按钮保留变灰)**: `isMirror` 时 `+ / ⚙ / 🪞 / 顶部主题开关` 加 disabled + 灰度样式 (含浅色模式覆盖), 按钮群右侧显示提示「当前程序为镜像程序 不能修改配置」(i18n `mirror.notice`); 键盘/点击被禁用项 → 弹该提示; 插槽/卡带/置顶/✕ 正常
  - **升格恢复权限 (拍板)**: 收到 `window-role-changed` → `windowRole='main'`, 按钮/提示即时恢复
  - 🪞 按钮 `mirrorActive` 高亮跟随 `mirror:state-changed`; 点击 → `mirror:open` (created 播 OK / exists 主进程已聚焦); 图标为**内联 SVG「双镜方块」** (左右两块 6×11 竖长方形镜面, 中缝留 2px 反射轴间隙, 16% currentColor 玻璃底色; 线性描边 stroke=currentColor 内联, 与 fast-cmd 刷新按钮同风格 — 默认 `--accent-primary`、激活 `--accent-secondary`、禁用灰度自动生效, 替代原 emoji 🪞)
  - **运行中徽章**: 卡带右上角显示「运行中」(仅**别处**运行的插件, `getForeignPlugins` 初始 + `plugin-state-changed` 推送); `insertSelectedToSlot` / `handleDrop` 早拦截 → 弹 `cartridge.busyOtherMsg` 冲突弹窗, 不动插槽 (主进程归属校验兜底)
  - **launch 失败回滚**: `launchApp` 失败分支 `rollbackSlot()` — 卡带放回货架、清空插槽 (修掉原失败后插槽残留假"运行中"的隐患, 镜像互斥/决策42 平台拦截路径同收益); `continueToChild` 失败改为弹错误弹窗 (原静默)
- [x] **测试** `scripts/test-mirror.js` (Electron 冒烟, `npx electron --no-sandbox scripts/test-mirror.js`): 打开镜像同屏 / 重复 open→exists 单镜像 / A 跑 fast-txt 时 B 仍可见 / B 跑 fast-txt 被拒且归属不变 / B 跑 task 成功两子程序同屏并行 / getForeign 会话视角 / 关镜像连带关 task、A 不受影响 / 再开镜像 / 关 A 镜像升格 (onPromoted/主会话指针/槽位释放) / 升格后可再开镜像; 每步断言**会话内**母子互斥不变式 → **61/61 通过**
- [x] 回归: `test-window-lifecycle` **32/32 通过** (构造签名兼容, 单会话语义与原全局一致); `npm run build` 通过, `out/main/mirror-manager.js` 经 copyMainModules 复制落盘 (index.js 对其为 external require)
- [x] **已知取舍**: A/B 同源共享 localStorage (主题/语言/插件配置天然一致, 镜像禁改配置正好规避交叉污染); `slotPlugin`/选中态为各窗口本地状态天然独立; 镜像窗口 ✕/Esc 仅关闭镜像本身 (主窗口 ✕ 由升格规则兜底)

### TASK 子程序: timer-manager 全量重构为任务清单 (旧进度不保留, 程序名更改为 TASK)
- [x] **需求**: 原 Timer 定时任务占位插件整体废弃重写 → `plugins/task/` (id `task`, 显示名 `TASK`); 帮助用户记录任务内容/完成情况并提供必要提醒
- [x] **外观 (复古掌机风格, 与 fast-cmd 同构)**:
  - 纵向矩形窗口 400×520 (`manifest.windowSize`, 启动时居中为 420×540); 共享 header: 深/浅拨动开关 + 📋 **TASK** 高亮像素标题 (Press Start 2P + 辉光, 仿 FastCmd logo) + 📌 置顶 + ✕
  - 中部任务卡片**纵向排列、一行一任务**, y 轴溢出时主体滚动 (细滚动条); 底部按钮群 `+` (新建) / `🧹` (清理已完成) + 计数 (`N 个任务 · M 已完成`)
  - 卡片: 任务名左 / **状态徽章右 (未完成·已过期·已完成)** / ✎ 编辑键; 次行 meta 显示截止时间与提醒数; 已完成名称删除线弱化, 已过期徽章脉冲动画; 名称超长省略号
- [x] **功能**:
  - 2.0 深色/浅色互换 (localStorage `task-theme` + 母程序主题跟随) + 键盘控制 (WASD/方向键导航列表与按钮行, Enter 切换完成/执行按钮, E 编辑, Delete 删除, Esc 返回; 表单内不劫持输入, Esc 取消, 输入框回车保存; 弹窗内方向键+Enter 走 fast-cmd 同款导航)
  - 2.1 底部 `+` → **创建表单视图 (与子程序等大, 同窗口切换)**: 任务名 (空 → 自动 `task+最小未占用数字`)、提醒时间 (可多个, 增删行)、提醒方式 (提醒时间非空才可填, 默认"弹窗提醒", 其他方式待补充)、截止时间 (可空, **到期自动变已过期**); 保存/取消, 改后取消有放弃确认
  - 2.2 卡片 ✎ → 同款表单预填编辑 + **删除** (确认弹窗); 状态徽章点击切换 未完成↔已完成; `🧹` 批量清理已完成 (确认弹窗)
  - 排序: **未完成且截止近的优先 > 未完成 > 已过期 > 已完成** (无截止的未完成排该组末尾; 过期按最近过期在前; 完成按最近完成在前)
  - 提醒引擎: 1s tick; 窗口可见 → 应用内弹窗 + bengbeng 音效, 隐藏 → HTML5 Notification 系统通知; `fired[]` 持久化防重启重弹, 到点 >2min 视为错过静默补记, 已完成任务的提醒抑制
- [x] **架构 — 持久化审核: SQLite 不合适, 采用 `hundun.storage` JSON (决策43)**: ①`build.files` 排除 node_modules → 原生模块无法随包分发; ②决策8 规避原生编译 (electron-rebuild/ABI); ③插件层无 DB 通道, 新增主进程依赖违背零第三方依赖原则; ④百行级单写入数据 JSON 原子写 (tmp+rename/防抖/退出 flush) 已覆盖 SQLite 收益。单键 `tasks={version,tasks:[...]}` → `userData/hundundesktop-data/task.json`, localStorage 镜像兜底; 状态/排序语义见决策44; 附带修复 `__PLUGIN_ID__` 注入竞态 (did-finish-load 晚于 DOMContentLoaded → init 从入口路径解析兜底, 避免写 null.json)
- [x] **表单排版优化 (2026-10-14 二次迭代)**: 纵向堆叠标签/输入改为**行式面板排版** — 左列「像素序号章 01/02/03 (Press Start 2P) + 标签」, 右列控件, 行间虚线分隔, 提醒方式以 `└` 子行附着于提醒时间 (无分隔线); 聚焦任一控件整行序号点亮; 添加提醒改左对齐虚线空槽按钮, 提醒方式改紧凑宽度 (非通栏); 清除/移除钮与输入等高贴合; 输入启用 tabular-nums (时间不跳字) + accent caret + accent 选区; header 标题旁新增 NEW/EDIT 像素徽章; 底部新增像素键帽提示 `Esc 取消 · Enter 保存` (i18n); 行入场 40ms 阶梯微动画; 标签列 96px 防中英文截断
- [x] **配套**: 母程序 `stores/plugin.js` DEFAULT_PLUGINS 的 timer-manager 条目替换为 task (400×520); README / QUICKSTART / PLUGIN_DEVELOPMENT 引用同步
- [x] **测试**:
  - 新增 `scripts/test-task-preload.js` (mock hundun.storage 落盘 + Notification 打桩 + document.hidden 强制隐藏) 与 `scripts/test-task.js` (Electron 冒烟): 空态/自动命名/状态计算/排序/徽章切换/编辑预填与保存/表单内删除/提醒触发与错过静默补记/提醒方式门槛/放弃确认/表单等大/持久化重载存活/全套键盘导航 → **64/64 通过** (连跑两次稳定)
  - `scripts/test-window-lifecycle.js` 新增 I 节 (真实 plugin-preload + 真实 storage IPC 启动 task, 窗口尺寸 420×540, `task.json` 落盘): **32/32 通过**; 测试 userData 改为临时目录隔离
  - 回归: `npm run build` 通过, `test-platform-support` 21/21



---

## 2026-10-13

### FastCmd 平台感知: 打开前检查系统状态 (Windows / Linux) + 不支持的脚本文件不显示
- [x] **需求**: 用户系统各异, FastCmd 被打开前要主动检查系统状态 (先支持 Windows 与 Linux); 当前系统不支持的脚本文件不显示
- [x] **主进程层 — 打开前拦截** (母程序弹提示, 窗口不创建):
  - `manifest.json` 新增可选字段 `"platforms": ["win32", "linux"]`; 新建 `src/main/platform-support.js` (零依赖): `checkPlatformSupport()` 打开前校验 + `validatePlatformsField()` 安装器校验 + `describePlatform()` 系统名映射; 字段缺失/非法 = 不限制 (兼容历史插件, 从宽)
  - `plugin-manager.js startPlugin()` 在创建 BrowserWindow **之前**抛出友好错误 → `launchPluginWithTransition` 转 `{success:false,error}` → App.vue 母程序弹「不支持当前系统」提示; 拦截发生在藏母窗口之前, 母程序保持可见
  - `plugin-installer.js validateManifest()` 校验 `platforms` 格式 (非空字符串数组, 仅允许 win32/darwin/linux); `electron.vite.config.js` copyMainModules 补复制 `platform-support.js`
- [x] **插件层 — 平台感知与过滤** (`js/platform.js` 新模块, app-state 之前加载):
  - 后缀随系统而定: **win32 = .bat .cmd .ps1 / linux = .sh / 其余系统 = 不支持**; 支持 `FASTCMD_PLATFORM` 环境变量覆盖 (测试在 Linux 上回归 Windows 链路)
  - **不支持的脚本文件不显示**: `loadFilesFromDisk` 根目录与回收站均按 `isScriptFile` 过滤; 拖拽导入同过滤; 支持后缀为空数组时列表全空
  - 默认脚本按平台生成 (Windows: hello.bat+hello.ps1 / Linux: hello.sh); CREATE NEW 菜单改为按平台**动态渲染** (Linux 只有 .sh 项, `createFile('bat')` 被平台守卫拒绝, 静态 HTML 按钮移除); 文件图标经 `iconFor()` (.sh → 🖥️); 空态提示的拖拽后缀列表 i18n 参数化
  - **插件内二次检查**: 不支持的系统 (如 macOS) 显示「当前系统不受支持」空态, 底部按钮/投放区全隐藏 (`getFooterButtons` 返回 [])
- [x] **Linux 真实执行 .sh** (`executor.js` 按平台分发 `executeScript`):
  - Windows 分支保持原链路 (cmd wrapper + `start /wait` 可见控制台 + 退出码文件 + ensurePs1Bom) 不变
  - Linux 分支: 每次运行生成独立 POSIX sh wrapper (路径内联规避终端 CLI 引号差异; cd 脚本目录; 有执行位直接执行尊重 shebang, 否则 sh 执行; 退出码写文件); **优先探测终端模拟器** (gnome-terminal --wait / konsole / xfce4-terminal / tilix / kitty / alacritty / terminator / xterm / urxvt / x-terminal-emulator) 开可见窗口跑脚本并轮询退出码文件 (300ms, 30 分钟 running 兜底); 无终端/终端启动失败/终端退出无退出码 → 回退后台直跑 wrapper 取子进程退出码 (输出不可见, 与 Windows stdio:ignore 语义对齐)
- [x] **附带修复**: `renderFileList` 空列表分支原本走 `sameSet` 快路径导致**初始空列表不渲染空态** (卡片 0 === 列表 0 视为"没变") → 空列表一律重建, 顺带修复回收站↔根目录空态文案不随模式切换更新
- [x] **测试**:
  - 新增 `scripts/test-platform-support.js` (plain node): **21/21 通过** (拦截/放行/从宽/字段校验/fast-cmd manifest 实测)
  - 新增 `scripts/test-fastcmd-platform.js` (Electron 冒烟, Linux 模式 + 切 darwin 重载): **32/32 通过** — 默认 hello.sh / .bat .txt 不显示 / 新建菜单仅 .sh / createFile 守卫 / .sh 真实执行 marker 落盘 / 退出码 7 toast / darwin 空态「当前系统不受支持」
  - `scripts/test-window-lifecycle.js` 新增 H 节 (篡改 manifest.platforms=['sunos'] → launch 拦截): **23/23 通过**
  - `scripts/test-fastcmd-exec.js` 顶部固定 `FASTCMD_PLATFORM=win32` (Windows 链路回归语义不变): Linux 冒烟 **19/28**, 与改动前基线一致 (9 个失败均为需 Windows cmd.exe 的执行类)
  - 回归: `npm run build` 通过, `out/main/platform-support.js` 复制落盘可加载

---

## 2026-10-12

### FastCmd 交互简化: 点击脚本即运行 / 移除编辑功能 / 移除文件夹 (单级目录)
- [x] **需求**: ①移除编辑功能; ②移除点击脚本后的操作弹窗, 点击脚本直接运行并以 toast 反馈成功/失败; ③移除添加文件夹功能, 脚本只存在一级目录
- [x] **点击即运行** (`file-actions.js handleFileClick`):
  - 点击脚本卡 → 选中高亮 + **立即 `runScript()`** (不再有"先选中再点击执行"两段式, 也不再弹操作弹窗)
  - 结果反馈: 启动 toast「🚀 已启动」→ 脚本结束后替换为「✅ 运行成功」/「⚠️ 退出码 N」/「❌ 启动失败」(新增 i18n `toast.scriptSuccess` 中英文)
  - 回收站条目保持两段式 (再次点击已选中项才恢复); 非脚本扩展名文件 (外部放入的杂项) 点击不执行 (`isScriptFile` 守卫)
  - 键盘 Enter 同步改为直接 `runScript()` (原 `showScriptActionModal`)
  - **移除双击重命名**: 双击会先触发两次"点击即运行" (脚本被执行两遍再进重命名), 重命名入口保留 ✎ 按钮与 M 键
- [x] **移除编辑功能**:
  - 删除 `showScriptActionModal` / `editScript` / `openInSystemEditor` / `getScriptInfo`; i18n 清理 `file.run/edit`、`modal.run/edit/runConfirm/editConfirm`、`toast.editorOpen`
- [x] **移除文件夹 (单级目录)**:
  - CREATE NEW 菜单移除「Folder」项 (只剩 .bat / .ps1), `createFolder` 删除
  - 磁盘扫描 (`loadFilesFromDisk`) 跳过目录: 根目录与回收站均只收文件, 子目录内容不进列表; 移除 `parentPath` / `isFolderMode` / `currentFolderPath` / 面包屑导航 (DOM + 样式 + i18n 全清)
  - 删除 `enterFolder` / `exitFolderMode` / `deleteFolderToTrash` / `collectFolderFiles` / `performFolderDelete`; 路径一律根目录 (`getRelPath` 删除, 直接用 `file.name`)
  - 底部 📁 按钮保留 (语义是"在文件管理器中打开", 非"新建文件夹")
  - i18n 清理 `breadcrumb.*`、`empty.folder`、`footer.inFolder`、`create.folder`、`modal.deleteFolder*` / `deleteFailed` / `deleteCannotFolder` / `deleteIncomplete*`
- [x] **测试** (`scripts/test-fastcmd-exec.js`): 用例 4 中文+空格路径改根目录 `中文 脚本.bat` (原子目录路径不再列出); 用例 8 改为"单级目录"断言 (根目录文件夹/子目录脚本均不出现在列表, `createFolder` 已移除, 面包屑 DOM 不存在); 用例 9 改为"点击即运行"断言 (`showScriptActionModal` / `openInSystemEditor` 已移除, 点击后 toast 含脚本名 + marker 重新落盘 + 不弹操作弹窗)
- [x] 回归: 本机 (Linux, 无 cmd.exe) 冒烟 **19/28 通过** — 全部非执行类断言通过; 9 个失败均为"脚本真实执行"类断言 (需 Windows `cmd.exe`, 与改动前基线一致, 基线 HEAD 为 15/23 同因失败); `npm run build` 通过; **执行类断言需在 Windows 上复跑确认**

---

## 2026-10-07

### FastCmd 执行 .ps1 报"表达式或语句中包含意外的标记" (中文脚本编码)
- [x] **用户报告 Bug**: 运行中文 .ps1 (如 `修复 - opencode - 一类 npm 包损坏.ps1`) 报一串 `表达式或语句中包含意外的标记 ")"` / `"{"` 解析错误, 脚本内容显示为乱码 (`鋍？${pkgName}：鏈◆...`)
- [x] **根因**: 脚本文件是 **UTF-8 无 BOM**, 而 Windows PowerShell 5.1 `-File` 在无 BOM 时按系统 ANSI(GBK) 解码 — UTF-8 中文字节被按 GBK 解释 → 乱码 + 引号配对被破坏 → 解析错误 (路径与启动链均正常, 纯编码问题; GBK 文件与纯 ASCII 文件不受影响)
- [x] **修复 — `executor.js` 新增 `ensurePs1Bom(absPath)`** (`executeScript` 入口调用):
  - 无 BOM + 含非 ASCII + 严格 UTF-8 校验通过 → **就地补 3 字节 UTF-8 BOM** (字符内容不变, 一次性, 编辑器后续保存带 BOM 不会重复处理)
  - 纯 ASCII (两种编码等价) / 已有 UTF-8·UTF-16 BOM / 非 UTF-8 (GBK 文件 PS 按 ANSI 读本就正确) → 不动
  - 选**就地补 BOM** 而非临时副本: 保留 `$PSScriptRoot` / `$MyInvocation` / 自引用路径语义; 写入失败 (只读/被占用) best effort, 不阻断执行
- [x] **测试**: `scripts/test-fastcmd-exec.js` 新增 5b 用例 → **23/23 通过**: 中文+emoji 无 BOM ps1 真实执行 / marker 中文未乱码 (证明 PS 按 UTF-8 读) / 执行后已补 BOM / 纯 ASCII ps1 不被补 BOM
- [x] 回归: `npm run build` 通过

---

## 2026-10-04

### FastCmd 脚本执行 Bug: 脚本从未被真实执行
- [x] **用户报告 Bug**: FastCmd 点"运行"弹「🚀 脚本已启动」但脚本实际从未执行
- [x] **根因**: `runScript()` 把**相对路径**传给 `executeScript()` —— `spawn('cmd.exe', ['/c', relPath], { cwd: dirname(relPath) })` 中 `dirname('a.bat')` = `'.'`, cwd 变成渲染进程目录 (项目根/exe 根), 脚本不在那里 → `cmd.exe` 秒退 (exit 1); 且 `spawn` 的失败是**异步 error 事件**, `try/catch` 抓不到 → 照样 `return true` → 假成功 toast
- [x] **连带同源 Bug**: `getScriptInfo()` 相对路径 `statSync` 恒 null (弹窗不显示 Size); `openInSystemEditor()` 相对路径 `shell.openPath` 失败; 且 `openPath` 对 `.bat` 是 open 动词 = **直接运行**而非编辑
- [x] **修复 — 绝对路径**: 新增 `resolveScriptAbsPath(relPath)` 经 `window.hundun.fs.getBasePath()` 拼数据目录绝对路径, `runScript` / `editScript` / `showScriptActionModal` 全部改走绝对路径, 执行前 `fs.existsSync` 预检
- [x] **修复 — 真实执行 + 可见控制台窗口** (`executor.js` 重写):
  - 启动链 `cmd /c start "" /wait cmd /c <wrapper> <script> <exitfile>` — `start /wait` 新开控制台窗口, **`pause` 可交互阻塞、输出可见** (直接 spawn + `stdio:ignore` 时 pause 不阻塞、窗口不可用, 经 7 轮 Electron 实验确认)
  - 自研 wrapper (纯 ASCII, 脚本路径走参数 → 规避中文/空格路径编码与引号问题): `.ps1` 分发 powershell / `.bat .cmd` 走 `call`, 并用**延迟展开** `!errorlevel!` 写退出码文件 (cmd 缺陷: `echo %errorlevel%>file` 展开为空)
  - `start /wait` 外层退出码恒 0 不传播 → 真实退出码从退出码文件读取, 用完即删; 外层 spawn 成功 (`spawn` 事件) 即弹「已启动」, 脚本退出后非 0 再弹「退出码 N」
- [x] **修复 — 编辑按钮**: `openInSystemEditor` 改 PowerShell `Start-Process -Verb Edit` (edit 动词, 打开编辑器不执行脚本), 经 `FASTCMD_EDIT_TARGET` 环境变量传路径避免引号问题
- [x] **测试**: 新增 `scripts/test-fastcmd-exec.js` (真实 main.html + mock fs 落临时盘) **18/18 通过**: 真实执行 marker 落盘 / exit 0 不报错 / 退出码 7 toast / 中文+空格路径 / .ps1 / 缺失文件报错 / 刷新按钮 / 外部删文件夹自动退出模式 / 弹窗 Size
- [x] 回归: `npm run build` 通过

### FastCmd 移植 FastTxt 通用功能: 底部刷新按钮
- [x] 底部栏新增 🔄 刷新按钮 (顺序: +新建 / 🗑️回收站 / 📁文件夹 / 🔄刷新), 复用 FastTxt 09-24 方案
- [x] `refreshFilesFromDisk()`: 重新读盘同步列表; 刷新后当前文件夹若已被外部删除, 自动退出文件夹模式回根目录
- [x] SVG 刷新图标 (`stroke: currentColor` 自适应主题) + 深色模式加号/刷新图标纯白、浅色保持朱红 (FastTxt 09-26 样式)
- [x] i18n: `buttons.refresh` 中英文 + `toast.scriptExitCode` 中英文

### FastCmd 旧数据目录迁移
- [x] `plugins/fast-cmd/file/` (含 start-opencode.bat, 原被 git 跟踪) 迁移合并到 `user-data/plugins/fast-cmd/file/`, 两份 `.order.json` 合并 (并修复其中的编码损坏)
- [x] 删除 `plugins/fast-cmd/file/` + `git rm --cached`; `.gitignore` 补 `plugins/fast-cmd/file/` (与 fast-txt 09-29 处理一致)

---

## 2026-10-03

### 音效 Bug: 进入子程序后声音特别大 (含主窗口 preload 长期失效的连带修复)
- [x] **用户报告 Bug**: 进入子程序 (FastTXT / FastCMD) 后音效"莫名其妙变得特别大"
- [x] **根因 1 — 插件直放无视音效设置**: `plugins/fast-txt/js/sdk.js`、`plugins/fast-cmd/js/sdk.js` 直放音效硬编码 `audio.volume = 0.5`，完全不读母程序的音量滑块与静音开关；用户调低音量 (或静音) 后母程序安静、子程序仍按 50% 播放 → 听感"突然变大"，静音被绕过 (2026-09-25 的修复只覆盖了 preload 转发路径，直放路径从未修)
- [x] **根因 2 — 主窗口 preload 整段加载失败 (排查中发现, 影响更大)**: `src/main/preload.js` 在 `contextIsolation: false` 下调用 `contextBridge.exposeInMainWorld` 直接抛错 `contextBridge API can only be used when contextIsolation is enabled` → **preload 从未成功加载**, `window.electronAPI` 一直是 undefined:
  - `play-sound` 监听从未注册 → 插件经 IPC 转发的音效 (Calculator、FastTXT 兜底) 一直**无声**
  - `stores/plugin.js` `scanDiskPlugins()` 恒返回 null → 插件磁盘扫描从未生效, "本地安装 .zip → 货架出现新卡带"的上架链路实际不通 (仅主进程冒烟测试通过)
  - dev 分支 preload 路径 `out/main/preload.js` 本就不存在 (electron-vite 输出 `out/preload/preload.js`)
- [x] **修复 — 单一音量真相 (主进程镜像)**:
  - 新增 `src/main/sound-settings.js`: 音效设置的主进程运行期镜像 — `sound:sync` (renderer 推送) / `sound:get-sync` (同步读取) / `sound:get` / `sound:settings-changed` (广播所有窗口); 持久化仍由 localStorage 负责
  - `src/renderer/utils/sound-settings.js`: 保存与启动时推送镜像; `audio.js` 模块加载即同步
  - `plugin-preload.js` 新增 `hundun.sound` API: `getSettings()` (sendSync 初值) + `onSettingsChanged(cb)` (广播订阅)
  - 插件 sdk 音量 = 设置值 (0~100 → 0~1)，静音不创建不播放; 音效文件缺失时兜底 IPC (音量同样按设置); 设置变更即时生效
- [x] **修复 — preload**:
  - `contextBridge` → 直接 `window.electronAPI = {...}` (与 plugin-preload.js 一致, 兼容 `contextIsolation: false`)
  - 删除 preload 内的第二套音效播放器 (`_audioCache` / `_soundFiles` / `_getSoundVolume`); 插件转发音效改由 `App.vue` 的 `onPlaySound` → `audio.js` 单一播放器播放 (复用其 readyState 排队 / 错误恢复逻辑), 死代码 `onPlaySound` 正式启用
  - `index.js` preload 路径改为 `resolvePreloadPath()` 候选解析 (`out/preload/preload.js` 优先, 兼容旧布局)
  - `electron.vite.config.js` copyMainModules 增补 `sound-settings.js` (rollup 未打包该文件, 不复制则生产包启动即崩)
- [x] **测试**: 新增 `scripts/test-sound-settings.js` (主窗口真 preload + 插件窗口真 plugin-preload + fast-txt 真 sdk) **9/9 通过**: 镜像同步 / 插件读取初值 / 直放音量=设置值 (不再 0.5) / 静音不创建不播 / 变更广播生效 / 播放失败 IPC 兜底 / host.playSound 转发
- [x] **回归**: `test-md-preview.js` 48/48、`test-md-scroll.js` 12/12、`npm run build` 通过; 端到端探针确认 renderer 启动即同步设置、`play-sound` → audio.js 真实发声 (paused=false)、`electronAPI` 恢复可用
- [x] 附带效果: Calculator 等 IPC 链路音效由"无声"恢复; 插件磁盘扫描 / 本地安装插件上架链路恢复

### 母程序/子程序窗口互斥 — 修复"子程序启动时母程序意外出现"
- [x] **用户报告 Bug**: 子程序启动时母程序窗口意外出现，母程序与子程序同时运行
- [x] **根因** (脚本化生命周期测试 + CDP 实机复现确认): 主窗口的显示路径**完全没有互斥保护**
  - `index.js` 的 `ready-to-show` / `did-finish-load` 无条件 `mainWindow.show()` —— **页面任何重载都会重新显示母窗口**（dev 下 Vite HMR 全量刷新即触发此路径；与"启动子程序"时机重叠时表现为母子同屏）
  - `returnToParent` 只隐藏**活动**插件窗口，其余插件窗口仍可见 → 母程序 show 后母子同屏
  - `startPlugin` existing-window / `resumePlugin` 路径先显示插件、后隐藏母程序（瞬时重叠），且 `plugin-manager:start` 直启路径完全不隐藏母程序
  - 反向漏洞: 插件窗口被 X 关闭 / `suspendPlugin` 后**没有任何窗口可见**（应用"消失"），用户重新唤起应用时更易撞见异常窗口状态
- [x] **修复 (互斥不变式: 任意时刻有且仅有一个窗口可见)**:
  - `plugin-manager.js` 新增 `getVisiblePluginWindows()` / `hasVisiblePluginWindow()` / `_hideMainForPlugin()` / `_hideAllPluginWindows()` / `_recoverMainWindowIfIdle()`
  - **中央防护**: 构造时给主窗口挂 `show` 监听 —— 有可见插件窗口时立即重新隐藏（覆盖所有 show 路径: 页面重载、second-instance、focus 等）
  - `startPlugin`(existing) / `resumePlugin`: **先藏母再显子**，消除瞬时重叠
  - `launchPluginWithTransition`: 显示新插件前先隐藏**其他**插件窗口（同一时间只允许一个子程序）
  - `returnToParent`: 隐藏**所有**插件窗口（历史只隐藏活动插件）
  - 插件窗口 `closed` / `suspendPlugin` → `_recoverMainWindowIfIdle()` 恢复母程序（置顶状态一并恢复）
  - `index.js`: `ready-to-show` / `did-finish-load` 改走 `maybeShowMainWindow()`（有可见插件则跳过）；`second-instance` 聚焦策略改为"有可见子程序聚焦子程序，否则恢复母程序"
- [x] **测试**: 新增 `scripts/test-window-lifecycle.js` **19/19 通过** (launch 直启 / 意外 show 拦截 / 插件切换 / 返回 / existing-window 直启 / X 关闭恢复 / 挂起恢复，每步断言互斥+至少一个可见)
- [x] **真实应用端到端验证** (CDP 驱动 dev 实例): 子程序运行期间 `location.reload()` 母程序页面 → **确认页面确实重载 (did-finish-load 触发) 且母窗口保持隐藏**；子程序关闭 → 母窗口恢复，**5/5 通过**
- [x] 回归: 音效测试 9/9、md 测试 48/48 + 12/12、`npm run build` 通过



---

## 2026-10-02

### FastTXT Markdown 浏览模式 — 点击/聚焦后视口跳回文档顶部
- [x] **Bug**: 浏览模式下滚动到文档中部后，鼠标点击任意块（或触发一次重渲染），视口立即弹回文档顶部
- [x] **根因** (`plugins/fast-txt/js/md-preview.js` `renderMdPreview()`): `const st = mdPreviewEl.scrollTop` 写在 fragment 构建**之后**；而构建时 `pool.pop()` / `frag.appendChild(el)` 会把旧块元素从预览容器搬进游离 fragment → 容器被搬空 → Chromium 立即把 `scrollTop` 钳为 0 → 保存到的"原位置"本身就是 0，回填后自然回到顶部
- [x] **修复**:
  - `scrollTop` 与容器位置改在**移动任何 DOM 之前**捕获
  - 新增**锚点补偿**: 以目标活动块（被点击/光标所在块）重建前的顶边位置为锚，重建后按位移差 `delta` 修正 `scrollTop`，抵消活动块"渲染态 ↔ 源码态"互换引起的上方块高度变化 → **点哪里，那一块就保持在原视觉位置（位移 0px）**
- [x] **回归测试**: 新增 `scripts/test-md-scroll.js`（12 项断言：滚动保持 / 锚点位移 0 / 多次切换 / 真实鼠标输入 / 点击活动块 / 输入重渲染 / 模式往返），`npx electron scripts/test-md-scroll.js` **12/12 通过**
- [x] 既有冒烟测试 `npx electron scripts/test-md-preview.js` **48/48 通过**；`npm run build` 构建通过

---

## 2026-10-01

### FastTXT Markdown 浏览模式 — 单个换行直接渲染为换行
- [x] **需求**: 浏览模式下段落内单个换行（单回车）直接渲染为换行，不再要求行尾两个空格（或反斜杠）才换行
- [x] **实现** (`plugins/fast-txt/js/md-preview.js`): markdown-it 实例开启官方选项 `breaks: true`（GitHub 风格软换行）
  - 仅作用于内联渲染层（softbreak token → `<br>`），**不改变块级解析** → 分块算法 / 活动块定位 / 点击映射均不受影响
  - 行尾双空格硬换行仍然有效（两者兼容）；空行分段、代码块内换行行为不变
  - 编辑模式为纯源码视图，不受影响
- [x] **验证**: `npx electron scripts/test-md-preview.js` **48/48 通过**；专项用例确认单换行→`<br>`、空行→两个 `<p>`、代码块换行保留、列表正常

---

## 2026-09-30

### FastTXT Markdown 实时渲染 — 浏览/编辑模式 (Typora 式)
- [x] **方案选型**: 调研原生 HTML/CSS/JS 渲染方案 (marked / markdown-it / showdown / remark) 后选定 **markdown-it**
  - 100% CommonMark、默认 `html:false` 原始 HTML 转义 (插件窗口 nodeIntegration: true, 必须防注入)、单文件 UMD 离线可用
  - vendor 本地化: `plugins/fast-txt/js/vendor/markdown-it.min.js` (123KB, 经 `npm pack markdown-it@14.1.0` 提取), 运行时零 CDN 依赖
- [x] **浏览模式 (默认, Typora 式实时渲染)**: `editorContent` 仍是唯一事实源
  - `md-preview.js` 用 markdown-it token 的 `map` 把文档切成连续行区间 (块), 归一化保证全行覆盖
  - 光标所在块内嵌持久 textarea 显示源码, 其余块渲染为 HTML; 输入 → 回写 `editorContent` → 80ms 防抖重解析 → 按光标行重新定位活动块
  - 输入 `# 标题` 后光标离开块 (点击别处/回车分块) 即渲染为标题; 块切分/合并时光标映射保持
  - 输入法组合期跳过重渲染 (`compositionstart/end`), 组合结束立即渲染; 重渲染保留焦点与选区
  - 块 DOM 按 source 复用 (同内容不重建, 图片不闪烁); 渲染 HTML 缓存 (上限 300)
  - 点击渲染块 → 坐标估算 (行高/等宽字符宽) 定位源码光标并激活; 点击 a 链接 → `app:openExternal` 系统浏览器打开 (仅 http/https)
  - 预览区 Ctrl+滚轮缩放源码字号 (与主编辑器 8~32px 联动)
- [x] **编辑模式 (普通文件格式)**: 原有纯源码视图 (行号/书签/查找替换/拖拽全量可用), 与之前行为完全一致
- [x] **右下角滑块**: `.md-mode-switch` 两档 (浏览/编辑), 仅 `.md` 文件显示, 点击切换, i18n 中英文 (`mdMode.*`)
  - 浏览→编辑: 活动块光标映射回主 textarea 对应行列
  - 编辑→浏览: 主 textarea 光标行映射为活动块, 编辑不中断
- [x] **快捷键协作**: 浏览模式下 Ctrl+F/H/X/D 自动先切编辑模式再执行 (光标已映射); 纯浏览 (无活动块) 时 Ctrl+X/D 只切模式不执行破坏性操作; Ctrl+S/Z/Y 两模式通用
- [x] **周边接入**: 打开 md 默认浏览 (书签跳转改为滚动到对应渲染块)、关闭编辑器完全复位、undo/redo 后立即同步渲染、5 秒自动保存/beforeunload 不变 (走 `editorContent`)
- [x] **新增文件**: `css/md-preview.css` (12 个样式) / `js/md-preview.js` (18 个脚本) / `js/vendor/markdown-it.min.js` / `scripts/test-md-preview.js` + `scripts/test-md-preload.js`
- [x] **接入点**: `main.html` (markup + 脚本序 vendor→md-preview→init)、`file-actions.js` (openFile/undo/redo/closeEditor)、`keyboard.js` (编辑模式快捷键分支)、`i18n.js` / `i18n-html.js`

### 同步修复: 撤销/重做差一 Bug (既有)
- [x] **Bug**: `undo()` 先 `pop()` 再读新栈顶 → 一次撤销跳过两个历史状态 (从 S_n 直接回 S_{n-2}); `redo()` 对称错乱
- [x] **修复** (`file-actions.js`): 改为标准语义 — undo: 当前进重做栈 → pop 历史状态直接恢复; redo: 当前压回撤销栈 → pop 重做状态; 边界条件改为 `length === 0` (首个状态也可撤销)
- [x] 影响主编辑器与浏览模式两处 (共用同一撤销栈), CHANGELOG 此前未记录该问题

### 验证
- [x] 分块算法 Node 单测: 10+ 场景 (标题/列表/引用/代码块/表格/hr/setext/深层嵌套/前导空行/空文档/HTML 注入转义/引用式链接) 全覆盖无空隙
- [x] `scripts/test-md-preview.js` Electron 冒烟测试 (preload 注入 mock `window.hundun.fs` 驱动真实 `main.html`): **48/48 通过**
  - 覆盖: 初始化默认文件 → 打开 md 默认浏览+渲染 → 点块编辑 → 实时渲染 → 模式滑块往返 (光标映射) → 编辑改内容切回渲染 → undo/redo → 关闭落盘 → txt 无滑块
  - 运行: `npx electron scripts/test-md-preview.js` (退出码 0 = 全过)
- [x] `npm run build` 构建通过

---

## 2026-09-29

### FastTXT 存储文档与实际代码对齐 `plugins/fast-txt/STORAGE.md`
- [x] **修正数据目录**：文档原写 `plugins/fast-txt/file/`（插件目录），实际为 `userData/plugins/fast-txt/file/`
  - 开发: `项目根\user-data\plugins\fast-txt\file\`；打包: `<exe目录>\user-data\plugins\fast-txt\file\`
  - 路径来自 `index.js` 的 `getFastTXTBasePath()`（配合 `app.setPath('userData', appRoot/user-data)`），2026-09-23 迁移后插件目录下的 `file/` 已不再被读取
- [x] **修正路径获取方式**：删除"通过 `pluginManager.plugins.get(pluginId).path` 动态获取"的过时描述；改为"插件端只传相对路径，主进程统一拼接"，并贴出真实代码
- [x] **修正文件清单**：`js/` 15 个 → 17 个（补全 17 个文件职责与 `main.html` 加载顺序）；补 `assets/`（2 个 SVG）、`STORAGE.md` 自身
- [x] **补隐藏文件**：新增 `.bookmarks.json` 条目（`{文件路径: [行号]}`，无路径用 `__default__`），并给出 `.order.json` 的 `{ids:[...]}` 结构
- [x] **重写过时的 Setup 章节**：改为当前打包实际情况（数据随 `user-data/` 落在 exe 同级，不受 asar 只读限制）+ 旧数据迁移方法
- [x] **补全遗漏内容**：`window.hundun.fs` 10 个方法与 `fasttxt:*` IPC 通道表（`writeFile` 原子写 / `writeFileSync` 非原子）、保存时机表（关闭 / 5 秒自动 / Ctrl+S / beforeunload 双保险）、三处删除入口、两套防重名规则（`pickFreeName` 的 `file→file1→file11` vs `getUniqueName` 的 `new_file→new_file1`）
- [x] **标注实际限制**：文件夹仅支持一层（`enterFolder` 只存文件夹名 + 读盘只递归一层）；拖拽导入同名直接覆盖（不防重名）；默认文件内容硬编码英文（`i18n.js` 的 `defaults.*` 未被调用）
- [x] 新增 localStorage 偏好表（`fasttxt-theme` / `fasttxt-locale`，回退母程序 `hundundesktop-locale`）

### 同步修复
- [x] `src/main/plugin-preload.js`：`fs.getBasePath()` 的 JSDoc 示例路径 `E:\code2\hundunDesktop\plugins\fast-txt` 已过时 → 改为 `user-data\plugins\<pluginId>\file`（开发/打包两种形态），并修正缩进
- [x] 删除迁移前旧数据目录 `plugins/fast-txt/file/`（该路径本就在 `.gitignore` 中，非用户真实数据）；真实数据 `user-data/plugins/fast-txt/file/` 已确认完好（`.order.json` / `.trash/` / 用户文件）
- [x] 删除 `plugins/fast-txt/index.html`（97KB 旧版单文件备份）：`manifest.json` entry 已是 `main.html`，全仓库无引用（仅 `plugin-manager` 在 entry 缺失时的通用兜底字符串），随包分发造成冗余
  - 恢复方式: `git checkout -- plugins/fast-txt/index.html`
- [x] `AGENTS.md`：同步 fast-txt 结构树（补 `STORAGE.md` / `assets/` / 入口与文件数 / 数据目录位置提示），更新"最后更新"与当前阶段

---

## 2026-09-28

### 母程序弹窗字体 — 英文改用普通字体
- [x] `Modal.vue` 弹窗标题 `.modal-title` 与按钮 `.modal-btn` 字体由像素字体 `Press Start 2P` 改为普通字体 `'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif` (与 `body` 一致)
- [x] 中英文均生效：英文不再是像素风，中文由像素栈的 `cursive` 回退改为与正文一致的 Noto Sans SC
- [x] `.modal-message` 原本就继承 `body` 普通字体，无需改动
- [x] 影响范围：母程序全部弹窗（确认/取消、拔出卡带、启动失败、安装成功/失败、ADD 菜单、社区提示等，均复用同一 `Modal.vue`）
- [x] `npm run build` 构建通过

### ADD 菜单弹窗精简
- [x] 移除标题下方的说明小字 (`addApp.msg`，中英文均已删除，`Modal.vue` 消息区加 `v-if` 避免空占位)
- [x] 标题「添加插件 / ADD PLUGIN」字号 20px → 30px 并加粗
- [x] `Modal.vue` 新增可选 prop `titleSize` (`normal`/`large`)，`App.vue` 的 `showModal()` 增加第 6 个参数；其他弹窗标题保持 20px 不变
- [x] `npm run build` 构建通过

---

## 2026-09-27

### 母程序 ADD 按钮 — 添加插件菜单
- [x] ADD 按钮点击后弹出菜单，样式复用"弹出并切换卡带"弹窗（左右两侧布局，`Modal.vue` large 尺寸）
- [x] 左侧为标题区，**不可被选中**，显示"添加插件 / ADD PLUGIN"
- [x] 右侧两个按钮支持上下键 / 鼠标悬停选中，Enter 或再次点击执行
- [x] 第一项 **本地安装 (.zip)**：打开系统文件资源管理器（`dialog.showOpenDialog`，过滤 `*.zip`）
- [x] 第二项 **逛逛社区**：`shell.openExternal` 打开系统默认浏览器（官网未完成，先跳转 `https://gitee.com/luofengwuqi`）

### 本地插件安装器 `src/main/plugin-installer.js`
- [x] 零第三方依赖的 ZIP 解析（Node 内置 zlib）：中央目录 + 本地文件头 + store/deflate + CRC32 校验
  - 生产包 `files` 不含 `node_modules`，运行时 require 不到第三方包，故不引入 adm-zip/yauzl
- [x] 插件架构审核（对齐 `PLUGIN_SPEC.md` 第三章）:
  - `manifest.json` 必需字段 `id` / `name` / `version`
  - `id` 规则：小写字母、数字、连字符，开头为字母或数字，最长 64 字符
  - `version` 必须为语义化版本 `x.y.z`
  - `entry` 默认 `index.html`，必须真实存在且为 `.html` / `.js`
  - 可选字段类型校验：`description`/`icon`/`author`/`color`(hex)/`permissions`(数组)/`windowSize`(200~4000)/`minAppVersion`
- [x] 兼容两种打包方式：压缩包根含 `manifest.json`，或唯一一层子目录内含 `manifest.json`
- [x] 安全防护：zip slip 路径穿越、绝对路径/盘符路径、加密包、ZIP64、解压炸弹（条目数 / 单文件 / 总体积上限）、CRC 不匹配
- [x] 编码兼容：UTF-8 BOM / UTF-16 LE·BE / GBK 的 `manifest.json` 均可解析（记事本另存为常见结果）
- [x] 落盘目录：开发态 `项目根/plugins`，打包态 `exe目录/plugins`（asar 只读，不写内置目录）
- [x] 冲突策略：内置插件 ID 不可覆盖；经本安装器装过的 ID 允许覆盖升级（记录于 `userData/installed-plugins.json`）

### 多插件目录扫描
- [x] `paths.js` 新增 `resolveAppRoot()` / `resolvePluginsDirs()` / `resolveInstallPluginsDir()`
- [x] `plugin-loader.js` 支持传入目录数组，按优先级扫描并按 `id` 去重；单个 manifest 损坏不再中断整体扫描
- [x] `plugin-manager.js` 改用 `resolvePluginsDirs()`（内置 + 用户安装目录）
- [x] `electron.vite.config.js` copyMainModules 增补 `plugin-installer.js`、`paths.js`

### 安装后同步母程序各页面
- [x] `stores/plugin.js` 抽出 `scanDiskPlugins()`，新增 `refreshFromDisk()`（保留 enabled / customSettings 本地配置）
- [x] `App.vue` 新增 `syncShelfWithStore()`：按 store 重建卡带货架（排除插槽占用项），初始化与安装后复用
- [x] 安装成功 → 刷新 store → 卡带货架出现新卡带；设置页"插件"列表同步显示；信息栏/选中导航自动夹取索引
- [x] 结果反馈弹窗：成功显示插件名 + 版本；失败显示审核错误原因（经 HTML 转义后渲染）
- [x] i18n：`addApp.*` 中英文案（标题/按钮/成功/失败/取消）

### 验证
- [x] `npm run build` 通过，out/main 复制产物与 src 时间戳一致
- [x] 安装器冒烟测试 15/15 通过：合法包、覆盖升级、内置 ID 冲突、缺 manifest、非法 id/版本、缺入口、zip slip、非 zip、扫描发现
- [x] 真实 `Compress-Archive` deflate 包 + BOM manifest 安装成功并可被扫描器发现

---

## 2026-09-26

### FastTXT 底部栏图标配色优化
- [x] 底部 **➕新建** 与 **🔄刷新** 按钮图标改为纯白 `#fff` (深色模式)
- [x] **浅色模式保持朱红** `--text-primary` (#C3272B): 按钮背景为近白 (#FFFEFB)，强制白色会看不见
- [x] 刷新为 SVG `stroke="currentColor"`，只需改 `color` 即自动变色，无需改 SVG 本体
- [x] 仅命中 `.footer-btn.add-btn` / `.footer-btn.refresh-btn`，🗑️回收站、📁文件夹按钮不受影响
- [x] 改动文件: `plugins/fast-txt/css/footer.css`

---

## 2026-09-25

### 母程序音效音量启动 Bug 修复
- [x] **Bug**: 刚进入程序时音效为满格音量 (100%)，只有打开设置页面后才读取已保存的音量
- [x] **根因**: `utils/audio.js` 初始化 `masterVolume = 1`，且从不读取 localStorage；`Settings.vue` 的 `loadSettings()` 仅在设置页挂载时才调用 `setGlobalVolume()`
- [x] 新增 `utils/sound-settings.js`: 音效设置的统一读写模块 (key `hundundesktop-settings`、默认值 `{soundEnabled:true, volume:50}`、数值校验/越界 clamp)
- [x] `audio.js` 模块加载时执行 `applySavedVolume()`: 启动即读取一次保存的音效开关+音量并应用到所有预加载音效 (顺序: `initSounds()` → `applySavedVolume()`)
- [x] 无历史设置时默认 50% (与设置页滑块默认值一致，不再满格)
- [x] `Settings.vue` 改用 `sound-settings.js` 读写 (单一数据源，移除重复的 key/默认值逻辑)
- [x] `preload.js` 插件音效转发路径修复: 原固定 `volume = 0.5` 忽略用户设置 → 改为读取同一份设置 (支持静音开关与自定义音量)

### 弃用文件清理
- [x] 删除 `src/renderer/components/CalculatorApp.vue` (已迁移至 `plugins/calculator/`)
- [x] 删除 `src/renderer/components/FastTXTApp.vue` (已迁移至 `plugins/fast-txt/`)
- [x] 删除 `src/renderer/components/TestApp.vue`
- [x] 确认全仓库无引用后删除，`npm run build` 构建通过

### 音效"时有时无 / 刚启动无声"修复
- [x] **Bug**: 部分音效时有时无，刚启动时前几下点击无声，且中招的音效重启前永久无声
- [x] **根因**: `playSound()` 只依赖 `soundLoaded[name]` 标记决定是否直接播放；该标记被 `error` 事件置为 `false` 后 (加载中断/HMR 重载)，若文件实际已加载完 (readyState≥2)，`canplaythrough` 事件不会再触发 → 旧逻辑死等一个永远不会来的事件 → 该音效永久无声
- [x] **修复** (`utils/audio.js`):
  - 改以 `audio.readyState >= 2` (有可播数据) 为直接播放依据，不再单凭标记
  - 未就绪时排队等待，同时监听 `canplay` / `canplaythrough` / `loadeddata` 三种就绪事件，任一触发即播放
  - 排队增加 `error` 兜底监听，加载失败自动清理监听器 (不再泄漏)
  - `audio.error` 存在时自动 `load()` 重载恢复
  - 同一音效排队去重，快速连点不再叠加监听器
- [x] 验证 (独立 Electron 实例)：9 个音效强制标记为"未加载"后逐个播放 → 9/9 立即出声；正常/排队/连点场景全部通过
- [x] 新增调试句柄 `window.__hundunAudio` (sounds / soundLoaded / getMasterVolume / playSound / setGlobalVolume)

---

## 2026-09-24

### FastTXT 底部栏"刷新"按钮
- [x] 底部按钮栏新增 🔄 刷新按钮 (顺序: +新建 / 🗑️回收站 / 📁文件夹 / 🔄刷新)
- [x] 点击后调用 `loadFilesFromDisk()` 重新读取磁盘真实文件 (根目录、文件夹、回收站、排序) 并同步到程序
- [x] 边界处理: 刷新后当前文件夹若已被外部删除，自动退出文件夹模式回到根目录
- [x] 刷新动作函数 `refreshFilesFromDisk()` 实现于 `js/filesystem.js`
- [x] i18n: `buttons.refresh` 中文"刷新" / 英文"Refresh"
- [x] 图标从 emoji 🔄 替换为内嵌 SVG (背景透明, `stroke: currentColor` 自适应深浅主题)
- [x] 新增 `assets/refresh.svg` (现代风) 与 `assets/refresh-pixel.svg` (像素风) 备用图标源文件
- [x] `css/footer.css` 新增 `.btn-icon .btn-svg` 样式 (18×18, pointer-events: none)

---

## 2026-09-23

### 构建架构修复 — 生产构建可用
- [x] 修复 `externalizeDepsPlugin` 不打包本地模块导致 `Cannot find module './plugin-manager'` 的问题
- [x] 新增 `copyMainModules()` Vite 插件: 构建后自动复制未被 rollup 打包的主进程文件到 `out/main/`
- [x] 简化 `package.json` build 脚本: 移除手动 copy 步骤, 由 Vite 插件自动完成
- [x] 修复 `src/main/index.js` 路径逻辑: 使用 `app.isPackaged` 区分开发/打包模式
  - GPU 缓存路径: 开发时 `项目根目录/user-data`, 打包后 `exe所在目录/user-data`
  - Preload 路径: 开发时 `out/main/preload.js`, 打包后 `out/preload/preload.js`
- [x] 修复 FastTXT 数据目录: 从插件目录(打包后只读)迁移到 `userData/plugins/` (可写)
- [x] `src/main/plugin-loader.js` 动态 require 兼容: 自动检测 `plugin-loader.js` 所在位置
- [x] `package.json` main 字段修正: `src/main/index.js` → `out/main/index.js`
- [x] `package.json` electron-builder 配置优化: asar 启用、NSIS 快捷方式、正确的 files 列表

---

## 2026-09-22

### FastTXT 自动保存功能
- [x] 添加每5秒自动保存定时器 (编辑文档时自动保存)
- [x] 添加 beforeunload 事件处理 (窗口关闭前保存文档)
- [x] 防止程序意外关闭导致文档丢失

---

## 2026-09-20

### 母程序首页插件同步
- [x] 更新 plugin.js DEFAULT_PLUGINS 数组，添加所有已有子程序
- [x] 新增 timer-manager (Timer) 定时任务管理器
- [x] 新增 fast-cmd (FastCmd) 脚本管理器
- [x] 母程序首页现在显示全部4个子程序卡带

---

## 2026-09-12

### 窗口置顶功能
- [x] 母程序添加图钉按钮 (关闭按钮左侧)
- [x] Calculator 插件添加图钉按钮
- [x] FastTXT 插件添加图钉按钮 (主视图 + 编辑器视图)
- [x] Timer Manager 插件添加完整标题栏 + 图钉按钮
- [x] IPC 通信层: 新增 `window-pin` 和 `plugin:setAlwaysOnTop` 通道
- [x] Preload API: 主窗口和插件窗口均暴露 `setAlwaysOnTop` 方法
- [x] Plugin Manager: 新增 `setAlwaysOnTop` 方法
- [x] 图钉按钮样式: 选中态逆时针旋转45度 + 发光效果
- [x] 过渡动画: 统一0.3s平滑过渡

### 架构修改
- [x] 母程序 App.vue: 图钉按钮和关闭按钮包装在 `.header-buttons` 容器
- [x] Timer Manager: 重构为完整标题栏布局 (与 Calculator/FastTXT 一致)
- [x] CSS 变量系统: Timer Manager 添加完整 CSS 变量

---

## 2026-09-10

### FastTXT 垃圾桶页面优化
- [x] 移除底部碎纸机按钮 (保留 `showShredConfirm` 函数)
- [x] 新增"清空垃圾桶"按钮 (位于碎纸机上方，调用原删除函数)
- [x] 碎纸机标签文字放大100% (6px → 12px)
- [x] 更新 `getFooterButtons()` 移除碎纸机按钮项
- [x] 新增 `emptyTrashBtn` DOM 引用及显示/隐藏逻辑
- [x] 新增 `.ftxt-empty-trash-btn` 样式 (类似碎纸机布局)

---

## 2026-09-09

### 母程序设置页面优化
- [x] 选中状态改为"使用中"标签 (移除边框高亮)
- [x] 声音设置: 音效开关旁显示"使用中"标签
- [x] 主题设置: 选中主题下方显示"使用中"标签
- [x] 语言设置: 将 ✓ 符号改为"使用中"标签
- [x] 插件设置: 运行中的插件显示"使用中"标签
- [x] 键盘Enter键实现: 左侧栏Enter进入右侧栏，右侧栏Enter执行选中项
- [x] 移除所有hover效果
- [x] 移除focus黄色边框 (浏览器默认焦点样式)
- [x] 新增 i18n 翻译: `settings.inUse` (使用中 / IN USE)

---

## 2026-09-08

### FastTXT UI 优化
- [x] 底部按钮键盘导航修复 (ArrowDown 可从空文件列表跳转到底部)
- [x] 修复 `clampSelection` 在文件列表为空时错误重置 `selectedCol` 的问题
- [x] 底部文字字号放大: 7px → 14px
- [x] 字体策略优化: 仅标题保留像素字体 (Press Start 2P)
- [x] 所有内容文本改用普通字体 (Noto Sans SC / Microsoft YaHei)
- [x] 涉及 9 个 CSS 文件共 21 处字体修改

### 多语言支持 (i18n)
- [x] 轻量级 i18n 模块 (无第三方依赖)
- [x] 中文/英文双语支持
- [x] Pinia 响应式 store (`useI18nStore`)
- [x] 支持嵌套键翻译: `t('settings.sound')`
- [x] 支持参数替换: `t('cartridge.alreadyRunningMsg', { name: 'FastTXT' })`
- [x] 自动检测浏览器语言
- [x] 设置持久化到 localStorage
- [x] 设置页面新增语言选择器 (🌐 语言/LANGUAGE 标签)
- [x] App.vue 所有 UI 文本已接入 i18n
- [x] FastTXT 插件双语支持 (68 个翻译字符串)
- [x] FastTXT 独立 i18n 模块 (`plugins/fast-txt/js/i18n.js`)
- [x] FastTXT 所有 JS 文件已接入 i18n (render, file-actions, modes, app-state)
- [x] FastTXT 静态 HTML 文本已接入 i18n

### 母程序设置页面
- [x] 全新设置页面 (复古掌机风格)
- [x] 四个设置分类: 声音、主题、插件、关于
- [x] 声音设置: 开关、音量滑块、测试按钮
- [x] 主题设置: 深色/浅色模式切换 (可视化预览)
- [x] 插件列表: 显示已安装插件及状态
- [x] 关于页面: 版本信息、技术栈
- [x] 键盘导航: 左右箭头切换标签页，ESC返回
- [x] 设置持久化: localStorage 存储

### FastTXT 编辑器快捷键
- [x] Ctrl+X: 剪切当前行 (有选中文本时仅剪切选中部分)
- [x] Ctrl+D: 复制当前行并粘贴到下一行 (有选中文本时复制选中部分)
- [x] Ctrl+Z: 撤销 (最多100步)
- [x] Ctrl+Y: 重做
- [x] 修复: Ctrl+D 在文件末尾时重复文本被粘贴到同一行而非下一行

### FastTXT 主题切换功能
- [x] 添加物理拨动开关切换深色/浅色模式 (模仿母程序样式)
- [x] 主视图和编辑器视图均显示主题切换开关
- [x] 主题选择持久化到localStorage (`fasttxt-theme`)
- [x] 本地无设置时自动同步母程序主题

### FastTXT 书签/断点功能
- [x] 行号点击添加/移除书签 (浅红色圆球标记, 模仿编译器断点)
- [x] 书签持久化存储 (`.bookmarks.json`, 按文件路径分组)
- [x] 打开文件时自动跳转到第一个书签位置
- [x] 打开文件时强制重建行号DOM + 清除缓存行高, 确保书签状态正确渲染
- [x] 修复: `BOOKMARKS_FILE` 常量缺失导致保存/加载静默失败
- [x] 修复: `focus()` 滚动到光标末尾覆盖书签跳转, 改为 focus 后再 scrollTop

---

## 2026-09-07

### FastTXT 删除/恢复逻辑简化
- [x] 回收站改为**平铺方案**: 删除文件一律移入 `.trash/`, 不再保留原文件夹归属/路径
- [x] 删除文件夹 → 不再整目录入回收站: 遍历内部所有文件(含子目录, 递归)逐个平铺入 `.trash/`, 搬空后删除文件夹树; 空文件夹直接物理删除
- [x] 恢复 → 一律回到 `file/` 根目录 (不再还原到原文件夹)
- [x] 防重名规则统一: `file → file1 → file11 → file111...` (删入回收站 & 恢复到根目录均适用, 绝不覆盖现有文件)
- [x] 级联删除文件夹前二次核对无残留文件, 避免确认期间新文件被误删
- [x] 磁盘改名类操作串行队列 runFsOp (快速连按 Delete 也不并发改名)
- [x] 公共收尾 finalizeFsChange (读盘→保存排序→音效→刷新) 统一删除/恢复/粉碎
- [x] 移除回收站清单 `.trash.json` 全部读写逻辑 (旧清单文件保留但自动忽略; 旧文件夹型回收项兼容: 仍可整体恢复到根目录)

### FastTXT 可靠性修复
- [x] 回收站改用**清单方案**: `.trash/.trash.json` 记录每个删除项的原路径/原名/类型
- [x] 删除文件保留**文件夹归属**: 恢复时移回原位置 (不再一律回根目录)
- [x] 回收站磁盘名**唯一化**: 同名文件再删除自动追加序号 (xxx → xxx1 → xxx2)
- [x] 文件夹删除语义: 空文件夹直接删; 非空弹警告 → 确认后整体级联入回收站, 恢复时整体还原子内容
- [x] 删除操作改为完整 await + 删除后重新读盘 (修复内存与磁盘脱节)
- [x] 新建重名检测改为**循环检测** (getUniqueName 遇 xxx1 已存在继续 xxx2...)
- [x] 行号渲染优化: **增量增删** DOM 节点, 打字不重建; 行高变化(缩放)才全量更新
- [x] 状态栏字数统计**防抖** (200ms), 避免大文件每次击键全量 split
- [x] openFolder fallback 兼容 main.html 入口
- [x] 修复逻辑通过内存文件系统冒烟测试 (删除/恢复/重名/级联/粉碎 全流程)
- [x] 存储文档更新: STORAGE.md 记录 .trash/.trash.json 结构与旧数据兼容说明

### FastTXT 架构拆分
- [x] 将单文件 index.html (3160行) 拆分为多文件架构，便于维护
- [x] 入口改为 main.html，manifest.json entry 同步更新
- [x] CSS 拆分为 11 个文件 (css/ 目录)，按功能模块划分
- [x] JS 拆分为 15 个文件 (js/ 目录)，严格保持原执行顺序
- [x] 保留原 index.html 作为备份（新入口已切换为 main.html）

### FastTXT Bug修复
- [x] 修复行号列可被鼠标滚轮单独滚动导致与编辑器错位的bug (wheel事件拦截 + 转发至textarea)

---

## 2026-09-06

### FastTXT 优化
- [x] 拖入文件导入后自动删除原始文件 (通过 Electron file.path + Node.js fs.unlinkSync)
- [x] 插件音效修复 — 插件直接用绝对路径 `new Audio('file:///...')` 播放音效，不依赖主窗口 IPC 转发

---

## 2026-09-03

### FastTXT 优化
- [x] 文件重命名 UI — M 键 + 卡片选中时显示 ✎ 按钮
- [x] 重命名交互：像素风 input 覆盖文件名 / Enter 确认 / Esc 取消 / Tab 下一个
- [x] 重名检测 + 空名保护 + 文件夹暂不支持重命名
- [x] 编辑器默认字号 13px → 16px
- [x] 数据持久化修复 — beforeunload 同步保存 (fasttxt:writeFileSync IPC)
- [x] openFile 始终从磁盘读取最新内容 + 立即写入 textarea (修复异步时序导致空内容覆盖)

---

## 2026-09-02

### FastTXT 优化
- [x] 搜索框聚焦时文件列表取消高亮 (isSearchFocused 条件判断)
- [x] 拖拽排序后强制重建DOM，修复排序后显示错位
- [x] 行号与编辑器行高对齐 (line-height 统一为 23.4px 绝对值)
- [x] Ctrl+滚轮缩放字体 (范围 8px~32px，行号行高同步)
- [x] 编辑器 X轴 overflow:hidden / Y轴 overflow:auto
- [x] 行号跟随textarea滚动同步 (scroll事件监听)
- [x] 文件夹按钮改为打开系统文件资源管理器 (openFolder)
- [x] 新建文件/文件夹重名检测 (自动拼接 "1" 后缀)
- [x] 编辑器标题显示实际文件名 + 文件类型图标

---

## 2026-08-28

### 插件架构迁移
- [x] 重构为 BrowserWindow 独立进程架构
- [x] plugin-preload.js 兼容 contextIsolation: false
- [x] App.vue 改用 IPC 启动插件 (移除硬编码 Vue 组件)
- [x] themeRequestSender 路由修复 (theme:get → 正确窗口)
- [x] playSound 路由 (plugin → 主进程 → 主窗口)
- [x] transition.html 跨窗口加载蒙版

### Calculator 计算器插件
- [x] 1:1 移植 CalculatorApp.vue → plugins/calculator/index.html
- [x] manifest.json 配置
- [x] BrowserWindow 独立运行验证

### FastTXT 文本管理器插件
- [x] 1:1 移植 FastTXTApp.vue → plugins/fast-txt/index.html
- [x] 布局修复 (#view-main, #view-editor 填充 flex 容器)
- [x] BrowserWindow 独立运行验证
- [x] 文件存储改造: localStorage → 真实磁盘文件
- [x] 数据目录: `plugins/fast-txt/file/` (随安装位置动态变化，不硬编码)
- [x] 隐藏文件: `.order.json` (排序), `.trash/` (回收站)
- [x] 文件夹图标: 📁文件夹 / 📝.md / 📄.txt
- [x] 文件夹模式: 点击文件夹进入内部视图，面包屑导航 + 返回按钮
- [x] 文件夹模式与垃圾桶模式互斥切换
- [x] 文件夹内创建/导入/删除文件使用完整子路径
- [x] 磁盘操作: loadFilesFromDisk 递归读取文件夹内容，parentPath 记录归属
- [x] 存储文档: `plugins/fast-txt/STORAGE.md`
- [x] UI: 去除 hover 效果，点击选中再点击打开交互

### 插件开发规范
- [x] PLUGIN_SPEC.md v2.0 (781行完整规范)
- [x] Architecture / 生命周期 / 通信 / Manifest / SDK 文档

---

## 2026-08-25

### 计算器子程序
- [x] 复古掌机风格像素计算器
- [x] 显示屏: 表达式行 + 大号霓虹发光结果 + POCKET CALC 品牌 + READY/ERROR 状态灯
- [x] 20键网格: AC/⌫/%/运算符/±/=，像素硬阴影 + 按下物理下沉效果
- [x] 数字滚动过渡动画 (Transition + key)
- [x] 按键 staggered 入场动画
- [x] 等号键实心霓虹填充 (深色: 绿 / 浅色: 朱红)
- [x] 深浅色主题自动适配 (CSS 变量)
- [x] CRT 扫描线 + 装饰螺丝
- [x] 标准四则运算 (连续运算、等号)
- [x] 百分比、正负号、退格、AC 清空
- [x] 键盘支持 (数字键、`+-*/`.`、Enter/Backspace、C)
- [x] 统一 click 音效 (所有按键)
- [x] 错误处理 (除零 → ERROR + 红色闪烁 + error 音效)
- [x] 精度处理 (10位有效数字、浮点误差修剪、超长科学计数法)

### FastTXT 文本文件管理器
- [x] 复古掌机风格文本文件管理器
- [x] 三列网格文件列表 (水平卡片布局: 图标 + 文件名)
- [x] 搜索框 (浮动右上角，像素字体输入框)
- [x] 底部按钮栏: +新建 / 🗑️回收站 / 📁文件夹 / ⚙粉碎机 (条件显示)
- [x] CRT 扫描线 + 装饰螺丝
- [x] 新建菜单弹窗: .txt文件 / .md文件 / 文件夹
- [x] 拖放导入 (.txt/.md 文件从外部拖入)
- [x] 文件拖拽排序 + 拖到垃圾桶删除
- [x] 回收站系统 (软删除 → 列表显示已删除文件)
- [x] 粉碎机系统 (物理删除回收站中所有文件)
- [x] 恢复文件 (回收站中点击恢复)
- [x] 全屏文本编辑器 (行号显示 + 行高亮)
- [x] 自动保存 (编辑后返回自动保存到 localStorage)
- [x] Esc 退出编辑器 (stopImmediatePropagation 阻止父组件捕获)
- [x] 键盘导航 (模仿主页面)
- [x] localStorage 持久化 (文件列表、排序)
- [x] 默认文件 (readme.txt, notes.md, draft.txt)

---

## 2026-08-16

### UI交互优化
- [x] 弹窗支持两种尺寸：normal / large
- [x] 按钮支持键盘导航 (WASD/方向键选中，空格/回车执行)
- [x] 按钮支持鼠标操作 (第一次点击选中，第二次点击执行)
- [x] 按钮字体增大 (18px)
- [x] 按钮padding优化 (10px 18px)
- [x] 弹窗高度扩大 (large模式)
- [x] 按钮顺序调整：继续使用 → 拔出卡带 → 取消
- [x] "继续使用"按钮功能实现：切换到运行中的子程序视图
- [x] Esc键逻辑完善
- [x] 窗口切换动画优化
- [x] 修复 `contextIsolation: false` 时 `window.electronAPI` 不可用的问题
- [x] 改用 `require('electron').ipcRenderer` 直接通信
- [x] 子程序模式下 `.console` 自适应窗口大小 (child-mode)
- [x] 子程序模式下去掉圆角边框
- [x] LoadingMask 支持 childMode 参数适配无圆角
- [x] 窗口大小渐变动画 (时间戳驱动 easeInOut 缓动，约400ms)
- [x] Loading动画时间翻倍 (entering/exit: 900ms, visible: 1200ms)
- [x] 窗口缩放改为**中心基准** (四边对称缩放，非左上角)
- [x] 时间戳驱动动画 (消除 setTimeout 延迟漂移)
- [x] 防重入 token 机制 (快速切换不冲突)

---

## 2026-08-06

### 前端视觉原型
- [x] 深色/浅色模式切换 (物理拨动开关)
- [x] Switch风格卡带 (128px × 192px)
- [x] 卡带信息栏 (显示选中项名称)
- [x] 卡带插槽 (单卡带，等比例缩放)
- [x] 装饰螺丝 + CRT扫描线效果
- [x] 底部按钮组 (+添加、⚙设置)
- [x] 卡带拖拽到插槽
- [x] 拖入后自动启动应用
- [x] 点击插槽弹窗显示运行中应用
- [x] 拔出后卡带返回列表
- [x] 鼠标滚轮水平滚动卡带列表
- [x] 鼠标点击选中卡带/按钮
- [x] 键盘WASD/方向键操控
- [x] 键盘Enter/空格执行操作
- [x] CSS变量驱动主题
- [x] 深色模式完整样式
- [x] 浅色模式完整样式 (#FFF8E8暖色调)
- [x] 选中态高亮效果
- [x] 9个Switch风格音效集成
