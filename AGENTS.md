# HundunDesktop - 项目进度文档

> 最后更新: 2026-12-26
> 当前阶段: Phase 4 - BrowserWindow 插件架构完成，生产构建已修复；新增 ADD 按钮本地安装插件 (.zip)；FastTXT 新增 Markdown 实时渲染浏览模式 (markdown-it, Typora 式, 单换行直接渲染为换行)；修复"进入子程序后音效音量异常变大"（插件直放无视音量设置 + 主窗口 preload 因 contextBridge 长期失效一并修复）；修复"子程序启动时母程序意外出现"（母子窗口可见性互斥不变式）；修复 FastCmd 脚本从未真实执行（相对路径 + 假成功 toast），改为绝对路径 + start /wait 可见控制台 + 退出码回报；FastCmd 移植底部刷新按钮；旧数据目录 plugins/fast-cmd/file/ 迁移至 user-data；修复中文 .ps1 执行报"意外的标记"（UTF-8 无 BOM 被 PowerShell 5.1 按 GBK 读取 → ensurePs1Bom 就地补 BOM）；**FastCmd 交互简化：点击脚本即运行（操作弹窗移除，结果走 toast）、移除编辑功能、移除文件夹（脚本仅一级目录）**；**FastCmd 平台感知：打开前按 manifest.platforms 检查系统状态（支持 Windows/Linux），不支持的脚本文件不显示，Linux 新增 .sh 可见终端执行链（决策42）**；**timer-manager 全量重构为 TASK 任务清单（纵向 400×520、状态徽章/排序/提醒弹窗/深浅色/键盘导航，旧进度不保留）；持久化 = hundun.storage JSON，SQLite 审核否决（决策43、44）**；**镜像模式：底部新增「镜像模式」按钮开启并行镜像窗口（会话内母子互斥、A/B 可同屏；同一子程序同时只归属一个会话；镜像仅允许运行子程序、禁改配置，A 关闭后镜像升格恢复完整权限，全局仅一个镜像 — 决策45）**；**设置·插件页管理：实时运行状态（occupied + plugin-started/closed 转发）+ 左侧拖拽柄/Ctrl+↑↓ 排序持久化（货架 watch 同步、跨窗口 config-changed 广播）+ 右侧删除（运行中拦截、userdata 保留询问、内置=已移除名单可恢复/安装=删目录）— 决策46）**；**子程序头部字体一律默认字体（fast-txt/fast-cmd/task 的 .logo-text/.logo-chip 与 calculator 头部标题/徽章均改 Noto Sans SC，不再用 Press Start 2P；正文弹窗标签的像素字体保留 — 2026-10-15）**；**应用 Logo 更换：桌面馄饨插画抠图（棋盘底+水印透明，flood fill 连通性抠图 + 最大连通域 + 去灰边），产出 logo-512 / icon.png / icon.ico 三件套，`npm run gen-icon` 勿跑（决策48 — 2026-10-15，取代决策47 的像素掌机图标）**；**跨平台打包三件套完成（Windows NSIS Setup.exe + Linux AppImage/deb）：可写根回退（Program Files//opt/AppImage 只读时 userData 落系统目录）+ 零依赖图标生成 + 构建镜像/wine 环境 — 决策47）**；**全面改名 Hundun Lite → HundunDesktop：UI 大写标题改 HUNDUN DESKTOP、打包标识 name/appId/productName/executableName/packageName 全改（产物 HundunDesktop Setup.exe / HundunDesktop.AppImage / hundundesktop.deb）、数据键 hundundesktop-* 全换且不迁移（旧设置/数据丢弃）、prototype 与 packaging skill 同步改名；window.hundun 插件 API 命名空间与 chaos-lite git remote 不在改名范围 — 决策49，2026-10-16）**；**修复 Linux 图标缺失（deb/AppImage 安装后无图标）：`linux.icon` 单个 PNG → app-builder 解析不到尺寸返回 size=0，图标被装进 `hicolor/0x0/` 桌面环境查不到；改为指向 `build/icons/` 图标集目录（16~512 各尺寸，scripts/gen-linux-icons.py 生成）— 决策50，2026-10-21）**；**修复母程序圆角外的半透明灰边（`.console` 外阴影溢出到圆角缺口 → 改内阴影 --console-shadow + BrowserWindow 显式 backgroundColor:'#00000000'）— 决策51，2026-10-21）**；**feat: 母程序与全部子程序新增最小化按钮（📌·—·✕，最小化在 ✕ 左侧；子程序最小化→母程序自动恢复可见【2026-12-09 修订：改为不弹母程序，子程序只缩到任务栏、屏幕无窗口，任务栏点回来仍是子程序】，任务栏恢复子程序→母程序再隐藏；pluginMinimized 标记解决 isVisible() 状态延迟；plugin:close/minimize/maximize IPC 归位 PluginManager）— 决策52，2026-10-21）**；**feat: 设置·关于页改版（应用 logo + 版本号上移并取自主进程 + 最右「检查更新」按钮弹开发中 + 平台→系统 / 引擎→技术栈 + 新增「关于作者」板块：芜柒/头像/签名/三链接）— 决策53，2026-10-21）**；**feat: FastTXT 云端文档库（git）：底部 ☁ 按钮 → 全屏 Cloud Link 页，默认关闭，首次进入三选项引导（新建/已有/暂不启用），关联后手动同步（commit→fetch→merge→push），冲突四策略 2.0 自动 / 2.1 云端 / 2.2 本地 / 2.3 都保留（原文件留本地 + 云端另存「(云端)」）；git 一律走主进程白名单 execFile（无 shell、令牌只在单次 argv 且全链路脱敏、禁交互），配置存 user-data/plugins/fast-txt/cloud.json；项目版本号 → 26.2.1024 — 决策56，2026-10-24）**；**合入 Music 子程序 `plugins/music`（800×540：音乐库/分组/播放队列/移动式导入，远端 5f5ce5b）并与 FastTXT 云端库并存 —— 决策57，2026-11-10**；**Music 空态垂直居中：`.library-empty .stage-panel` 不再 `justify-content:center`（那是相对整个面板居中，与贴底的磁带中心差约半个磁带高），改为 `padding-bottom: calc(18px + 130px)` + `.panel-inner { transform: translateY(50%) }`，使内容块中心线落在磁带中心线上（先试过底部对齐，构图偏沉已否决）— 2026-11-11**；**全局禁用 UA 焦点描边：`:focus, :focus-visible { outline: none }` 落在 main.css / 4 个插件 base.css / calculator 内联样式 / prototype，plugin-manager 的 did-finish-load 再用 insertCSS 兜第三方插件；删掉 Settings.vue 里按类名逐个 outline:none 的补丁；PLUGIN_SPEC 4.4 已写明插件必加 —— 原因：Chromium 描边色取系统 GTK 主题高亮色，点击后冒黄/橙框 — 2026-11-11**；**导入规范统一（决策58，2026-11-11）：以 Music 的 importer.js 为参考与规范重写 FastTXT / FastCmd 的外部文件拖入 —— 主进程新增 `files:importFile` / `files:scanFolder`（插件身份反查 + 扩展名白名单终审 + 字节级复制保留 BOM + 重名自动加 " (2)" + 成功后删源的移动语义 + targetDir 越界/库内自删防护），preload 暴露 `window.hundun.imports`；两个插件新增 `js/importer.js`（DataTransfer 路径提取、Linux `text/uri-list` 兜底、文件夹展开、批量成功/失败 toast、捕获阶段 `dropEffect=copy`），废弃 FileReader 读文本重写盘与渲染层直接 `unlinkSync`；FastTXT 补 `toast.js` / `toast.css`，两插件 i18n 新增 `import.*`；上一轮定位的 Linux 拖入根因（外部 `effectAllowed=copy` 与内部排序写死 `move` 冲突 → drop 不派发）在新导入器中一并固化**；**主程序版本号改为「年.季度.次数」（决策59，2026-11-13）：一次发行 = `YYYY.Q.N`（年 / 自然季度 1–4 / 该季度第几次发行，换季度归零），例 2026 Q4 首次发行 = `2026.4.1`；本次 `26.2.1024` → `2026.4.1`，同步 package.json、package-lock.json、fast-txt manifest 与头部徽章，其他馄饨系列软件暂不动**；**Music 键盘操作重做：主页面焦点模型 = 第一行 [上一首/播放暂停/下一首/播放模式/队列] + 第二行 [音乐库]，进入默认选中播放暂停，空格=确认焦点项；音乐库分区 = 左列[新建分组/全部音乐/分组…] + 右列[搜索/歌曲] + 底部[导入/文件夹/刷新]，进入默认选中当前组第一首，Esc 回主页面，↑↓ 换行 ←→ 换列，列表到底↓落按钮群；搜索框 ↑ 进入、Esc/Enter 结束并选回第一首；歌曲 Enter/空格入队、Delete 删除；队列沿用旧逻辑；新增 css/keyboard.css 焦点环（单环：选中只点亮边框+弱辉光，不叠第二层环；`.tp-play` 去掉常驻主色边框，未选中与其它走带键同款；仅键盘操作时渲染）— 决策60，2026-11-17**；**新增非官方主题「接触印样 / CONTACT SHEET」：灯箱坐标纸 + 整幅出血的 35mm 胶片条（卡带由 128×192 竖卡重排为 162×108 横画幅）+ 红墨描边选中 + 滚花旋钮按钮组 + 片边压字底栏，布局级破坏但 DOM/键盘零改动；信息栏大字因 `overflow:hidden` + `line-height:1.04` 裁掉字顶，已改 1.22 行高 + 2px 上内边距并把 margin-top 提到 19px；四角 3px → 18px 切圆，撤掉角落十字规短线（左上那道像掉了个标点），顶栏细线改两端淡出的折痕 — 决策61，2026-11-18**；**设置→关于页「检查更新」真实可用（决策62，2026-11-18）：更新源暂用 GitHub Releases（api.github.com latest），主进程新增 `update-service.js` 零依赖模块（UPDATE_FEED 抽象预留自建服务器、URL 白名单 https+host、10s 超时、数字三段版本比较、按平台选安装包资产、{ok} 结构不抛异常、fetch 注入可单测）+ `update:check` IPC + preload `checkForUpdate` + Settings.vue 异步检查流程（检查中→发现新版双按钮/已最新/失败弹窗）+ i18n zh/en 新文案；测试 scripts/test-check-update.js 46 项断言全过**；**Windows 数据目录改落 `%APPDATA%\hundundesktop`（决策63，2026-11-18，修订决策47）：修复「卸载/覆盖安装清空 user-data」——根因是 per-user 装到可写的 `%LOCALAPPDATA%\Programs` 被判为便携模式、数据放安装目录内，而 NSIS 卸载器 `RMDir /r $INSTDIR`、升级也会先跑旧卸载器；新策略 win32 打包态一律非便携（`shouldUsePortableMode` 纯函数，显式便携走 `--portable` / `HUNDUN_PORTABLE=1`）+ `migrateLegacyUserData` 启动补齐旧目录（不覆盖、跳缓存、写标记、原目录保留）+ `build/installer.nsh` 的 `customInit` 在旧卸载器动手前 xcopy 到 `%APPDATA%`；测试 scripts/test-userdata-policy.js 25 项 + wine 端到端（升级后数据在 APPDATA、卸载后幸存）全部通过**；**应用默认排序改为 FastTXT → Music → TASK → FastCmd → CALC（决策64，2026-11-24）：原顺序来自 `fs.readdirSync` 不可靠的目录返回序；`stores/plugin.js` 新增 `DEFAULT_ORDER` 基线，磁盘合并结果稳定排序（未列出的安装插件保持相对顺序排尾部），并加 `hundundesktop-plugin-order-version` 一次性迁移把老配置里的旧顺序升级一次，之后拖拽排序不再被打回**；**修复镜像模式「子程序运行锁」误锁多个应用（决策65，2026-11-24，已被决策68 修正）：子程序返回母程序只是 hide，实例留在 `windows` 里（供快速切回），而占用判定按「窗口存在」算 → A 进出过的每个应用都被推给镜像窗口当「运行中」；新增 `isPluginHeld()`（只有可见或最小化才算真在跑）作为 `getOccupiedPlugins` 的唯一口径，跨会话启动改为「对方真在跑才拒绝，只剩隐藏实例则 `_discardHiddenInstance()` 回收」，`closed` 回调加身份校验防误删接手者的新窗口，并在 start/launch/returnToParent/suspend 各补一次 `_broadcastPluginState()`；新增 scripts/test-mirror-lock.js 13 项，test-mirror 61 项 + test-window-lifecycle 61 项回归全过**；**应用设置改存 `<userData>/settings.json`（决策66，2026-11-24）：主题/语言/音效/插件排序与已移除名单原先存渲染进程 localStorage（落点 `<userData>/Local Storage/leveldb/`，引擎内部格式，用户不可读、不可单独备份、也进不了「用户数据同步」），现改纯 JSON 落在与子程序数据 `hundundesktop-data/<id>.json` 同级的 `settings.json`（`{schema,updatedAt,theme,locale,sound,plugins{order,removed,orderVersion},meta}`）；主进程新增 `src/main/settings-store.js` 负责**原子写 + 键白名单 + 值归一化**，三条硬约束 = 文件不存在不创建不写默认值 / 坏文件改名 `settings.json.corrupt-<时间>.json` 留存绝不在原地写 / schema 更新时字段原样保留且不降级；preload 以一次 `sendSync('settings:get-sync')` 拿整份快照挂 `window.electronAPI.settings`（`get()` 同步、主题语言首帧不闪），写走 `invoke` 并广播 `settings:changed` 让镜像窗口同换主题；渲染层新增门面 `src/renderer/utils/app-settings.js`，`getSettingMigrating()` 实现**只补不覆盖**的老 localStorage 迁移（各键按原格式解码、老键保留可回滚、写 `meta.localStorageMigratedAt` 痕迹），改动 theme.js / sound-settings.js / i18n / plugin.js 四处 6 键；测试 scripts/test-settings-store.js 21 项 + test-settings-ipc.js 17 项 + test-settings-migration.js 20 项全过**；**用户数据仓库同步上移到母程序（决策67）：底部第 4 个「仓库」按钮 → 全屏 SyncView（Gitee 代建 / 已有仓库两种接入），仓库根 = userData 原地建仓、`.gitignore` 走「先 `*` 排除再逐级 `!` 放行」白名单（Cache/leveldb/未勾选插件/令牌全不进库，`git ls-tree` 逐项验过）、同步范围由子程序 manifest 的 `sync:{paths,ignore}` 声明（`paths:[]` = 只传 JSON）、四个动作各自独立（拉取 / 推送 / 云端覆盖本地 / 本地覆盖云端，后两个要点两次且执行前打备份 tag）、取消勾选走 `git rm --cached` 本地文件保留；主进程 `sync-service.js`(967 行，含四动作与备份 tag)+`git-service.js`(303 行) 复用底层、11 个 `sync:*` IPC 经 `isMainWindowSender` 守卫且错误统一 sanitize 抹令牌；FastTXT 的云端文档库整体移除（前端 ☁ 按钮/cloud.js/cloud.css/中英 225 行文案 + 主进程 `registerFastTXTCloudIPC` 250 行 + `window.hundun.cloud` + git-service 15 个专用函数，687→262 行），老用户 `cloud.json` 与 `file/.git/` 保留不删也不再读取；测试 test-sync-service.js 17 项集成全过（四动作各占一项），全插件 JS `node --check` 通过、FastTXT 页面实测初始化无报错**；**镜像锁改用「停放」语义（决策68，修正决策65，2026-11-24）：65 用「窗口可见」判定占用，但过渡动画那 900ms 里窗口已建未 show → 判定为无人使用 → 镜像会再开一份，同一插件两个窗口；改为 `parkedPlugins` 语义标记（只有 returnToParent / suspend 才置停放、不算占用，可见/最小化/动画中一律算在跑），`isPluginHeld()` 不再看 isVisible；`_discardHiddenInstance` 向原会话发 `plugin-reclaimed`，渲染层 `releaseSlot()` + `applyForeignIds()` 收回插槽，杜绝两边插槽都装着同一应用**；**FastTXT 文件夹改名（非法字符拒绝 / 回收站禁改 / 同步内部条目路径）+ 首启投放《快捷键操作指南》（`.shortcuts-guide.v1` 标记挡回灌）+ Ctrl+Tab 切 Markdown 浏览⇄编辑（决策69，2026-11-24）**；**可复用帮助页（决策71，2026-11-24）：`help/topics.js` 内容注册表 + `components/HelpView.vue` 同壳渲染（z-index 1003）+ App.vue 全局 provide `openHelp`，任何组件两行即可挂问号；首篇 gitee-token 四步线稿教程 + Gitee 外链，ESC 优先关闭、打开即聚焦返回**；**FastTXT 三项（决策69，2026-11-24）：①文件夹改名修复 —— `startRename`/键盘 `M`/✎ 三处 `isFolder` 拦截全部拆掉（只拦 `file.deleted`），并顺手修「改名成功但刷新就变回去」的孤儿对象坑（DOM 卡片闭包持有 `loadFilesFromDisk()` 之前的旧对象，改为按 `id` 从当前 `files` 重新解析 `target`），文件夹改名连带重写子项 `parentPath`/`id` 与 `currentFolderPath`，新增非法名/重名/磁盘失败拦截 ②`Ctrl/Cmd+Tab` 在 `.md` 上切换「浏览 ⇄ 编辑」，`handleEditorKeydown` 与 md 预览 textarea 两处让路避免被当成缩进 ③首启投放《快捷键操作指南.md》（新增 `js/shortcuts-guide.js`，中英文案按 locale 选名），标记文件 `.shortcuts-guide.v1` 保证只投一次、删了不复活；顺带修 `createDefaultFiles()` 被隐藏文件骗过导致默认三件套重复生成；新增 `scripts/test-fasttxt-rename-guide.js` 15 项全过，`test-md-preview` 48/48 回归通过**；**设置→主题键盘导航改两列网格语义（决策70，2026-11-24）：主题卡是两列网格而通用导航「↑↓ 逐个 / ← 回左栏」会斜着跳且 ← 无法行内左移；新增纯函数 `utils/grid-nav.js`（↑/↓ 整行跳、←/→ 行内移动、最左列按 ← 才退出回标签栏、非方向键透传），并修「激活主题后列表形状变化导致高亮跳卡」（`activateTheme()` 按主题 id 重新定位）；README 去掉「游戏掌机」表述改「卡带式」；`scripts/test-grid-nav.js` 25 项全过**；**仓库页键盘适配（决策72，2026-11-25）：SyncView 自建与设置页同款的「左栏动作 / 右栏聚焦项」两区键盘模型 —— 左栏 ↑↓ 选 + Enter 执行（危险动作照旧上膛）+ → 进右栏；右栏扁平聚焦项随关联态/冲突伸缩（令牌输入→保存→接入表单 或 同步范围+插件+冲突按钮，不支持同步的插件跳过），↑↓ 选 / ← 回左栏 / Enter 执行或聚焦输入框（聚焦后方向键交给原生）；新增 `.kb-selected` 纯视觉高亮；页脚提示 `↑↓ 移动 · Enter 确认 · ESC 返回`；CDP 实测 11/11 + scope 遍历 3/3**；**字体本地化 + 更新检测 Gitee 备用源（决策73，2026-11-25）：修 2026.4.2 三 bug（首启子程序白屏 / 母程序英文非像素 / 检测不到最新 release），根因同源 —— 字体走 fonts.googleapis.com、更新走 api.github.com，国内网络均不可达；Press Start 2P 本地化（母程序 src/renderer/assets/fonts/ + 子程序共享 plugins/fonts/，移除 5 处 Google Fonts link，Noto Sans SC 改系统 fallback），update-service 新增 GITEE_FEED 备用源（GitHub 失败退回 Gitee 检测 tag_name，返回 usedFallback）；build 通过 + test-check-update 46 项全过**；**「检查更新」从「开浏览器」改为「下载并装好」（决策74，2026-11-26）：用户反馈 2026.4.2→2026.4.3 点「前往下载」只打开了 gitee 页面，预期是程序自己装好；修法 = `update-service.js` 新增安装包定位与流式下载（`resolveDownloadSources` 按 Gitee→GitHub 顺序取同 tag 资产、`downloadTo` 流式落盘 + 大小/sha256/魔数三重校验），新模块 `update-installer.js` 按平台执行安装（linux deb：`sudo -n dpkg -i` 免密优先失败落 `pkexec` 弹系统授权框；AppImage：原地替换 `$APPIMAGE` 后以新文件重启；Windows：NSIS `/S` 静默安装后进程退出交给安装器重启；macOS：打开 dmg 手动拖入），IPC 新增 `update:download` / `update:install` / `update:relaunch` + `update:progress` 节流 10 次/秒，Settings.vue 弹窗改成「下载进度条 → 安装 → 重启」三段，失败才给「手动下载」兜底；Modal 无按钮时不再渲染空右栏、长文本 `overflow-wrap:anywhere` 防撑破；发版必须把安装包挂到 Gitee Release 附件（新增 `scripts/publish-gitee-assets.js`，单附件 ≤100MB），并把 `electronLanguages` 收到 en-US/zh-CN（locales 36MB→860KB，AppImage 105MB→96MB 才进得了 100MB 上限）；测试 scripts/test-update-install.js 68 项 + test-check-update 46 项全过，CDP 实测 2026.4.2 包：发现新版本 → 点「立即更新」→ 进度 6%（4.2/64.4MB）→ 安装 → 落盘 deb 与本地 sha256 一致**；**同日补充：① 下线 4.1/4.2/4.3 的全部安装包（两端只剩 2026.4.4 提供二进制），旧版本页首加「已移除」提示；② 踩到 Gitee 的 `releases/latest` 会被「编辑旧 Release」顶飞（实测把 4.4 顶成 4.3），修法 = 下载改为按 tag 精确取（`/releases/tags/{tag}`）+ 检查更新改双源并行取最高版本；测试 50 + 73 项全过**；**仓库页新增「断开云端仓库」（决策75，2026-11-30，用户要求）：原先 `linkRemote` 只置 `enabled:true`，界面上没有任何断开入口，用户反馈「连上就断不开」；`sync-service.js` 新增 `unlinkRemote()`（`withLock` 内只改 `sync/config.json`：清 `remoteUrl/provider/username/createdAt/lastSyncAt/lastResult`、`enabled:false`，**令牌文件 `token.bin` 与 `tokenStorage` 一律不动**、本地 `.git` 与已入库文件也不动，重连后历史仍在；`scopes`/`branch` 属用户偏好故保留），IPC 新增 `sync:unlink`（同两个「覆盖」动作一样要求 `confirm:true`，preload 固定带 confirm）+ SyncView 在「只有勾选的子程序才会进仓库」那句下方加品红危险按钮（两击上膛：首击只变「再点一次断开」+ 脉冲辉光并换红色提示），断完自动 `loadStatus()` 回到未关联的两种接入界面，结果条提示令牌与文件都还在；右栏键盘序列尾部追加 `button:unlink`，`.kb-selected` 走品红而非主色辉光；`scripts/test-sync-service.js` 新增「断开云端: 令牌/本地文件/.git 全留, 配置退回未关联」+ 幂等**18 项全过**；CDP 实测（隔离 HOME + safeStorage 不可用的明文降级路径）按钮在 scopeHint 之下、两击断开后回到接入界面且「创建并关联」仍可用、令牌提示仍在；注意：`.git` 与 `.gitignore` 保留不删（断开不销毁历史），要彻底清掉需用户手动删 `userData/.git`**；**「打开方式」重构为文件模式（决策80，2026-12-15，推翻决策77 的搬运 + 询问设计）：带 .txt/.md 启动 = 文件模式 —— 不建母窗口、文件原位读写、不询问移动/复制，按 ✕/Esc 保存后直接结束进程；`open-with.js` 只选子程序并把绝对路径交给插件，`hundun.openFile.read/write` 走主进程窗口级授权白名单 + 原子写；FastTXT 新增 `external-doc.js`（外部文档不进 files[]/排序/回收站/同步）。顺带解决「母→子切换生硬」：进入/退出统一为 **CRT 关机⇄开机**视觉衔接（母程序关机收束 → 子程序开机展开；退出反向），Wayland 下 `setOpacity`/`setBounds` 不可用，不再依赖 Loading 蒙版；修复「子窗口先显示一整块灰再开机」（窗口延迟到页面压扁成亮线后再 `show()`，底色纯黑）、从插槽复用窗口黑屏、`executeJavaScript` 返回函数导致的 `An object could not be cloned`。另采纳「txt/md 专属文件图标」设想：`scripts/gen-file-icons.js` 零依赖生成纸张+折角+品红色带的像素文档图标（md=粗体 M / txt=文字行），Windows NSIS 把 DefaultIcon 从 exe 改为随包 ico，Linux deb 用自定义 afterInstall 把 hicolor 图标装进系统主题；仍不抢默认关联**
---

## 📚 文档结构 (2026-10-20 整理)

| 文件 | 内容 |
|------|------|
| `README.md` | 项目总览、功能、快速开始、构建、架构与文档导航 |
| `AGENTS.md` | 本文件：技术决策、项目进度与已知问题（面向后续开发） |
| `CHANGELOG.md` | 按日期记录的变更日志 |
| `docs/QUICKSTART.md` | 环境要求、常用命令、基础操作与 FAQ |
| `docs/PLUGIN_DEVELOPMENT.md` | 面向开发者的插件实践指南（目录、`window.hundun` API、发布） |
| `docs/PLUGIN_SPEC.md` | 子程序开发规范（manifest 字段、权限、完整 API、主题） |
| `docs/archive/DEVELOPMENT_REPORT.md` | 2026-08 开发快照，仅作历史存档 |
| `plugins/fast-txt/STORAGE.md` | FastTXT 数据目录与存储细节 |
| `.opencode/skill/hundundesktop-plugin-dev/SKILL.md` | **opencode skill**：子程序（插件）开发实操 —— 窗口按钮组规范、`window.hundun` API、数据目录、母/子互斥语义、插件级测试写法 |
| `.opencode/skill/hundundesktop-packaging/SKILL.md` | **opencode skill**：跨平台打包实操 —— NSIS/AppImage/deb、wine、AppImage 沙箱、图标集 |

---

## 📋 项目概述

**HundunDesktop** 是一个高度可扩展的桌面效率应用，采用"母程序+子程序"的插件架构。

| 属性 | 值 |
|------|-----|
| 技术栈 | Electron + Vue3 |
| 窗口尺寸 | 800×540 (固定) |
| 设计风格 | 复古掌机 × 像素艺术 |
| 项目路径 | `~/code/hundunDesktop` |

---

## 🎮 交互逻辑详解 (重要)

### 状态管理
```javascript
let selectedIndex = -1;  // 当前选中的卡带索引
let selectedRow = 0;     // 0=卡带行, 1=按钮+插槽行
let selectedCol = 0;     // 按钮行中的列: 0=+, 1=设置, 2=插槽
let slotPlugin = null;   // 插槽中的卡带 (只能有一个)
```

### 两行布局
```
┌─────────────────────────────────────────┐
│  卡带行 (selectedRow=0)                  │
│  [卡带1] [卡带2] [卡带3] ...             │
├─────────────────────────────────────────┤
│  按钮+插槽行 (selectedRow=1)             │
│  [+ ] [⚙ ]              [卡带插槽]       │
│   col0  col1               col2          │
└─────────────────────────────────────────┘
```

### 键盘操控

| 按键 | 映射 | 功能 |
|------|------|------|
| `W` / `↑` | ArrowUp | 切换到卡带行 (selectedRow=0) |
| `S` / `↓` | ArrowDown | 切换到按钮+插槽行 (selectedRow=1) |
| `A` / `←` | ArrowLeft | 上一个 (卡带/按钮) |
| `D` / `→` | ArrowRight | 下一个 (卡带/按钮) |
| `空格` / `Enter` | Enter | 执行选中项 |
| `Esc` | Escape | 关闭弹窗 / 子程序返回母程序 |

### 键盘映射代码
```javascript
let key = e.key;
if (key === 'a' || key === 'A') key = 'ArrowLeft';
if (key === 'd' || key === 'D') key = 'ArrowRight';
if (key === 'w' || key === 'W') key = 'ArrowUp';
if (key === 's' || key === 'S') key = 'ArrowDown';
if (key === ' ') key = 'Enter';
```

### 鼠标操控

| 操作 | 功能 |
|------|------|
| 点击卡带 | 选中该卡带 (selectedRow=0, selectedIndex=idx) |
| 点击+按钮 | 选中添加按钮 (selectedRow=1, selectedCol=0) |
| 点击⚙按钮 | 选中设置按钮 (selectedRow=1, selectedCol=1) |
| 点击插槽 | 选中插槽 (selectedRow=1, selectedCol=2) |
| 滚轮 | 水平滚动卡带列表 |

### 信息栏显示逻辑
```javascript
function updateInfoBar() {
    if (selectedRow === 0) {
        // 显示选中卡带名称
        info.innerHTML = shelfPlugins[selectedIndex].name;
    } else {
        // 显示按钮名称: ['添加应用', '设置', '卡带插槽']
        info.innerHTML = names[selectedCol];
    }
}
```

### Enter执行逻辑
```javascript
case 'Enter':
    if (selectedRow === 0) {
        // 卡带行: 插入选中的卡带到插槽
        insertSelectedToSlot();
    } else {
        // 按钮行: 执行对应操作
        handleBottomRowAction(); // 根据selectedCol执行
    }
```

### 视觉反馈
- **卡带选中**: `.cartridge.selected` - 发光边框 + 上移
- **按钮选中**: `.slot-btn.selected` - 发光边框 + 放大
- **插槽选中**: `.cartridge-slot.selected` - 发光边框

### 单卡带限制
- 插槽只能放一张卡带
- 拖入新卡带时，旧卡带自动返回列表
- 同一应用不能重复启动

---

## 🎨 设计规范

### 颜色系统

#### 深色模式
```css
--bg-primary: #0a0a0a
--bg-secondary: #141414
--accent-primary: #00ff88 (霓虹绿)
--accent-secondary: #ff0080 (赛博粉)
--accent-tertiary: #00d4ff (电光蓝)
```

#### 浅色模式
```css
--bg-primary: #FFF8E8 (奶油白)
--bg-secondary: #FFF3D6
--accent-primary: #C3272B (朱红)
--accent-secondary: #cc0066
--accent-tertiary: #0099cc
```

### 字体规范
- **像素字体**: Press Start 2P (标题、标签)
- **正文字体**: Noto Sans SC (描述、内容)

### 卡带规格
- **尺寸**: 128px × 192px (2:3比例)
- **插槽卡带**: 保持原始比例，等比缩放

---

## 🏗️ 插件系统架构 (2026-09-23 更新)

### 文件结构
```
src/
├── main/
│   ├── index.js              # 主进程入口 (IPC handlers + 窗口管理 + 镜像 IPC)
│   ├── database.js           # 数据存储管理器 (JSON 文件)
│   ├── plugin-manager.js     # 插件管理器 (BrowserWindow 创建, 会话化互斥/归属, 决策45)
│   ├── mirror-manager.js     # 镜像窗口管理器 (单镜像/升格/会话注销, 依赖注入可单测, 决策45)
│   ├── plugin-installer.js   # 本地插件安装器 (.zip 审核 + 解压 + 落盘 + 卸载 uninstallPlugin, 决策46)
│   ├── git-service.js        # FastTXT 云端库 git 服务 (白名单子命令/鉴权 URL/冲突解析, 决策56, 零依赖可单测)
│   ├── plugin-preload.js     # 插件窗口预加载脚本 (window.hundun, 含 hundun.sound)
│   ├── preload.js            # 主窗口预加载脚本 (window.electronAPI 直挂, onPlaySound/syncSoundSettings)
│   ├── sound-settings.js     # 音效设置主进程镜像 (sound:sync / get-sync / settings-changed 广播)
│   ├── platform-support.js   # 平台支持检查 (manifest.platforms 打开前拦截 + 安装器字段校验, 零依赖可单测)
│   ├── paths.js              # 路径解析 (appRoot / 插件目录 / 安装目录)
│   └── transition.html       # 跨窗口加载蒙版
├── renderer/
│   ├── App.vue               # 主界面 (IPC 启动插件，无硬编码 Vue 组件)
│   ├── components/
│   │   ├── LoadingMask.vue   # 加载蒙版组件
│   │   ├── Modal.vue         # 弹窗组件
│   │   └── Settings.vue      # 设置页面 (声音/主题/语言/插件/关于; 插件页=实时状态+拖拽排序+移除/恢复, 决策46)
│   ├── i18n/
│   │   ├── index.js          # i18n 核心模块 (翻译函数、语言检测)
│   │   ├── zh.js             # 中文翻译
│   │   └── en.js             # 英文翻译
│   ├── stores/
│   │   ├── i18n.js           # 语言状态管理 (Pinia store)
│   │   ├── plugin.js         # 插件状态管理 (scanAllPlugins IPC; 数组序=显示顺序, 已移除名单 hundundesktop-plugins-removed, move/remove/restore, 决策46)
│   │   └── theme.js          # 主题状态管理 (dark/light)
│   └── utils/
│       ├── audio.js          # 音效管理器 (masterVolume 全局音量控制, 启动时 applySavedVolume())
│       └── sound-settings.js # 音效设置读写 (localStorage key/默认值/校验, 供 audio.js 与 Settings.vue 共用)
├ shared/
│   ├── plugin-loader.js      # 插件加载器 (扫描 plugins/ 目录)
│   └── plugin-sdk.js         # 插件开发 SDK (host API)
plugins/                       # 插件目录 (每个插件一个子目录)
├── calculator/                # 计算器插件 (独立 HTML)
│   ├── manifest.json
│   └── index.html
├── fast-txt/                  # 文本管理器插件 (多文件架构)
│   ├── manifest.json          # entry: "main.html", 800×540, permissions: []
│   ├── main.html             # 入口页面 (css/ 12 个 + js/ 18 个按序加载, js/vendor 独立)
│   ├── STORAGE.md            # 存储文档 (数据目录 / 隐藏文件 / 回收站规则 / IPC)
│   ├── assets/               # 备用图标源文件 (refresh.svg, refresh-pixel.svg)
│   ├── css/                  # 样式文件夹 (12个)
│   │   ├── base.css          # 全局样式 (普通字体)
│   │   ├── header.css        # 头部 (标题/版本徽章一律默认字体, 2026-10-15)
│   │   ├── footer.css        # 页脚 (普通字体)
│   │   ├── editor.css        # 编辑器 (普通字体)
│   │   ├── md-preview.css    # Markdown 浏览模式 (预览排版 + 浏览/编辑滑块)
│   │   ├── drop-zones.css    # 垃圾桶/碎纸机/清空按钮区域
│   │   └── ...               # 其他样式 (普通字体)
│   └── js/                   # 脚本文件夹 (18个, 全局脚本无模块)
│       ├── i18n.js           # 多语言核心模块 (zh/en 各 70 条)
│       ├── i18n-html.js      # 静态 HTML 翻译应用
│       ├── md-preview.js     # Markdown 浏览模式 (分块渲染/活动块编辑/模式滑块)
│       ├── vendor/
│       │   └── markdown-it.min.js  # markdown-it 14.1.0 (离线 vendor, 123KB)
│       └── ...
│   # ⚠️ 用户文件不在插件目录 → user-data/plugins/fast-txt/file/
│   #    旧的 plugins/fast-txt/file/ 迁移残留已于 2026-09-29 删除 (详见 STORAGE.md)
├── task/                      # TASK 任务清单 (2026-10-14 由 timer-manager 全量重构, 旧进度不保留)
│   ├── manifest.json          # id: task, name: TASK, entry: main.html, 400×520 (纵向矩形), permissions: [storage, notifications]
│   ├── main.html              # 入口: 共享 header + #view-main/#view-form 视图切换, css 7 个 + js 14 个按序加载
│   ├── css/                   # 7 个样式 (base/header/task-list/footer/form/overlays/toast)
│   └── js/                    # 14 个脚本 (全局脚本无模块, 与 fast-cmd 同构)
│       ├── tasks.js           # 任务模型: hundun.storage 单键 tasks, 状态计算/排序/自动命名 taskN
│       ├── render.js          # 列表/底部按钮渲染 (签名比对避免动画重放, 搬 DOM 前捕获 scrollTop)
│       ├── form.js            # 创建/编辑表单 + 切换完成/删除/清理操作流
│       ├── reminders.js       # 1s tick: 截止翻转重绘 + 提醒触发 (可见→应用内弹窗, 隐藏→Notification)
│       └── ...
│   # 数据 → hundun.storage key 'tasks' → userData/hundundesktop-data/task.json (决策43; SQLite 已否决)
├── fast-cmd/                 # 脚本管理器 (单级目录, 点击脚本即运行, 无编辑功能; 平台感知, 见决策42)
│   ├── manifest.json        # entry: "main.html", 800×540, permissions: [], platforms: ["win32","linux"]
│   ├── main.html            # 入口 (js/ 按序加载, platform.js 先于 app-state)
│   ├── css/                 # 9 个样式 (含 footer.css 刷新按钮 SVG 样式)
│   └── js/                  # 18 个脚本
│       ├── platform.js      # 平台感知 (win32=.bat .cmd .ps1 / linux=.sh / 其余不支持;
│       │                    #   过滤·新建菜单·图标·执行分发全走它, FASTCMD_PLATFORM 可覆盖)
│       ├── executor.js      # 脚本执行器 (win32: resolveScriptAbsPath 绝对路径 /
│       │                    #   wrapper+start /wait 可见控制台 + 退出码文件;
│       │                    #   linux: sh wrapper + 终端模拟器可见执行, 无终端回退后台直跑)
│       └── ...
│   # ⚠️ 用户脚本不在插件目录 → user-data/plugins/fast-cmd/file/
│   #    旧的 plugins/fast-cmd/file/ 已于 2026-10-04 迁移删除 (详见 CHANGELOG)
├── music/                     # 音乐播放器 (2026-11-09, 800×540)
│   ├── manifest.json          # id: music, name: Music, entry: main.html, permissions: [storage]
│   ├── main.html              # 入口: header + 播放器 + 音乐库/队列两个抽屉
│   ├── css/                   # 6 个样式 (base/header/player/library/queue/overlays)
│   └── js/                    # 20 个脚本 (全局脚本无模块, 与其他子程序同构)
│       ├── library.js         # 曲目扫描/分组持久化 (hundun.storage key 'music-library')
│       ├── importer.js        # 导入: pickAudio/pickFolder/scanFolder/importFile (移动语义)
│       ├── player.js          # 播放/暂停/上下曲 + sequence|shuffle
│       └── ...
│   # 曲目在磁盘 → user-data/plugins/music/file/ (队列仅内存, 关窗清空)
```

### 构建管线 (2026-09-23 修复)
```
electron-vite build
  ├── main:    src/main/index.js → out/main/index.js (rollup 打包)
  ├── preload: src/main/preload.js → out/preload/preload.js
  └── renderer: src/renderer/ → out/renderer/
         ↓
  copyMainModules() Vite 插件 (closeBundle 钩子, 2026-10-24 改为目录扫描)
  ├── src/main/*.js (除 index.js / preload.js 两个入口) → out/main/ 同名
  │     database / git-service / mirror-manager / paths / platform-support /
  │     plugin-installer / plugin-manager / plugin-preload / sound-settings ...
  └── src/shared/plugin-loader.js                      → out/main/plugin-loader.js
```

> **为什么需要 copyMainModules?**
> `externalizeDepsPlugin` 将 `node_modules` 依赖外部化, 但 rollup 也不打包 `plugin-manager.js` 等本地模块
> (因为 `plugin-manager.js` 内含动态 `require` 路径, rollup 无法静态分析)。
> 因此这些文件需要从 `src/` 复制到 `out/main/`, 由 `index.js` 在运行时 `require`。
>
> ⚠️ **必须目录扫描, 不能硬编码清单** (决策 21 的教训): 2026-10-24 新增 `git-service.js` 时漏登记,
> `npm run dev` 正常 (dev 直读 `src/`) 但 `npm run build` 后主进程启动即
> `Cannot find module './git-service'` 弹窗、窗口不出来。现在 `src/main/` 下任何非入口 `.js`
> 都会自动复制, 新增主进程模块无需改配置。
> 自检: `node scripts/check-main-build.js` (构建后校验 `out/main/*.js` 的相对 require 是否齐全)。

### 开发/打包模式路径差异
```
                开发模式 (dev)              打包模式 ( packaged )
─────────────────────────────────────────────────────────────────
appRoot        项目根目录 (../..)          exe 所在目录
userData       项目根/user-data/           便携: exe目录/user-data/  |  回退: 系统默认 (决策47)
插件安装目录    项目根/plugins/             便携: exe目录/plugins/    |  回退: <userData>/installed-plugins
preload        out/main/preload.js         out/preload/preload.js
plugin-loader  src/shared/plugin-loader.js (开发) 或 out/main/plugin-loader.js (打包后)
FastTXT 数据   userData/plugins/fast-txt/  (统一, 不写 asar)
```
> 便携/回退判定 = `isPackagedPortableMode()`（决策47）: `APPIMAGE` 环境或 exe 目录试写失败 → 回退（`npm run dev` 恒便携，行为不变）。

### 打包构建 (2026-10-15, 决策47)
```
npm run build            # electron-vite → out/ (copyMainModules)
# Linux (无需 wine):
npx electron-builder --linux AppImage deb --x64
# Windows (Linux 上需 wine10, rcedit 改 exe 资源):
npx electron-builder --win nsis --x64
# 三件套一把梭:
npm run build:setup
# 环境 (GitHub 直连超时, 必须走镜像):
export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
export ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
```
产物 → `dist/`: `HundunDesktop Setup <ver>.exe` (NSIS, oneClick=false) / `<name>-<ver>.AppImage` / `<name>_<ver>_amd64.deb`

> **AppImage 沙箱 (决策47⑥)**: `build.afterAllArtifactBuild = scripts/patch-appimage.js` 打包后自动给 AppImage 内 AppRun 补 `--no-sandbox`（Ubuntu 24.04+ AppArmor userns 限制 + AppImage 内 chrome-sandbox 无法 SUID），否则双击无反应/崩溃；运行端需系统 **libfuse2**（`sudo apt install libfuse2t64`）。菜单项 .desktop 原本就有 `--no-sandbox`，该补丁只补双击直跑 AppRun 的路径。

### 架构总览 (2026-08-28)
```
┌──────────────────────────────────────────────┐
│  主进程 (index.js)                             │
│  ├── IPC: plugin-manager:launch              │
│  ├── IPC: plugin-manager:returnToParent      │
│  ├── IPC: plugin:getTheme / themeRequestSender│
│  ├── IPC: plugin:playSound                   │
│  └── 渲染窗口 → App.vue (Vue3)               │
├──────────────────────────────────────────────┤
│  插件管理器 (plugin-manager.js)                │
│  ├── loadPlugin() — 扫描 plugins/<id>/       │
│  ├── startPlugin() — 创建 BrowserWindow      │
│  └── 每个插件: 独立进程 + plugin-preload.js   │
├──────────────────────────────────────────────┤
│  插件窗口 (独立 BrowserWindow)                │
│  ├── plugin-preload.js → window.hundun.*     │
│  ├── main.html (纯 HTML/CSS/JS)              │
│  └── PluginSDK (window.hundun.host/storage)  │
└──────────────────────────────────────────────┘
```

### 核心组件说明

#### 1. 主进程 IPC (index.js)
- **plugin-manager:launch** — 启动插件，返回 `{success, windowId}`；经 `sessionForSender(event.sender)` 会话化（插件归属发起窗口所在会话，决策45）
- **plugin-manager:returnToParent** — 插件关闭，触发 loading mask 过渡（按发送方会话的 activePluginId）
- **plugin:getTheme / themeRequestSender** — 主题查询 (路由到**归属会话**的母窗口)
- **plugin:playSound** — 音效播放 (转发到**归属会话**母窗口 → App.vue → audio.js)
- **sound:sync / sound:get-sync / sound:get** — 音效设置镜像同步/读取，变更后 `sound:settings-changed` 广播所有窗口
- **scanAll** — 扫描所有可用插件
- **mirror:open / mirror:state** — 打开镜像（已存在→聚焦返回 `exists`，否则创建 `created`）/ 查询镜像开合（决策45）
- **plugin-manager:getForeign** — 相对发送方会话"在别处运行"的插件列表（徽章/冲突拦截）
- **plugin-manager:getOccupied** — 全局被占用的插件（存在插件窗口 = 运行中，设置页状态，决策46）
- **plugin-install:uninstall** — 卸载插件（安装的删目录+registry，内置只隐藏；`removeData` 删 userdata，决策46）
- **plugins:notify-changed** → 广播 `plugins:config-changed` 给其他母窗口（排序/移除/恢复/安装后各自 refreshFromDisk，决策46）
- 生命周期出站: `plugin-started` / `plugin-closed` 由 index.js 订阅 PluginManager 事件后转发给所有母窗口（设置页实时状态，复活 preload 死监听，决策46）
- **window-minimize/maximize/close/pin/resize/start-drag** — 按 `event.sender` 反查窗口（不再硬编码 mainWindow，镜像窗口各自独立）
- 广播出站: `mirror:state-changed`（镜像开合）、`plugin-state-changed`（按会话视角的外部占用列表）、`window-role-changed`（镜像升格恢复完整权限）

#### 2. 插件管理器 (plugin-manager.js v3.0, 会话化)
- **职责**: BrowserWindow 创建、生命周期管理、**会话归属与互斥**
- **会话模型 (决策45)**: `sessions = Map<母窗口, {label, main, activePluginId, pinnedMain}>`; `pluginOwner = Map<pluginId, 归属会话>`; `primarySession` = 主会话（原进程 A，镜像升格后指向 B）; `addSession/removeSession/setPrimarySession/sessionForSender/getPluginOwner/getOccupiedPlugins/getForeignPlugins`
- **互斥不变式**: 每会话内"母窗口 XOR 其子程序窗口"恰一可见（跨会话可同屏并行）；中央 show 拦截在 `addSession` 中按会话挂载；`_hideMainForPlugin/_hideAllPluginWindows(session, except)/_recoverMainWindowIfIdle(session)` 全部会话作用域
- **归属校验**: `startPlugin()` 开头，插件已被其他会话持有 → 抛 `插件 "x" 正在另一个窗口中运行`（拦截在藏母之前）
- **插件目录**: `resolvePluginsDirs()` = 内置插件目录 + 用户安装目录（开发态两者同为 `项目根/plugins`）
- **startPlugin()**: 创建窗口 + 加载 entry + 显示 loading mask
- **launchPluginWithTransition()**: 关闭当前插件 → loading mask → 启动新插件
- **getAllScannedPlugins()**: 扫描 plugins/ 目录获取全部插件信息
- **setAlwaysOnTop()**: 设置插件窗口置顶状态
- **窗口互斥 (2026-10-03, 2026-10-14 会话化)**: `hasVisiblePluginWindow(session)` / `getVisiblePluginWindows(session)` 判定可见性；`_hideMainForPlugin(session)` 先藏母再显子；`_hideAllPluginWindows(session, except)` 保证单子程序；`_recoverMainWindowIfIdle(session)` 插件消失后恢复母程序；主窗口 `show` 事件中央拦截（每会话）

#### 2.1 镜像窗口管理器 (mirror-manager.js, 决策45)
- **职责**: 全局至多一个镜像窗口；镜像开合/升格/会话注销
- **依赖注入**: `{ pluginManager, createWindow, onPromoted, onStateChanged }`（index.js 注入，scripts/test-mirror.js 可直接驱动）
- **open()**: 镜像已存在 → 聚焦其会话（可见子程序优先）返回 `exists`；否则 `createWindow('mirror')` + 级联偏移 (+48,+48) 返回 `created`
- **handleWindowClosed(win)**: ① `pluginManager.removeSession(win)` 关闭该会话全部子程序窗口；② 主窗口关闭且镜像存在 → 镜像升格为主窗口（`onPromoted` → index.js 更新 mainWindow 指针 + `setPrimarySession` + 发 `window-role-changed`，镜像槽释放可再开）；③ 镜像关闭 → 释放槽位

#### 3. 插件预加载脚本 (plugin-preload.js v2.0)
- **兼容性**: 直接挂载 `window.hundun = {...}` (兼容 `contextIsolation: false`)
- **不再使用**: `contextBridge.exposeInMainWorld` (在 contextIsolation:false 下会抛错, 已移除)
- **API**: storage / messaging / window / host / permissions / sound / utils
- **window.setAlwaysOnTop()**: 设置窗口置顶
- **hundun.sound**: `getSettings()` (sendSync 读主进程镜像) / `onSettingsChanged(cb)` — 插件直放音效的音量/静音依据

#### 4. 主窗口预加载脚本 (preload.js)
- **兼容性**: 与 plugin-preload 一致直接挂载 `window.electronAPI = {...}` (2026-10-03 修复: contextBridge 在 contextIsolation:false 下抛错导致整个 preload 静默失效)
- **音效路由**: `onPlaySound(cb)` 把主进程转发的 `play-sound` 交给 App.vue → `audio.js` 单一播放器 (preload 不再自带 Audio)
- **音效设置**: `syncSoundSettings(settings)` → 主进程 `sound:sync` 镜像 (启动/保存时推送)
- **主题监听**: `ipcRenderer.on('theme:toggle')` 同步主题
- **窗口置顶**: `windowPin()` API 暴露给渲染进程

#### 4.1 音效设置主进程镜像 (sound-settings.js)
- **职责**: `sound:sync` 接收 renderer 推送并 normalize → 内存缓存 → `sound:settings-changed` 广播所有窗口; `sound:get-sync` (sendSync 供插件 preload 初始化) / `sound:get` (异步备用)
- **不持久化**: 持久化仍由 renderer localStorage 负责, 主进程只是运行期镜像

#### 5. 插件开发 SDK (plugin-sdk.js)
- **host API**: returnToParent / getTheme / onThemeChange / playSound / notify
- **window API**: minimize / maximize / close / setAlwaysOnTop / setTitle / getSize / onResize
- **storage API**: get / set / remove / clear
- **使用方式**: `<script src="path/to/plugin-sdk.js">`

#### 6. 本地插件安装器 (plugin-installer.js)
- **IPC**: `plugin-install:pick`（打开文件资源管理器选 .zip）→ `plugin-install:install`（审核 + 安装）→ `plugin-install:uninstall`（卸载，决策46）
- **审核**: manifest 必需字段、id/version 规则、entry 存在性与类型、可选字段类型（见 `docs/PLUGIN_SPEC.md` 第三章）
- **解压**: 自研 ZIP 解析（zlib.inflateRawSync），含 CRC32 校验与 zip slip / 解压炸弹防护
- **落盘**: 开发态 `项目根/plugins/<id>`，打包态 `exe目录/plugins/<id>`
- **冲突**: 内置插件 ID 不可覆盖；已安装记录 `userData/installed-plugins.json` 允许覆盖升级
- **卸载 (决策46)**: `uninstallPlugin(id, {removeData})` — registry 有记录 → 删安装目录 + 删记录（路径越界防护 + ID_RE 校验）；内置/手动放置 → **不删目录** 返回 `builtin:true`（渲染层"已移除名单"隐藏）；`removeData` → 删 `user-data/plugins/<id>/` + `Database.deleteAll(id)`（hundundesktop-data/<id>.json）
- **安装后**: 渲染进程 `pluginStore.refreshFromDisk()` + `syncShelfWithStore()` 同步各页面 + `notifyChanged()` 广播其他窗口（决策46）
- **社区入口**: `app:openExternal`（仅允许 http/https）→ 系统默认浏览器

### 插件 Manifest 规范
```json
{
  "id": "calculator",
  "name": "计算器",
  "version": "1.0.0",
  "description": "复古掌机风格计算器",
  "icon": "🔢",
  "color": "#00ff88",
  "entry": "index.html",
  "permissions": ["storage"],
  "windowSize": { "width": 400, "height": 500 }
}
```

### 插件生命周期
```
UNLOADED → LOADED → RUNNING → SUSPENDED → CLOSED
                  ↑                    │
                  └────────────────────┘
```

---

## 🚧 待完成任务

### Phase 5: 高级特性 (优先级: 低)

- [ ] 插件市场
- [ ] 用户账户系统
- [ ] 云同步
- [ ] 国际化支持
- [ ] 自动更新

---

## 🔧 技术决策

### 已确定
1. **固定窗口尺寸**: 800×540，母程序不可调整
2. **无边框窗口**: 自定义标题栏
3. **插件架构**: 动态加载，manifest.json规范
4. **音效系统**: 预加载 + 按需播放 + masterVolume 全局音量控制
5. **交互方式**: 键盘(WASD+空格) + 鼠标(点击) 双模式

### 已决策 (2026-08-21)
6. **插件沙箱方案**: Electron BrowserWindow (独立进程隔离，完整 Node.js 能力)
7. **插件通信机制**: Electron IPC (官方推荐，性能好，双向通信)
8. **数据持久化**: JSON 文件存储 (避免 SQLite 原生模块编译问题)

### 已决策 (2026-08-28)
9. **插件架构升级**: 从 Vue 动态组件 → BrowserWindow 独立进程 (每个插件独立窗口)
10. **插件加载方式**: 纯 HTML/CSS/JS (不依赖 Vue 编译)，支持 HTML-only 开发者
11. **preload 兼容性**: 直接挂载 `window.hundun` (兼容 `contextIsolation: false`)
12. **主题路由**: themeRequestSender 跟踪机制，theme:get 响应路由到正确窗口
13. **音效路由**: 插件 → plugin:playSound IPC → 主进程 → play-sound 事件 → 主窗口播放

### 已决策 (2026-09-08)
14. **多语言方案**: 轻量级 i18n 模块 (无第三方依赖)，Pinia store 响应式管理
15. **翻译文件结构**: `src/renderer/i18n/{lang}.js`，支持嵌套键和参数替换
16. **语言持久化**: localStorage 存储，自动检测浏览器语言作为默认值
17. **FastTXT 字体策略**: 仅标题保留像素字体 (Press Start 2P)，内容使用普通字体 (Noto Sans SC / Microsoft YaHei)。~~仅标题保留像素字体~~ **2026-10-15 起子程序头部一律默认字体** (`plugins/*/css/header.css` 的 `.logo-text`/`.logo-chip`、calculator `.calc-title`/`.calc-chip` 均改 `'Noto Sans SC', 'Microsoft YaHei', sans-serif`)；像素字体仅保留在子程序正文/弹窗/标签 (overlays 弹窗标题、drop-zones 标签、fast-cmd 扩展名徽章、TASK 序号/键位帽、计算器按键)
18. **FastTXT i18n**: 独立多语言模块，支持中英文切换，68 个翻译字符串
19. **音效开关实现**: 通过全局音量控制 (masterVolume)，关闭时设为0，开启时恢复原值
20. **设置页面键盘导航**: 左箭头键直接返回左侧栏，切换标签页时重置 detailIndex

### 已决策 (2026-09-23)
21. **构建管线修复**: `copyMainModules()` Vite 插件自动复制未被 rollup 打包的主进程模块 (2026-10-24 起改为扫描 `src/main/*.js`, 见构建管线一节)
22. **数据目录迁移**: FastTXT 数据从插件目录 (asar 内只读) 迁移到 `userData/plugins/` (可写)
23. **开发/打包路径分离**: `app.isPackaged` 判断运行环境，动态选择 `appRoot`/`preload`/`plugin-loader` 路径

### 已决策 (2026-09-25)
24. **音效设置单一数据源**: `src/renderer/utils/sound-settings.js` 统一 localStorage key (`hundundesktop-settings`)、默认值 (`{soundEnabled:true, volume:50}`) 与数值校验；`audio.js` 在模块加载时读取一次并应用，`Settings.vue` 复用同一读写函数
25. **插件音效音量对齐**: 主窗口 preload 转发的 `play-sound` 改为读取同一份音效设置 (替代固定 0.5)，静音开关/自定义音量对插件音效同样生效

### 已决策 (2026-09-27)
26. **本地插件安装**: 主进程自研 ZIP 解析（零第三方依赖，生产包不含 node_modules），审核通过后落盘到可写插件目录；内置插件目录保持只读
27. **插件多目录扫描**: `resolvePluginsDirs()` 返回 [内置, 用户安装] 目录数组，`PluginLoader` 按 id 去重合并，内置优先
28. **安装冲突策略**: 内置插件 ID 拒绝覆盖；经安装器装过的 ID 允许覆盖升级（`userData/installed-plugins.json` 记录）
29. **manifest 编码兼容**: 读取时自动处理 UTF-8 BOM / UTF-16 LE·BE / GBK，避免记事本另存为导致安装失败

### 已决策 (2026-09-28)
30. **弹窗字体**: `Modal.vue` 标题/按钮改用 body 普通字体 (`'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif`)，英文不再使用像素字体；像素字体 Press Start 2P 仅保留给主界面元素 (信息栏/卡带编号/页脚/加载蒙版)
31. **弹窗标题字号**: `Modal.vue` 新增 `titleSize` prop (`normal` 20px / `large` 30px)，`showModal()` 第 6 个参数控制；ADD 菜单使用 `large` 且不再显示标题下方说明小字 (`addApp.msg` 已删除)

### 已决策 (2026-09-30)
32. **FastTXT Markdown 渲染**: 选定 markdown-it (默认 `html:false` 防注入, 插件窗口 nodeIntegration:true 必须转义原始 HTML) 并 vendor 到 `js/vendor/` 离线使用；浏览模式采用 **按 token map 分块 + 活动块内嵌源码 textarea** 的 Typora 式方案 (行区间归一化保证光标任意落点可定位)；`editorContent` 仍为唯一事实源, 浏览/编辑仅是同一内容的两种视图；撤销栈改标准语义 (修差一 bug, 见 CHANGELOG 2026-09-30)

### 已决策 (2026-10-01)
33. **FastTXT Markdown 换行策略**: markdown-it 开启 `breaks: true` (GitHub 风格软换行) — 浏览模式段落内**单个换行直接渲染为 `<br>`**, 不再要求行尾两个空格；仅作用于内联渲染层, 块级 token map 不变, 分块/活动块定位零影响；行尾双空格硬换行与空行分段行为兼容保留

### 已决策 (2026-10-02)
34. **md 浏览模式滚动保持**: `renderMdPreview()` 一律在**移动 DOM 之前**捕获 `scrollTop`（构建 fragment 会把旧块搬出容器，容器搬空时 Chromium 立即把 scrollTop 钳为 0）；并以目标活动块重建前的顶边为锚点做位移补偿，保证点击块的视觉位置零位移；回归测试 `scripts/test-md-scroll.js`

### 已决策 (2026-10-03)
35. **音效设置单一真相 = 主进程镜像**: 持久化仍在 renderer localStorage（`sound-settings.js`），但保存/启动时经 `sound:sync` 推送到主进程 `src/main/sound-settings.js` 做运行期镜像，主进程以 `sound:settings-changed` 广播给所有窗口；插件经 `window.hundun.sound.getSettings()/onSettingsChanged()` 读取（sendSync 初值）。**插件直放音效必须按此设置播放，禁止硬编码音量**
36. **主窗口唯一音效播放器 = audio.js**: preload 不再自带 Audio 播放器；插件经 IPC 转发的音效由 `App.vue` 的 `onPlaySound` 接住后调用 `audio.js.playSound()`（复用 readyState 排队 / 错误恢复）。音效清单仍两份（母程序 `audio.js` / 插件 sdk `_pluginSoundMap`），后续可考虑由主进程统一下发
37. **preload 直接挂载（纠正历史偏差）**: `contextIsolation: false` 时 `contextBridge.exposeInMainWorld` 会抛错导致**整个 preload 静默失效**——主窗口 preload 改为直接 `window.electronAPI = {...}`（与 plugin-preload.js 的 `window.hundun` 一致）；preload 路径由 `resolvePreloadPath()` 候选解析（`out/preload/preload.js` 优先，兼容旧 `out/main/preload.js` 布局）

### 已决策 (2026-10-03, 窗口互斥)
38. **母程序/子程序可见性互斥不变式**: 任意时刻有且仅有一个窗口可见。~~实现三层防护:~~ **2026-10-14 决策45 起降维为"会话内不变式": 每个会话（A组/B组）内部有且仅有一个窗口可见，跨会话可同屏并行**（实现仍为下列三层防护，但均按会话作用域执行）:
   - **中央防护**: `PluginManager` 构造时给主窗口挂 `show` 监听，有可见插件窗口时立即重新隐藏（覆盖页面重载 `did-finish-load`、`ready-to-show`、`second-instance` 等一切 show 路径）
   - **顺序防护**: 一切"显子"操作前先 `_hideMainForPlugin()`（先藏母再显子）；`launchPluginWithTransition` 先 `_hideAllPluginWindows(新插件)` 再显示新插件；`returnToParent` 隐藏**所有**插件窗口后再 show 母
   - **恢复防护**: 插件窗口 `closed` / `suspendPlugin` → `_recoverMainWindowIfIdle()` 恢复母程序（含置顶状态），保证"不会两个都没了"
   - 主窗口显示入口收敛到 `maybeShowMainWindow(reason)`（index.js），有可见插件则跳过并打日志

### 已决策 (2026-10-04, FastCmd 执行链路)
39. **FastCmd 脚本执行 = 绝对路径 + wrapper + `start /wait`**: ①路径一律经 `resolveScriptAbsPath()` (`hundun.fs.getBasePath()` + 相对路径拼接), 禁止把相对路径交给 `spawn`/`stat`/`openPath`; ②启动链 `cmd /c start "" /wait cmd /c wrapper script exitfile` — `start /wait` 新开可见控制台 (`pause` 可交互、输出可见; 直接 spawn+stdio:ignore 时 pause 不阻塞), wrapper 纯 ASCII 且路径走参数 (规避中文/空格编码), 退出码用**延迟展开** `!errorlevel!` 写文件 (cmd 的 `%errorlevel%>file` 展开为空); ③外层 spawn `spawn`/`error` 事件判定真实启动成败, 退出码读文件 (外层 `start` 不传播), 非 0 弹 toast;    ④~~「编辑」必须走 edit 动词 (PowerShell `Start-Process -Verb Edit`)~~ (编辑功能已于 2026-10-12 整体移除, 见决策 41; `openInSystemEditor` 已删除)

### 已决策 (2026-10-07, FastCmd .ps1 编码守卫)
40. **.ps1 执行前 `ensurePs1Bom()` 就地补 UTF-8 BOM**: Windows PowerShell 5.1 `-File` 对无 BOM 文件按系统 ANSI(GBK) 解码, UTF-8 中文脚本乱码且引号配对被破坏 → 解析错误 ("意外的标记")。规则: 无 BOM + 含非 ASCII + 严格 UTF-8 校验通过 → 就地补 3 字节 BOM (字符不变, 保留 $PSScriptRoot/相对路径语义, 优于临时副本); 纯 ASCII / 已有 BOM / 非 UTF-8 (GBK, PS 按 ANSI 读本就正确) 不动; 写入失败 best effort 不阻断执行

### 已决策 (2026-10-12, FastCmd 交互简化)
41. **FastCmd 三化简**: ①**点击即运行** — 点击脚本卡直接 `runScript()` (结果 toast: 已启动→运行成功/退出码 N/启动失败), 不再"先选中再点击执行"两段式; 回收站条目仍两段式 (再次点击已选中项才恢复); 非脚本扩展名 (外部放入的杂项文件) 有 `isScriptFile` 守卫不执行; 键盘 Enter 同步直接运行; **双击重命名已移除** (会先触发两次点击运行, 重命名入口保留 ✎ 按钮与 M 键); ②**编辑功能移除** — `showScriptActionModal`/`editScript`/`openInSystemEditor`/`getScriptInfo` 删除, 相关 i18n 键清理; ③**单级目录** — CREATE NEW 不再有 Folder 项, `loadFilesFromDisk` 跳过目录 (根目录与回收站均只收文件), 移除 `parentPath`/`isFolderMode`/面包屑导航/文件夹删除链路, 路径一律 `file.name`; 底部 📁 按钮保留 (语义="在文件管理器中打开")

### 已决策 (2026-10-13, FastCmd 平台感知)
42. **FastCmd 打开前系统状态检查 + 按平台过滤脚本**: 两层防护 — ①**主进程打开前拦截**: `manifest.platforms` (如 `["win32","linux"]`, 缺失=不限制) 经 `src/main/platform-support.js checkPlatformSupport()` 在 `startPlugin()` 创建窗口**之前**校验, 不支持则抛友好错误 → `launchPluginWithTransition` 返回 `{success:false}` → 母程序弹提示 (拦截发生在藏母之前, 母程序保持可见); 安装器同步校验字段格式; ②**插件内平台感知** `js/platform.js`: win32 收 .bat .cmd .ps1 / linux 收 .sh / 其余系统不支持 (列表·回收站·拖拽·新建菜单·图标全部经 `isScriptFile`/`FastCmdPlatform` 过滤, **不支持的脚本文件不显示**, 默认脚本与 CREATE NEW 菜单按平台动态生成, 不支持系统显示「当前系统不受支持」空态且无底部按钮); ③**Linux 真实执行 .sh**: `executeScript` 按平台分发 — 每次运行生成独立 POSIX sh wrapper (路径内联 + cd 脚本目录 + 有执行位尊重 shebang), 优先探测 10 种终端模拟器开可见窗口并轮询退出码文件 (对应 Windows 可见控制台), 无终端/终端失败回退后台直跑取子进程退出码; Windows 分支链路不变; 测试经 `FASTCMD_PLATFORM` 环境变量覆盖平台 (Linux 上回归 Windows 链路)

### 已决策 (2026-10-14, TASK 子程序)
43. **TASK 持久化 = hundun.storage JSON, SQLite 审核否决**: ①`package.json build.files` 排除 `node_modules` → better-sqlite3 等原生模块无法随包分发; ②决策8 已明确规避原生模块编译 (electron-rebuild/ABI, build:win --universal 尤甚); ③插件层只有 storage/fs 两条数据通道, 接 SQLite 需新增主进程依赖 + IPC, 违背零第三方依赖原则 (自研 ZIP 解析、零依赖 platform-support 同源); ④个人任务清单 (百行级、单进程写入) 下 JSON 全量写 + tmp/rename 原子落盘 + 100ms 防抖 + 退出 flush 已覆盖 SQLite 收益且可人工查看。实现: 单键 `tasks` = `{version, tasks:[...]}`; localStorage `task-data` 仅作 storage API 不可用时的兜底镜像; **`__PLUGIN_ID__` 注入竞态兜底** — plugin-manager 在 did-finish-load 才注入 (晚于 DOMContentLoaded), init 首行从入口路径 `/plugins/<id>/` 解析同值, 避免 storage 写到 null.json

### 已决策 (2026-10-14, TASK 状态/排序/提醒语义)
44. **TASK 状态为计算值 + 固定排序 + 提醒防重放**: ①状态不落库: `completed ? 已完成 : (deadline != null && now >= deadline ? 已过期 : 未完成)`, 1s tick 按状态签名 (`id:status`) 比对决定是否重绘 (签名不变不重建 DOM, 避免卡片入场动画每秒重放); ②排序: **未完成 (有截止按截止升序, 无截止排未完成末尾, 同组 createdAt 升序) > 已过期 (deadline 降序, 最近过期在前) > 已完成 (completedAt 降序)**; ③提醒: 每任务 `fired[]` 持久化已触发记录防重启重弹; 到点后 ≤2min 窗口内触发 — **窗口可见→应用内弹窗 + bengbeng 音效, 隐藏→HTML5 Notification 系统通知** (多条排队逐个弹); 超窗视为"应用未运行时错过"静默补记; 已完成任务的提醒直接抑制; ④提醒方式字段仅在提醒时间非空时可填 (默认"弹窗提醒", 其他方式待补充)

### 已决策 (2026-10-14, 镜像模式)
45. **镜像模式 = 会话化母子架构**: 母程序底部新增「镜像模式」按钮，开启与原进程 A 并行的镜像窗口 B（**同一 Electron 应用内第二个母窗口，独立渲染进程，共用主进程协调**）。①**可见性**: 会话内互斥、A/B 可同屏 — 决策38 的"全局单窗口可见"降维为"每会话单窗口可见"，A组(A母 XOR A子)/B组(B母 XOR B子)各自成立；②**归属**: 同一子程序同时只归属一个会话（`pluginOwner`），A 运行的 a 则 B 启动 a 被 `startPlugin()` 拒绝（拦截在藏母前，错误弹窗「插件 x 正在另一个窗口中运行」），插件音效/主题查询路由到归属会话母窗口；③**单镜像**: `MirrorManager.open()` 已存在则聚焦返回 `exists`；④**镜像权限**: B 仅允许运行子程序 — `+ / ⚙ / 🪞 / 主题开关`保留但变灰，按钮群右侧提示「当前程序为镜像程序 不能修改配置」（配置经 localStorage/IPC 跨窗口共享，禁改避免污染 A）；⑤**关闭语义**: 关 B → 其会话子程序一并关闭（`removeSession`）；关 A → **B 升格为主窗口**（`onPromoted` 更新指针+主会话+发 `window-role-changed`，B 恢复完整权限，镜像槽释放可再开）；最后一个母窗口关闭才退出应用；⑥**推送**: `plugin-state-changed`（按会话视角的外部占用列表 → 卡带「运行中」徽章+冲突早拦截）、`mirror:state-changed`（🪞按钮高亮）、`window-role-changed`；⑦窗口控制 IPC 一律按 `event.sender` 反查窗口；⑧渲染层角色 = `--hundun-window=<label>` 注入 `window.nodeInfo.windowRole`；⑨**持久化**: 镜像为纯运行期状态，不落盘。测试 `scripts/test-mirror.js` 61/61

### 已决策 (2026-10-14, 设置·插件页管理)
46. **设置·插件页 = 实时状态 + 排序 + 移除**: ①**实时状态** — 修复"永远空闲"（store.state 从未更新）: 状态语义 = 全局 occupied（存在插件窗口，含镜像另一窗口/returnToParent 隐藏窗口）；主进程 `plugin-manager:getOccupied` 初始拉取 + index.js 订阅 PluginManager `plugin-started/closed` 事件转发所有母窗口（复活 preload 死监听）；②**排序** — 卡片左侧拖拽柄 ⣿ HTML5 拖拽（目标上/下半区 = 前/后插入）+ 键盘 `Ctrl+↑/↓`（仅插件页）；`hundundesktop-plugins` **数组顺序即显示顺序**（`loadFromStorage` 按保存顺序重排，新插件追加尾部），`movePlugin` 后 `saveToStorage`；货架体现 = App.vue `watch(插件id序列)` → `syncShelfWithStore()`（同时兜删除/恢复/安装，并在插槽卡带已从 store 消失时清幽灵插槽）；③**移除** — 右侧 ✕ / `Delete/Backspace`；**运行中拦截**（occupied 命中弹提示）；确认弹窗三选一 `[保留数据] [删除数据] [取消]`；主进程 `uninstallPlugin`: registry 有记录 → 删安装目录+记录（ID_RE + 越界防护），**内置/手动放置 → 不删目录只隐藏**；`removeData` → 删 `user-data/plugins/<id>/` + `Database.deleteAll`；**配置汇总核心 = 已移除名单** `hundundesktop-plugins-removed`（记 `{id,name,icon,version,removedAt}`），`init/scanDiskPlugins` 合并时过滤 — 挡 DEFAULT_PLUGINS/磁盘扫描回灌；`trackRemoved=false` 用于目录已删的安装插件（不进名单，重装 zip 即回，重装成功自动 `clearRemovedId`）；④**已移除+恢复** — 插件页底部折叠区，恢复 = 清名单 + `refreshFromDisk`（文件已删则弹"需重新安装"）；⑤**跨窗口** — 排序/移除/恢复/安装后 `plugins:notify-changed` → 主进程向其他母窗口广播 `plugins:config-changed` → 各窗 `refreshFromDisk()`（localStorage 同源共享，内存 store 需 reload；修掉镜像模式下 A 装/删 B 不同步的缺口）。已知取舍: 插件自身 localStorage 键（*-theme/locale）无法按插件定位清理。测试 `scripts/test-plugin-uninstall.js` 22/22

### 已决策 (2026-10-15, 跨平台打包)
47. **打包三件套 + 安装位置自适应可写根回退**: ①**架构修复 (阻断点)** — 打包态原一律 `exe目录/user-data`，装到 Program Files / /opt / AppImage 只读挂载时启动即写失败；`src/main/paths.js` 新增 `isPackagedPortableMode()`（`app.isPackaged` 才探测：`APPIMAGE` 环境 → 回退模式；否则 `canWriteDir(exe目录)` mkdir+探针文件试写）+ `resolveUserDataDir()`（便携模式 = `<可写根>/user-data` 现行为不变；回退模式 = `app.getPath('userData')` 默认值，**取值在 `app.setPath` 之前**）+ `resolveInstallPluginsDir()` 回退到 `<userData>/installed-plugins`（**不能用 `<userData>/plugins`** — 与插件数据目录 `<userData>/plugins/<id>/file` 同名，卸载删数据会误删代码）；`index.js` 顶部改为 `resolveUserDataDir()` 单点决策 + 回退模式启动日志 + gpu-cache 建目录 try/catch；**开发态恒便携 → `npm run dev` 行为零变化**；②**图标** — 零依赖 `scripts/gen-icon.js`（手写 PNG/ICO 编码器 + 像素掌机图案；**2026-10-15 起该像素图标已被决策48 插画 logo 取代，`npm run gen-icon` 勿再跑**）产出 `src/renderer/public/icon.png`（vite publicDir 拷入 `out/renderer/`，`createWindow` icon 指向修正为 `../renderer/icon.png`，原路径 `../renderer/assets/icon.png` 根本不存在）+ `src/renderer/assets/icon.ico`（win.icon）；③**package.json** — `build.files` 保持白名单 `out/plugins/sounds` 且 `!node_modules`（零原生模块，无需 electron-rebuild/wine 以外工具链）；补 `homepage`（fpm/deb 必填，缺失直接报错）、`linux` target `["AppImage","deb"]` + icon/category/description/maintainer/executableName `hundundesktop`、`deb.packageName`、`nsis.artifactName`；脚本 `build:win` 改 `--win nsis --x64`（原 `--universal` 无意义且更重）、新增 `build:setup` 一次出三件套；④**构建环境**（Linux 出 win 包）— NSIS 的 rcedit 改 exe 图标/版本在 Linux 必须 wine（`winPackager` 走 `execWine`），装 `wine64` + `wineboot --init`；apt 官方/TUNA 源被网关 403 → 源切 `https://mirrors.aliyun.com/ubuntu/`；`ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/` + `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`（GitHub 直连超时是昨天断点）；⑤**产物**（均验证）— `HundunDesktop Setup 1.0.0.exe` 76.7MB（Nullsoft + 内嵌 productName + exe 版本资源/图标）、`HundunDesktop-1.0.0.AppImage` 104.5MB（`--appimage-help` 正常）、`hundundesktop_1.0.0_amd64.deb` 72.7MB（control Depends/Homepage 正确）；打包版冒烟：便携模式 user-data 正确落在 exe 旁；⑥**AppImage 双击沙箱修复 + libfuse2 依赖** — ①双击 `.AppImage` 静默无反应 = 系统只有 fuse3，AppImage type2 runtime 需 **libfuse2**（装 `libfuse2t64`）；②装完后仍崩 = Ubuntu 24.04+ `kernel.apparmor_restrict_unprivileged_userns=1` 禁用未配置的 user namespace，而 AppImage 只读挂载中 `chrome-sandbox` 无法 root+4755（SUID），Electron 报 `No usable sandbox!` FATAL — **`app.commandLine.appendSwitch('no-sandbox')` 无效**（JS 在沙箱初始化之后才执行，实测主进程代码根本没跑）；`ELECTRON_DISABLE_SANDBOX=1` 有效但双击无法注入；electron-builder 只把 `--no-sandbox` 写进 `.desktop` 的 Exec，而**双击 .AppImage 是 runtime 直接跑 AppRun（无参），不走该 Exec**；③修法 = `scripts/patch-appimage.js`（`build.afterAllArtifactBuild` 钩子，幂等）：解包 → AppRun 两处 `exec "$BIN"` 补 `--no-sandbox` → electron-builder 缓存版 `mksquashfs -comp gzip -b 131072` 重打包 → 用 `--appimage-offset` 切出原 runtime 拼接写回（deb 无需此补丁，postinst `chmod 4755` + root 属主 SUID 正常）

### 已决策 (2026-10-15, 应用 Logo)
48. **应用 Logo = 桌面插画抠图三件套**: 源图 `~/桌面/一五馄饨设计与技术问答.png` (烧录棋盘假透明底 + 水印) → **只保留馄饨主体, 其余透明**。①**抠图判据 = 自四边 flood fill「接近棋盘白 (254,254,254)/灰 (234,235,237), 容差40」** — 必须靠**连通性**而非纯色键控: 奶白内芯与背景隔着实心朱红描边, 连不到四边就不会被误抠 (纯色键控会把奶白当白底, 已验证否决); ②**保留最大连通域** 剔除「豆包AI生成」水印与杂点; ③**去灰边** = 迭代剔除「紧邻背景且亮 (lum>180) 低饱和 (sat<45)」过渡像素 (实心描边即止), 体内孔洞质检必须为 0; ④**缩放** = 主体 bbox+48px 留白取方形 → LANCZOS (`reducing_gap=3.0` 抑振铃), 透明区 RGB 预填描边朱红 (211,33,47) 防泛白。**产出**: `src/renderer/assets/logo-512.png` (透明源图留档) / `src/renderer/public/icon.png` (256, 窗口图标 + vite publicDir + Linux 构建) / `src/renderer/assets/icon.ico` (256 PNG-in-ICO, NSIS)。**⚠️ `npm run gen-icon` 会覆盖新 logo** — `scripts/gen-icon.js` 的「像素掌机图标」为同日占位方案, 已被本决策取代 (脚本头已加警告)

### 已决策 (2026-10-16, 全面改名)
49. **改名 Hundun Lite → HundunDesktop (全库, 文档+程序+打包)**: ①**显示名** — UI 大写标题 (页脚 / 设置·关于页 / i18n `app.title`) `HUNDUN LITE` → `HUNDUN DESKTOP`；正文/标题/作者/描述 `Hundun Lite` → `HundunDesktop` (`index.html` `<title>`、manifest author ×4、默认插件 author ×4、各文件头注释、start.sh)；②**打包标识 (package.json)** — `name: hundundesktop`、`appId: com.hundun.desktop`、`productName`/`shortcutName: HundunDesktop`、`linux.executableName` 与 `deb.packageName: hundundesktop`、maintainer/author/description 同步 → 产物变为 `HundunDesktop Setup 1.0.0.exe` / `HundunDesktop-1.0.0.AppImage` / `hundundesktop_1.0.0_amd64.deb` (**deb 包名变化, 旧 hundun-lite 包不会被自动升级覆盖, 需手动卸载**)；③**运行期数据键 (改名不迁移, 开发期拍板)** — localStorage `hundundesktop-settings` / `hundundesktop-theme` / `hundundesktop-locale` / `hundundesktop-plugins` / `hundundesktop-plugins-removed` + 数据目录 `hundundesktop-data/` (database.js)，插件侧 fast-txt/fast-cmd/task 的 i18n 读 `hundundesktop-locale` 同步；**旧键/旧目录直接丢弃, 不写迁移代码** (本地遗留 `user-data/huntun-lite-data/` 不再被读取)；④**连带改名** — `huntun-lite-prototype.html` → `hundundesktop-prototype.html`、`.opencode/skill/hundun-lite-packaging/` → `hundundesktop-packaging/` (SKILL name/description 同步)、临时目录前缀 `hundundesktop-install-` / `hundundesktop-appimage-`、调试句柄 `__hundunAudio`、删除误操作残留文件 `et --hard HEAD~1`；⑤**刻意保留 (不在改名范围)** — `window.hundun.*` 插件 API 命名空间 / `--hundun-window` 参数 / `hundun-notification` CSS 类 (插件兼容面, 本就不含 lite)、git remote `chaos-lite.git`、`user-data/` 下用户数据；⑥CHANGELOG 历史条目内旧名一并回溯改写 (历史记录以本决策为准)

### 已决策 (2026-10-21, Linux 图标集)
50. **`linux.icon` 必须指向「图标集目录」而非单个 PNG (修 deb/AppImage 安装后无图标)**: ①**症状** — deb 安装后应用菜单无图标 (显示通用图标), 原因是 `usr/share/icons/hicolor/0x0/apps/hundundesktop.png` 的**尺寸目录是 0x0**; ②**根因** — electron-builder 的 `FpmTarget` 用 `icon.size` 拼 hicolor 目录名 (`hicolor/${size}x${size}/apps/`), 而 `linux.icon` 指向**单个 PNG** 时 app-builder 的 `icon --format set` **无法从单文件解析尺寸 → 返回 `size: 0`** (只有**目录**输入才能从 `<size>x<size>.png` 文件名解析出尺寸; 已用 `node_modules/app-builder-bin/linux/x64/app-builder icon --format set --input <png>` 实测复现, 换任何 PNG 都是 0); ③**修法** — 新增 `build/icons/` 图标集目录 (16/24/32/48/64/128/256/512 各一份 `<size>x<size>.png`), `build.linux.icon` 改指 `"build/icons"` → app-builder 返回 8 个带正确 size 的图标 → deb 装到 `hicolor/16x16 … hicolor/512x512/apps/hundundesktop.png`, AppImage 内嵌同名目录结构 (两者共用 `LinuxTargetHelper.icons`, 一处修两个产物); ④**图标生成** — `scripts/gen-linux-icons.py` (Pillow, LANCZOS + `reducing_gap=3.0`, 源图 `src/renderer/assets/logo-512.png`) 产出图标集并同步刷新 `src/renderer/public/icon.png` (256, 窗口图标/vite publicDir), `npm run gen-icons` 触发; **产物已入库** (构建不依赖 Pillow, 仅换 logo 时需重跑); ⑤**注意** — `npm run gen-icon` (旧像素掌机脚本) 仍会覆盖 `src/renderer/public/icon.png` 与 `icon.ico`, **不要跑** (决策48 已取代它); `icon.ico` (NSIS) 与 `logo-512.png` 不受本次影响

### 已决策 (2026-10-21, 圆角外不留绘制)
51. **母程序圆角外必须「什么都没有」: 外阴影改内阴影**: ①**症状** — 窗口四角 (圆角缺口 notch) 有一层半透明灰边; ②**根因** — `.console` 的 `box-shadow: 0 10px 40px rgba(0,0,0,0.5)` 是**外阴影**, 按圆角矩形 alpha 遮罩绘制, 必然溢出到缺口内 (实测缺口 alpha 9→35), 叠浅色桌面即成灰晕; ③**修法** — 改用**内阴影** `--console-shadow` (深色 `inset 0 2px 14px rgba(0,0,0,.45), inset 0 -2px 10px rgba(0,0,0,.35)` / 浅色减淡 `.16/.12`, 定义在 `:root` 与 `.light-mode`), 轮廓外零绘制; 另给 `BrowserWindow` 补 `backgroundColor: '#00000000'` (显式全透明, 防 Windows 平台透明窗口残留灰底); ④**验证方法 (可复用)** — Electron `capturePage` 抓真实渲染层 (加载 `out/renderer/index.html` + 桩 preload 提供 `window.electronAPI`) 后按像素读 alpha, 对比修复前后: 缺口 alpha 9/13/21/30/35 → **0**; ⑤**注意** — `.console` 因 `@media (max-width: 840px)` 规则 (`width:100%; height:100vh`) 恰好等于 820×580 窗口, 即「机身 = 窗口, 圆角 = 窗口角」, 这是既有设计, 本决策不改动尺寸布局

### 已决策 (2026-10-21, 窗口最小化按钮)
52. **母程序 + 全部子程序统一「📌 置顶 · — 最小化 · ✕ 关闭」按钮组 (最小化在 ✕ 左侧)**: ①**UI** — 母程序 `.header-buttons` (flex, gap 8px) 顺序 = pin / min / close; 子程序头部按钮为绝对定位, 统一 **✕ right:12px / — right:48px / 📌 right:84px** (fast-txt 两个头部: 主视图 `#minBtn` + 编辑器视图 `#editorMinBtn`); 最小化图标 = **CSS 伪元素横线** (`::before` + `width:0.72em; height:2px; border-radius:1px; background:currentColor`), 按钮本身为空内容; 早期试过 `▁`(U+2581, 墨迹偏下) 与 em dash `—`(U+2014, 12px 下约 12px 宽、显得过宽), 均已弃用 —— 伪元素可精确控制宽度 (0.72em ≈ 8.6px, 与 ✕ 字形相当) 且严格居中; 按钮字号仍与 ✕ 一致 (`font-size:12px; font-weight:bold`) 使横线随字号缩放, hover 转 `--accent-tertiary` 以区别于 ✕ 的 `--accent-secondary`; 母程序新增 i18n `app.minimize`, 子程序新增 `header.minimize` (zh/en) ②**语义 (会话内互斥, 决策38/45)** — 子程序最小化后 `isVisible()` 为 false → 该会话将无可见窗口, 故 **母程序自动恢复显示**; 子程序从任务栏恢复时母程序被再次隐藏 (插件窗口 `restore`/`show` 监听 → `_hideMainForPlugin`); `getVisiblePluginWindows()` 排除已最小化插件 ③**关键坑: `isVisible()` 有状态延迟** — `minimize()` 之后 Electron 的 `isVisible()` 仍可能短暂返回 true, 若直接用它判定会导致母程序恢复被跳过 → 引入自有标记 `pluginMinimized` (Map) 做判定, 在 `minimizePlugin` 置位、在插件窗口 `restore`/`show` 与 `closed` 时清除; `startPlugin()` 已运行分支需先 `restore()` (`show()` 不会解除最小化) ④**IPC 归位** — `plugin:close` / `plugin:minimize` / `plugin:maximize` 从 `index.js` 移入 `PluginManager._registerIPC()` (与其它插件 IPC 同源, 测试脚本可直接 `new PluginManager()` 复用, 避免重复注册) ⑤**健壮性** — fast-cmd / fast-txt 的窗口按钮绑定从 `init()` 末尾**提前到最前**: 原先若异步 fs 初始化失败 (如 `fasttxt:mkdir` 无处理器), 按钮监听器永不挂上 → 按钮完全失效 ⑥**测试** — `scripts/test-window-lifecycle.js` J 段 (真实点击四个子程序 `#minBtn` → 断言已最小化 + 母程序恢复可见 + 恢复后母程序再隐藏 + 互斥不变式 + 母程序按钮静态断言) → **61/61**

### 已决策 (2026-10-21, 设置·关于页改版)
53. **设置·关于页改版 (logo + 版本 + 检查更新 + 关于作者)**: ①**logo** — 原来的 🎮 emoji 换成应用实际使用的插画 logo (`src/renderer/assets/logo-512.png`, 与窗口图标/NSIS 图标同源, 决策48), 放在标题左侧 (`<img class="about-logo">`, Vite 资源 import); 原来硬编码的 `v1.0.0-alpha` 文本删除 (版本号早已与实际不符)。**明暗适配** — logo 主体是奶白 + 朱红描边: 深色底清晰, 浅色底 (卡片 #FFFEFB / 背景 #FFF3D6) 几乎同色 → `.light-mode .about-logo` 加 `filter: brightness(0.72) saturate(1.6) contrast(1.05)` + 淡阴影, 把奶白压成米灰、描边更艳 (素材仍用同一张 logo, 不新增图) ②**版本号** — 移到信息行**最上方** (在「技术栈」之上), 取值走主进程 `window.electronAPI.getAppVersion()` → `app.getVersion()`, 显示为 `v1.0.0`, **不再硬编码** ③**检查更新按钮** — 位于版本行**最右侧** (`margin-left:auto`), 功能暂未实现 → 点击弹「开发中」提示弹窗 (复用 Settings 现有 Modal + `showModal()`); 图标用 `↻` (U+21BB, 纯文本符号; `🔄` 在部分环境缺字形渲染成豆腐块) ④**措辞** — 「平台」→「系统」(并把 `win32` 映射为可读名 Windows/macOS/Linux), 「引擎」→「技术栈」(值显示实际主版本 `Electron 28 + Vue 3`, 从 `nodeInfo.versions.electron` 取) ⑤**关于作者板块** — 同页新增: 头像 + 名字「芜柒」+ 签名「音乐区最失败的程序员」+ 三个主页链接 (Gitee/GitHub/Bilibili), 点击走 `window.electronAPI.openExternal()` (主进程只允许 http/https); **头像从 `~/桌面/` 移入项目** `src/renderer/assets/author-avatar.jpg` (原件) + `author-avatar.png` (**仅圆形裁剪, 不抠背景** —— 用户明确要求保留原图白底, 用 Pillow 居中正方形裁剪 + 椭圆 alpha 遮罩 256px) ⑥**键盘可达** — 关于页原本 `detailItemCount = 0` (右栏进不去), 现改为 4 (检查更新 + 3 个链接), `executeDetailAction()` 补 case 4 → 键盘 ↑↓/Enter 可操作 ⑦**i18n** — `settings.engine`/`settings.platform` 删除, 新增 `stack`/`system`/`checkUpdate`/`updateTitle`/`updateMsg`/`author` (zh/en)

### 已决策 (2026-10-23, 四主题系统)

54. **四主题系统 (dark/light/neon/gameboy) + 主题实时同步修复**: ①**主题模型** — theme store 从二值扩为四值 (`dark` 默认 | `light` 米黄纸+中国红 | `neon` 赛博霓虹: 深紫夜幕 #150926 + 品红 #ff2ec4 / 青 #00f0ff 双色霓虹 + 机身渐变 + 卡带发光 + 径向光晕 | `gameboy` 经典绿: 初代 DMG 四阶绿 #0f380f/#306230/#8bac0f/#9bbc0f + 点阵网点纹理 + 硬边框像素风卡带); body class 映射 `light-mode`/`neon-mode`/`gameboy-mode` (dark 走 :root 默认块), CSS 变量契约不变 (26 变量全组件消费, 换肤 = 变量块 + 少量专属效果选择器) ②**设置页** — 主题 Tab 二卡 → 四卡 (2×2 grid), 预览卡含 neon/gameboy 配色, 键盘导航 `detailItemCount` case 1 改 4, Enter 按 `['dark','light','neon','gameboy'][detailIndex]` 取主题 ③**isDarkMode 兼容语义** — `dark/neon` = 暗基底 (顶部拨动开关拨暗侧), `toggleTheme` 始终在暗/亮基底间切换, 精确主题只从设置页四卡选 ④**子程序适配** — fast-txt/fast-cmd/task 的 theme-sync.js `applyTheme` 兼容 boolean(旧) 与主题名字符串(新), calculator 同步; 各插件 base.css + calculator 内联样式补 `.neon-mode`/`.gameboy-mode` 变量块; 插件本地拨动开关语义不变 (本地切换过则忽略母程序主题广播, localStorage `fasttxt/fastcmd/task-theme` 只存 dark/light) ⑤**修复 theme-changed 事件无发送方 bug** — 原先运行中切主题不会同步到已打开的子程序; 现在 theme store `setTheme` → `ipc send('theme:changed')` → 主进程校验发送方为母窗口后转发 `theme-changed` 给全部运行中的插件窗口 (插件不可反向驱动全局主题); `theme:get-response` 应答从二值改为真实主题名 ⑥**决策51 合规** — neon 机身效果只用渐变/内阴影/机身内部发光, 圆角外零绘制

### 已决策 (2026-10-23, 官方样式体系 + 掌机实装)

55. **官方样式体系 + 母子主题解耦 (取代决策54 的四主题方案, neon/gameboy 产出不保留)**: ①**主题注册表** — theme store 引入 `THEME_REGISTRY` (`id/official/base/labelKey`), 官方样式 = `hun-tun-black` 馄饨黑 (原 dark, 视觉不变) / `hun-tun-yellow` 馄饨黄 (原 light, 视觉不变), 非官方主题 = `handheld` 掌机实装; 旧主题名迁移 (`dark→hun-tun-black` / `light→hun-tun-yellow` / `neon|gameboy→hun-tun-black`) ②**设置页规则** — 官方/非官方分区展示, 官方卡带「官方」徽标; **非官方主题激活时隐藏馄饨黑/黄两张卡**, 改为显示「恢复官方样式」虚线入口卡 (点击回 hun-tun-black); 键盘导航按可见卡片序列动态伸缩 (`themeDetailActions`) ③**拨动开关语义** — `toggleTheme` 永远在官方馄饨黑/馄饨黄间切换; `isDarkMode` = 基底语义 ④**母子彻底解耦** — 撤销决策54⑤ 的主题实时广播链 (store 不再 send `theme:changed`, 主进程删转发 handler); 子程序启动时经 `theme:get-request/response` **只继承官方基底** (`hun-tun-black→dark` / `hun-tun-yellow→light`), 运行中不同步; 子程序主题由插件单独开发 (本地拨动开关/自行开发主题), `host.onThemeChange` API 保留但当前无发送方 ⑤**掌机实装主题 (非官方, 开创性要求)** — 概念「窗口不是应用, 是一台真实掌机」: 纯 CSS 全拟物零图片 (注塑塑料分层光影机身 + 顶部受光带 + 冷光/暖光渗入 + 暗角 | 呼吸电源 LED `hwLedBreath` | LCD 磷光绿点阵信息屏 | 3D 键帽按压行程: 键杆阴影 3px→0 = 按到底 | 弹簧卡带 cubic-bezier 过冲 + 贴纸标签 + 阴刻铭文 | 沉头金属螺丝 | 扬声器格栅 + 模压铭牌 | 深插槽金属导轨); **排列规则破坏**: 卡带货架整体 rotate(-1.2°), 卡带 3 周期 margin 错位打破网格; DOM/键盘导航不动, 遵守决策51 (圆角外零绘制) ⑥**架构留位** — 注册表即未来用户自定义母程序主题的挂载点 (本版不实现主题包扫描/安装) ⑦**i18n** — `settings.dark/light` 值改「馄饨黑/馄饨黄」(顶栏拨动开关), 新增 `hunTunBlack/hunTunYellow/handheld/officialThemes/communityThemes/officialBadge/restoreOfficial` (zh/en), 删 `neon/gameboy`

### 已决策 (2026-10-24, FastTXT 云端文档库) — ⚠️ 已于 2026-11-24 被决策67 收编（该功能整体移除）

56. **FastTXT 云端文档库 (git)**: ①**形态** — 底部按钮区新增 ☁ 云按钮 (刷新右侧), 打开**全屏 Cloud Link 页** (`#view-cloud`, 与 editor 同级视图, 不走弹窗); 头尾沿用子程序规范, ✕ 只回主页不退出子程序; **默认关闭** — 首次点击只显示引导, 三选项「我没有仓库, 新建一个」/「我已有云端仓库」/「暂不启用云端仓库功能」; 选 3 直接回主页且**不写任何状态** (下次点击仍从引导开始) ②**git 引擎 = 系统 git CLI** (用户拍板) — 主进程 `src/main/git-service.js` 用 `execFile` 调 git (无 shell / 参数数组 / 拒绝渲染进程传参); 未装 git 时页顶给引导 + 「重新检测」, 其余功能不受影响 ③**安全边界** — IPC 仅当 `senderPluginId(event)==='fast-txt'` 受理 (身份从 `event.sender` 反查, 沿用决策38/V3); remoteUrl 只允许 https/http/ssh, 分支名白名单, 令牌剔除空白并截断; 令牌**只出现在单次网络命令的 argv** (`https://<user>:<token>@host/...`), 不写 `.git/config`, 回传给渲染进程只有 `hasToken` 布尔; 所有 stderr 经 `sanitize()` 抹令牌; 网络命令禁交互 (`GIT_TERMINAL_PROMPT=0` + `credential.helper=`), 缺凭据立刻失败而不挂起 ④**关联语义** — 选项 1/2 同一实现 (新建或已有关联自动判定): `init` (仅新库才 `symbolic-ref HEAD`) → 写 `.gitignore` → `commit` → `fetch`; fetch 拿不到分支视为空库直接 `push`, 拿到则 `merge --allow-unrelated-histories` (两端无共同祖先) → 冲突进冲突页, 否则 `push` ⑤**同步时机 = 全手动** (用户拍板): 「立即同步」= `commit -A` → `fetch` → 必要时 `merge` → `push`; 编辑/保存完全不联网 ⑥**同步范围 = 只同步文档**: `.trash/` `.order.json` `.bookmarks.json` 写进 `.gitignore` (本地视图状态), 因此回收站不跨端同步 ⑦**冲突四策略** (用户拍板): 2.0 `auto` 让 git 合并并保留 `<<<<<<<` 标记后提交; 2.1 `cloud` 冲突文件 `checkout --theirs` (云端已删则 `rm`); 2.2 `local` `checkout --ours` **只覆盖冲突文件**, 云端其它不冲突改动照常并入 (不做 force push); 2.3 `both` 原文件留本地 + 云端内容另存 `<name> (云端).<ext>` (重名递增 `(云端2)`); 冲突清单 = `git diff --diff-filter=U`, 预览取 stage2/stage3 (`git show :2:` / `:3:`) ⑧**合并与推送分离** — 解决冲突只生成合并提交, 不自动 push; 仪表盘显示「待推送 N」, 由用户再点同步 (一次点击不产生远程副作用) ⑨**关闭/换仓库** — 关闭只置 `enabled:false`, 文档与 `.git` 历史保留 (二次确认); 换仓库走同一表单 ⑩**页面结构** — 引导 / 表单 (远程地址·分支·用户名·令牌) / 仪表盘 (LED + STATUS 六行 + ACTIONS + SYNC LOG) / 冲突页 (文件清单内部滚动 + 策略行常驻) / 忙碌遮罩; 键盘 ↑↓/WASD 选择、Enter 执行、Esc 逐层返回、表单 Tab 切换; 主题只跟随官方基底 dark/light ⑪**版本号** — 项目版本 1.0.0 → **26.2.1024** (`package.json` / `package-lock.json` / fast-txt `manifest.json`), 插件头部徽章 `v1.0` → `v26.2` ⑫**测试** — 新增 `scripts/test-fasttxt-cloud.js` (纯 Node, 本地 bare 仓库模拟远端) 覆盖首次关联 / 反向同步 / 四种冲突策略 / 忽略规则 / 令牌注入与脱敏 / 关闭, 68 项通过

57. **Music 子程序 (`plugins/music`, 800×540)**: ①**数据模型** — 磁盘是曲目事实来源 (`user-data/plugins/music/file/`, 走 `hundun.fs.readDir`), 分组归属持久化到 `hundun.storage` 单键 `music-library`, **播放队列仅内存态** (关闭子程序即清空) ②**库视图** — 全部/分组过滤, 叠加**字符级乱序模糊搜索** (`f` / `/` 唤起) ③**两个抽屉** — 音乐库 / 播放队列; 队列支持拖拽排序 ④**播放模式** — `sequence` / `shuffle` ⑤**导入 = 移动语义** — 主进程 `music:pickAudio` / `pickFolder` / `scanFolder` (递归深度 4 层, 忽略隐藏目录, 上限 2000) / `importFile` (复制到插件数据目录后**删除源文件**, 重名递增 `(2)`); 插件身份由 `event.sender` 反查 (与 `fasttxt:*` 同一套), 数据目录复用 `getFastTXTBasePath(pid)` ⑥**键盘** — WASD/方向键导航, Enter 播放/入队, Delete 移除, 空格播放暂停, Esc 关抽屉 ⑦**主题** — 只继承官方基底 dark/light (`music-theme` 本地记忆), 与决策55 一致, 运行中不同步 ⑧**合并记录** — 远端 `5f5ce5b` 与本地的 决策56 在 `src/main/index.js` / `plugin-preload.js` 冲突 (两侧各插一个 `registerXXX(pm)`, 共用 `senderPluginId` 序言被 git 对齐 → 属结构性冲突), 按「两功能并存」解: 导入补 `dialog`, 两个注册调用连排, 两个 IPC 段与 `cloud` / `music` 两个 preload API 对象并存; 验证 `build` + `check:main` (11 模块) + `test-fasttxt-cloud` 79/79 (2026-11-10) ⑨**图标** — manifest 可选 `iconSvg`（内联 SVG，`currentColor` 上色）与 `iconColor`（缺省回落 `color`），卡带 / 插槽 / 设置页 / 已移除列表有 SVG 就 `v-html`、否则回退 `icon` 文本（toast 仍用文本）；`Settings.vue` 为 scoped 样式，v-html 内容须走 `:deep()`


### 已决策 (2026-11-13, 主程序版本号规则)

59. **主程序版本号 = 「年.季度.次数」（`YYYY.Q.N`）**: ①**规则** — 一次发行对应一个版本号；`YYYY` = 发行年份（4 位），`Q` = 发行日所在自然季度（`1` = 1–3 月 / `2` = 4–6 月 / `3` = 7–9 月 / `4` = 10–12 月），`N` = 该季度内第几次发行（从 `1` 起，每发行一次 +1，换季度归零重新从 `1` 开始）。例：2026 年 Q4 首次发行 = `2026.4.1`，同季度再发 = `2026.4.2`，2027 Q1 首次 = `2027.1.1`；**只数发行次数，不按具体日期编号**，替代原「主版本.年.月日」的 `26.2.1024` 式日期版本 ②**唯一事实源** — `package.json` 的 `version`（设置 → 关于页走主进程 `app.getVersion()`，无需改代码）；改版本时同步 `package-lock.json`（顶层 + `packages[""]` 两处）、`plugins/fast-txt/manifest.json`（决策56 起跟随主程序）、FastTXT 头部徽章 `plugins/fast-txt/main.html` ③**本次迁移** — `26.2.1024` → **`2026.4.1`**（2026 Q4 第 1 次发行），徽章 `v26.2` → `v2026.4.1`；决策56 / CHANGELOG 2026-10-24 中的旧号属历史留痕，保留原样 ④**不改** — 其他内置卡带 manifest 的 `1.0.0` 是插件自身版本（PLUGIN_SPEC 语义化版本），不跟随主程序；`docs/PLUGIN_SPEC.md` 的插件版本规则不受影响 ⑤**范围** — 本规则先只在 HundunDesktop 落地，其他馄饨系列软件暂不改动（用户 2026-11-13 明确）

### 已决策 (2026-11-18, 非官方主题 · 接触印样)

61. **新增非官方主题「接触印样 / CONTACT SHEET」—— 布局级重排, 不是换色**: ①**概念** — 母程序不再"是一台机器", 而是"一张摊在灯箱上的 35mm 接触印样": 卡带货架 = 一条斜过整张纸的胶片, 每张卡带 = 一格横向画幅, 选中 = 红墨框住这一格, 插槽 = 待装帧的空位, 底栏 = 片边压字 (HUNDUN PHOTO SUPPLY · 35MM · SAFETY FILM / 片名 / CONTACT 01)。②**布局破坏点 (相对官方样式, DOM 不动)** — 内容区左右留白归零 → 胶片条整幅出血 (`.cartridge-row { min-width:100%; transform: rotate(-1.5deg) }`, 两端被窗口边缘裁掉, 视觉上"片还在外面"); 卡带 128×192 竖卡 → **162×108 横画幅** (3:2 片格比), 间距 6px 只剩片基; 信息栏由居中 24px 像素字 → 左对齐 33px 压缩体 + 蜡笔划线 + 右上角 `SHEET 01 / 35MM / ISO 400` 注记; 底部按钮行 `align-items:center` 与插槽同轴, 三个 44px 圆按钮 → **滚花旋钮** (`repeating-conic-gradient` 齿纹 + 纸面内圆) + 上方 LOAD/SET/MIRROR 铭牌; 插槽 → 斜纹占位 + 虚线裁切框 (旋转 1.2°), 空槽提示改蜡笔红小字; 机身 50px 圆角 → **18px 相纸切角** + 一圈内缩 10px、内圆角 9px 的纸边细框 (纯 border, 不再挂四角十字规短线)。③**材质细节** — `.console::before` 由 CRT 扫描线改为 **24px 细格 + 120px 粗格** 灯箱坐标纸 (z-index 0, 只压在纸上); 胶片条上下 **齿孔按 35mm 片规** (`radial-gradient` 间距 20px ≈ 4.75mm, 背光透白); 每格左下角留一道插件主色的**校色块** (`::before`, 保住插件识别度); 选中 = 画幅内侧 **2.5px 红墨描边** (`inset 0 0 0 2.5px`, 保留画幅自带 1px 墨边) + 格号转红加粗 + 画幅微提亮上浮 3px; **不要用蜡笔圆圈** —— 试过手绘椭圆 (`::after` + 不规则 `border-radius`), 粗且必然溢出画幅压到片基与邻格, 与整张图的精密线条语言也不合, 用户否决; 悬停时格名浮在片边 (`cartridge-title` 仅 hover 出现); 弹窗 = 裁好的相纸 (1px 墨线 + 8px 硬投影 + 虚线分隔), 设置页沿用同一张格纸、卡片描边收细到 1px。④**工程约定** — `base: 'dark'` **刻意为之**: 若取 light, `.console` 会落上 `.light-mode` 类, 引入官方浅色的一整套覆盖规则互相打架 (掌机实装同法); 新增主题需四处同步: `THEME_REGISTRY` (`preview` 字段供设置页选预览皮) + `themeBodyClass`/`THEME_BODY_CLASSES` (body 类增删) + i18n `settings.contactSheet` (zh/en) + `Settings.vue` 的 `.theme-preview.contact` 预览卡 (80×60 里画一条带齿孔的斜置胶片 + 红圈)。⑤**约束遵守** — 决策51 (纸边/圆角外零绘制): 纸边 3px, 所有体积感走内阴影; 键盘导航与拖拽逻辑零改动 (只换 CSS 层)。⑥**布局坑（已修）** — `.cartridge-row` 是 `.cartridge-shelf`（flex 容器）的 flex item: 只写 `min-width: 100%` 会**覆盖**基样式 `min-width: max-content`, 叠加默认 `flex-shrink: 1` 后片基被压回窗口宽度, 而画幅仍按内容宽排出 → 滚到末端"画幅悬在纸面上" (暗色片基在 #004 处断掉)。正解 = `width: max-content; min-width: 100%; flex-shrink: 0` (少卡铺满 / 多卡跟随内容); 另 `.cartridge-info-name` 需 `min-width: 0` 才能在长名字时收缩出省略号, 否则把右上角片单注记顶出纸外 ⑦**信息栏大字顶部被裁（已修, 2026-11-18）** — `.cartridge-info-name` 为做省略号带 `overflow: hidden`, 而 `line-height: 1.04` **比字形还矮**: CJK 墨迹顶出行盒就被裁平,「设」字最上一笔削掉约 1.5px。**凡是 `overflow: hidden` + 大字号 CJK 的组合都要留行盒余量** (半行距为负时字形顶/底必被裁); 正解 = `line-height: 1.22` + `padding-top: 2px`, 同时 `.cartridge-info` 的 `margin-top` 14px → 19px 让整行离头部远一点。验证手法: 同一 DOM 渲两遍, 一遍 `overflow: visible` 做对照, 逐行数红色墨迹像素, 两版 bbox 一致才算不裁 ⑧**验证** — 无头 Chromium 按 800×540 实拍主界面 / 设置页 / 弹窗三屏核对构图与对比度 (发现并修掉: 选中圈被基样式 `background` 填成灰椭圆、旋钮滚花过厚、巨字水印与旋钮打架 → 改为片单注记、遮罩被 scoped 样式压回 0.85 黑 → 选择器补 `.console` 提权)。⑨**头部看着"怪"与四角太直 (2026-11-18 用户反馈)** — ①`3px` 圆角几乎还是直角, 和里面那圈 10px 内缩的纸边框凑成"没画完的框" → 圆角提到 **18px**, 内框跟着给 9px (内圆角 ≈ 外圆角 − 内缩, 再放大 1px; 22px 时内框与纸边角脱开显得散, 已否决), `.settings-view` 同步 18px 免开关设置页时圆角跳一下。②`.console::after` 上挂的 8 道十字规短线在实际尺寸下只在角落空白处露头, 左上那道竖线正好落在「馄饨黑」标签下方, 看着像掉了个标点 → **整组撤掉**, 只留细框 (登记/裁切的语言已经由齿孔、片边压字、SHEET 注记承担)。③顶栏那条 `inset 0 -1px 0` 的实心通栏细线会跟纸边细框凑成"双层框", 让头部像被 box 住 → 改成 **两端 9% 淡出的折痕线** (1px 高的水平渐变 background), 只在中段实、两头化进纸里; 底栏那条仍保留实线 (它是片边压字的地脚)。

### 已决策 (2026-11-18, 检查更新)

62. **设置 → 关于页「检查更新」真实可用, 更新源 = GitHub Releases (预留自建服务器切换)**: ①**架构** — 新增 `src/main/update-service.js` 零依赖模块 (与 git-service 同风格): `UPDATE_FEED` 抽象 (`{ type:'github', api, page }`, 后续自建只需换成 `{ type:'custom', ... }` 并在 `ALLOWED_HOSTS` 放行域名, 渲染层与 IPC 契约不变)、URL 白名单 (必须 https 且 host ∈ `{api.github.com, github.com}`)、`AbortController` 10s 超时、版本比较走数字三段 (2026.4.10 > 2026.4.9, 非字符串比较)、按平台选资产 (win32→`.exe` / linux→`.deb` 优先退 `.AppImage` / darwin→`.dmg`, blockmap 不会被 endsWith('.exe') 误中)、全链路返回 `{ ok }` 结构不抛异常、fetchImpl 注入可单测 ②**接线** — 主进程 `ipcMain.handle('update:check', () => checkForUpdate(app.getVersion(), process.platform))`; preload (contextIsolation:false 直挂 window) 新增 `electronAPI.checkForUpdate()`; Settings.vue `checkUpdate` 由占位弹窗改异步真实逻辑: `checkingUpdate` 防重入 → 先弹「检查中」(空按钮数组, Esc 可关) → 有更新弹「🆕 发现新版本 v{latest}」带「前往下载」(openExternal 打开 Release 页) /「以后再说」双按钮 → 已最新弹「✅」→ 失败弹「⚠️」带 reason ③**i18n** — zh/en 移除 `updateTitle/updateMsg`(开发中), 新增 `updateChecking*/updateFound*/updateGoDownload/updateLater/updateLatest*/updateFail*` (占位 `{version}`/`{current}`/`{reason}` 走 i18n params) ④**测试** — `scripts/test-check-update.js` 纯 Node (无 electron 依赖) 46 项断言全过: 版本解析/比较、白名单、pickAsset (含 blockmap 不误中/deb 优先退 AppImage)、extractReleaseInfo、fetchLatestRelease 全失败路径 (url 不放行/http-N/timeout/network/bad-payload)、checkForUpdate 端到端 (同版本/远端新/本地新/当前版本非法/服务器错误) ⑤**已知** — GitHub 匿名限额 60 次/小时/IP 对检查频度足够; 本机直连 api.github.com 可能超时 (网络环境), 服务按 timeout 降级不卡死; tag 必须符合 `v?数字.数字.数字` (draft/prerelease 后缀拒绝, 旧号 v0.9.0 能解析但比较层自然判为更旧)

### 已决策 (2026-11-18, 数据目录不再随安装目录走)

63. **Windows 打包态数据固定落 `%APPDATA%\hundundesktop` —— 修「卸载/升级丢数据」(修订决策47)**: ①**问题** — 决策47 的便携判定是「exe 旁目录可写即为便携」, 而 electron-builder 默认 `perMachine:false` → per-user 装到 `%LOCALAPPDATA%\Programs\HundunDesktop` (**用户可写**) → 判为便携 → 数据落 `<安装目录>/user-data`; 而 NSIS 卸载器是 `RMDir /r $INSTDIR` (`app-builder-lib/templates/nsis/uninstaller.nsh:169`), **覆盖安装 (升级) 也会先跑旧卸载器** (`installSection.nsh:52` → `installUtil.nsh` `ExecWait ... /S /KEEP_APP_DATA --updated`) → 数据随安装目录一起被清空。wine 实测复现 (卸载 + 重新安装均清空)。②**新策略** (`paths.js`) — 抽出纯函数 `shouldUsePortableMode({isPackaged, platform, isAppImage, portableRequested, installDirWritable})`: 开发态恒便携 → 显式便携开关优先 → **win32 打包态一律 false** → AppImage false → 其余按「安装目录可写」判定。显式便携 = 启动参数 `--portable` / `--portable-mode` 或环境变量 `HUNDUN_PORTABLE=1` (用户自担卸载清空风险)。Linux deb/AppImage 行为不变 (`/opt` 归 root 不可写 → 回退 `~/.config/hundundesktop`), 卸载只删 `/opt` 与 `/usr/share/*`, `postrm` 仅 `update-alternatives --remove`。③**旧数据迁移** — `migrateLegacyUserData(targetDir, {legacyDir, log})`: 打包态非便携时首次启动把 `<exe目录>/user-data` **补齐**到新目录 (`fs.cpSync` `force:false` 不覆盖已有文件, 跳过 `Cache`/`GPUCache`/`Crashpad` 等纯缓存目录), 写标记 `.user-data-migrated-from-install-dir` 只迁一次, **原目录保留不删**。④**安装器侧救援** (`build/installer.nsh`) — 升级时跑的是**旧版卸载器**, 应用侧迁移来不及, 故用 `!macro customInit` (在 `.onInit`、install Section 之前执行) 先 `xcopy /E /I /Y /Q "$INSTDIR\user-data" "$APPDATA\${APP_PACKAGE_NAME}"` 兜住老用户; 复制失败只记日志不中断安装。注意 `customUnInstall` 插在 `RMDir` **之后** (238 行), 救不了数据; 只有 `customRemoveFiles` (145 行) 能替换那句 RMDir。⑤**验证** — `scripts/test-userdata-policy.js` 25 项断言 (策略矩阵 / 开关解析 / 迁移补齐/不覆盖/跳缓存/标记/幂等/同目录/缺目录); wine 端到端: 装旧版 → 造 `user-data` → 装新版 → **数据出现在 `%APPDATA%\hundundesktop` 且内容正确**、安装目录 `user-data` 已随旧卸载器消失 → 卸载 → `%APPDATA%` 数据幸存; 另实测打包态启动确实用 `%APPDATA%\hundundesktop` (生成 Cache/Local Storage/installed-plugins) 且启动迁移把遗留 `note.md` 补齐并写标记。⑥**注意** — 已发布 2026.4.1 及更早的 Windows 用户, 升级时必须靠新版安装器的 customInit 兜底; 升级完成前数据仍在安装目录内, 不要先手动卸载。

### 已决策 (2026-11-24, 应用默认顺序 / 镜像运行锁 / 设置落盘位置)

64. **应用默认排序 = FastTXT → Music → TASK → FastCmd → CALC**: ①原顺序来自 `fs.readdirSync` 的目录返回序（既不等于字母序也不稳定），改为显式基线 `DEFAULT_ORDER`，磁盘扫描合并结果一律按它稳定排序，未列出的用户安装插件保持相对顺序排尾部 ②老配置里 `hundundesktop-plugins` 保存的旧顺序会盖掉新默认值，故加一次性迁移键 `plugins.orderVersion`（当前 `2`）：低于当前值才重排一次并回写，此后用户拖拽排序不再被打回 ③细节见 CHANGELOG 2026-11-24。

65. **镜像「运行锁」口径修正 —— 只有可见/最小化才算真在跑**: ①子程序「返回母程序」走 `returnToParent`，实际只是 `hide()`，实例仍留在 `windows` 里（为的是秒切回去）；旧口径「windows 里存在窗口即占用」把历史上开过的每个应用都算成 occupied，镜像窗口因此把一堆应用锁成「运行中」 ②新增 `isPluginHeld()`：可见或最小化（任务栏可恢复）才算占用，`getOccupiedPlugins` / `getForeignPlugins` 统一用它 ③跨会话启动改为两档：对方真在跑 → 拒绝 + 提示；只剩隐藏实例 → `_discardHiddenInstance()` 回收后放行（先解绑再 `close()`，`closed` 回调加身份校验，避免旧窗口清理删掉接手者的新记录） ④`start`/`launch`/`returnToParent`/`suspend` 各补一次 `_broadcastPluginState()`，镜像徽章才能及时释放 ⑤13 项新测 + 61/61 回归，见 CHANGELOG。

66. **应用设置改存 `<userData>/settings.json`（不再用 localStorage）**: ①**原因** — 主题/语言/音效/插件排序原先在渲染进程 `localStorage`，实际落点是 `<userData>/Local Storage/leveldb/` 这种引擎内部格式：用户读不懂、不能单独备份、也进不了「用户数据同步」（子程序数据全是 `user-data` 下的纯 JSON）。②**结构** — `{schema, updatedAt, theme, locale, sound{soundEnabled,volume}, plugins{order,removed,orderVersion}, meta}`，与 `hundundesktop-data/<plugin-id>.json` 同级。③**单一写入方 = 主进程** — `src/main/settings-store.js`（**不 require electron**，注入 filePath 以便纯 Node 单测）负责原子写（临时文件 + rename）、键白名单（`ALLOWED_PATHS`，白名单外一律 `path-not-allowed`）、值归一化（音量钳 0~100 取整、插件顺序丢无 id/重复项）。④**三条数据安全硬约束** — (a) 文件不存在时**不创建、不写默认值**，`get` 只返回调用方给的 fallback，真正发生用户操作才落盘；(b) 解析失败把坏文件改名 `settings.json.corrupt-<时间>.json` 留存后以空数据继续，**绝不在坏文件上直接写**；(c) `schema` 比当前新时字段原样保留、schema 不降级。⑤**渲染层同步取值** — preload 在加载阶段用一次 `sendSync('settings:get-sync')` 拿整份快照挂 `window.electronAPI.settings`，之后 `get()` 全在内存，主题/语言 store 仍是**同步**初始化（首帧不闪）；写走 `invoke`（主进程校验）并广播 `settings:changed`，镜像窗口跟着换主题（决策66 起不再依赖 localStorage 同源共享）。⑥**老数据迁移 = 只补不覆盖** — 门面 `src/renderer/utils/app-settings.js` 的 `getSettingMigrating()`：`settings.json` 没有该项才读老 `localStorage` 键补写一次（theme/locale 裸字符串、sound/plugins 是 JSON、orderVersion 数字字符串，各按原格式解码），已有值优先，老键保留不删（可回滚），并写 `meta.localStorageMigratedAt` 痕迹。⑦**升级安全性** — 设置落在 `%APPDATA%\hundundesktop`（决策63），NSIS 卸载/覆盖安装只清 `$INSTDIR`，`--delete-app-data` 未接、升级还有 `isUpdated` 双保险，故 2026.4.2 → 2026.4.3 升级不会丢配置。⑧**测试** — `test-settings-store`（21，纯 Node）、`test-settings-ipc`（17，真实 preload/IPC/跨窗口广播）、`test-settings-migration`（20，夹具页 import 真实门面）。⑨**仍然用 localStorage 的地方** — 插件自身的 `localStorage`（如 `music-theme`）不动，属插件自治范围；`prototype/` 未接主进程桥，门面有内存降级。

67. **用户数据仓库同步 = 母程序能力，FastTXT 不再自带远端（收编决策56）**: ①**入口** — 底部按钮群第 4 个「仓库」（列序 `+ / 设置 / 仓库 / 插槽`），回车/点击开全屏 `SyncView.vue`（`z-index:1002` + `inset:0` + 与设置页同壳的 `border-radius:50px`）。页面按用户笔记排成**左 1/3 四动作 + 右 2/3 详情**：右栏上栏是扁的令牌输入（存/清），下栏是已关联信息 + 已装子程序勾选清单（不支持同步的置灰标「未声明同步」），底部结果条 + footer 的 git 版本 LED 与 ESC 提示。②**仓库根 = `userData` 本身** — 原地 `git init`，不做副本不搬目录：归档位置永远是真实数据位置，不存在「两份数据谁是准的」。③**白名单而非黑名单** — `.gitignore` 先 `*` 排除一切，再逐级 `!` 包含 `settings.json` / `hundundesktop-data/*.json` / 用户勾选插件目录；`Cache`、`Local Storage(leveldb)`、未勾选插件、`sync/token.bin`、`sync/config.json`、`.git/config` 全不进库（`git ls-tree` 逐项验过）。④**范围由 manifest 声明** — 新增 `sync:{paths[],ignore[]}`（`docs/PLUGIN_SPEC.md` 3.5）：`paths:[]` = 只同步 JSON 不传文件（task），`paths:["file/"]` = 文件目录也进库（fast-txt/fast-cmd/music），不写该字段 = 不可同步；越界路径（`..`）拒绝。**（2026-11-30 修订：Music 原为 `paths:[]`，因用户反馈音频未上传云端，改为 `paths:["file/"]`，音频随元数据一起同步）**⑤**两种接入** — Gitee 代建（`POST /user/repos` `auto_init:false`，名字被占试 `-2`…`-5`）与已有仓库（拉取合并）。令牌优先 `safeStorage` 存 `sync/token.bin`，无密钥环降级明文并标 `tokenStorage:'plain'`。⑥**四个动作各自独立（取代原「一键全自动同步」）** — 左栏四个等分按钮：`pull` = 本地改动先落成提交 → `fetch` → `merge`，**不推**；`push` = `add -A` → 有暂存才 commit → `push`，**不拉**（non-fast-forward 回 `REJECTED` 让人先拉）；`overwriteLocal` = `fetch` → 打备份 tag → 合成 tree（范围内=云端、范围外=本地 HEAD）`reset --hard` → `clean -fd` 删本地范围内多余（未勾选子程序保持本地现状）；`overwriteRemote` = 提交 → 打备份 tag → 合成 tree（范围内=本地 HEAD、范围外=云端）`commit-tree` → `push --force`（未勾选子程序保持云端现状）。**两个覆盖动作三层保护**：界面要点两次（第一次「上膛」：整块转品红、图标换警告三角、5 秒不点自动撤回）→ preload 固定传 `{confirm:true}` → 主进程再校验，非 `true` 回 `NEED_CONFIRM`。执行前自动打本地备份 tag `hundun-backup-<动作>-<时间戳>` 并在结果条报出名字。⑦**不静默删东西** — 取消勾选用 `git rm --cached`（本地文件保留）并在结果里回报 `untracked`；>50MB 跳过并列入 `.gitignore`，本地文件不动。⑧**安全** — 11 个 `sync:*` IPC 全经 `isMainWindowSender` 守卫，错误统一过 `gitService.sanitize(err,{token})` 抹令牌，一律 `execFile` 无 shell。⑨**与决策56 的关系** — FastTXT 的 `fasttxt:cloud:*` 通道、`window.hundun.cloud`、`js/cloud.js`+`css/cloud.css`、`git-service.js` 里 15 个云端库专用函数全部删除（该文件 687 → 262 行，只留母程序复用的 `detectGit`/`runGit`/`readConflicts`/`buildAuthUrl`/`sanitize`/`classifyNetworkError` 等）。**老用户 `plugins/fast-txt/cloud.json` 与 `file/.git/` 保留不删也不再读取**。⑩**测试** — `test-sync-service.js` **17 项**集成（本地裸仓库当远端真跑 git）：白名单/令牌不入 `.git/config`/空改动不产生提交/远端他人提交能合并/冲突不自行丢改动/取消勾选出库但本地保留，**外加四个动作各一项**：推不拉、拉不推、拉前先把未提交改动落成提交（不丢）、本地覆盖后远端被替换且留备份 tag、云端覆盖后本地被替换而未跟踪文件保留、云端为空时覆盖本地报 `EMPTY_REMOTE` 且不动本地。

68. **镜像锁改用「停放」语义（修订决策65）—— 判定占用不许看 `isVisible()`**: ①**65 错在哪** — 65 用「窗口可见或最小化」判定占用，但 `launchPluginWithTransition` 里窗口 `new` 出来到 `show()` 之间有 ~900ms 过渡动画，这期间窗口**已创建、未显示** → 被判成"没人用" → 镜像窗口趁空档又建了一份，同一插件两个窗口、两边插槽都装着它。②**新口径 = 显式语义标记** — 新增 `parkedPlugins: Set<pluginId>`：只有「用户点了返回母程序」（`returnToParent`）或 `suspendPlugin` 才把实例标为**停放**、不算占用；其余一切状态（可见 / 最小化 / 动画中未 show）一律算在跑。`isPluginHeld()` 简化为「`windows` 里有窗口且未停放」，`getOccupiedPlugins()` 只走它。③**维护点**（漏一个就会漏锁） — 置停放：`returnToParent`（两个分支，按会话批量）、`suspendPlugin`；解除停放：`startPlugin` 复用分支、`launchPluginWithTransition` 出场、`resumePlugin`；复位：窗口 `closed`、`_discardHiddenInstance`、`removeSession`。各处置完都要补一次 `_broadcastPluginState()`。④**接管可见性** — `_discardHiddenInstance` 回收前向原会话母窗口发 `plugin-reclaimed`，渲染层 `releaseSlot()` 收回插槽；另把 foreign 列表写入统一收口到 `applyForeignIds()`，插槽里的卡带一旦出现在「别处运行」列表就自动释放（漏事件也能自愈）。⑤**测试** — `scripts/test-mirror-lock.js` 扩到 **20 项**，新增「过渡中（未 show）的实例不能被镜像抢」「接管时原会话收到 plugin-reclaimed」「接管后旧实例销毁」；`test-mirror` 61 项、`test-window-lifecycle` 61 项回归全过；真实 UI 用 CDP 驱动 dev 实测（主窗口启动 → 开镜像只显示运行中徽章 → 主窗口返回 → 镜像接管、主窗口插槽自动清空），`/json` 确认磁盘上只有一个 fast-txt 子窗口。

69. **FastTXT：文件夹改名 / Ctrl+Tab 切浏览编辑 / 首启投放快捷键指南**: ①**改名为什么没反应** — 双重拦截：`startRename` 开头 `if (file.isFolder) return`，键盘 `M` 与 ✎ 按钮分支又都写了 `!file.isFolder`。现改为文件与文件夹都能改名，只拦 `file.deleted`。②**孤儿对象坑（顺手修的老隐患）** — `loadFilesFromDisk()` 每次重建 `files` 里的对象，而 `v-for` 渲染出的卡片闭包握着**上一批对象**；`confirmRename` 改到孤儿上 → 界面看着成功、磁盘没动，刷新就"变回去"。正解：`startRename` 先按 `id` 从当前 `files` 解析 `target`，后续读写全走 `target`；`confirmRename` 开头再解析一次兜底。**凡是「DOM 卡片传对象进来再改」的地方都要按 id 重新解析一次**。③**文件夹改名的连带更新** — 目录改名后遍历 `files`，`parentPath === oldId` 的子项改写 `parentPath`/`id`；当前正处在该目录内时同步换 `currentFolderPath`。④**改名校验** — `INVALID_NAME_RE = /[\\/:*?"<>|]/` 拒绝路径分隔符与 Windows 非法字符，另拒 `.`/`..`；`api.rename` 返 `false` 不再静默（弹 `modal.renameDiskError`），i18n 补 `renameInvalid`/`renameDiskError`。⑤**Ctrl/Cmd+Tab = 浏览 ⇄ 编辑** — 只对 `.md` 生效，两处让路：`handleEditorKeydown` 开头对 Ctrl/Cmd+Tab 立即 return（否则会被当成「插入两个空格缩进」），`md-preview.js` 里 md 预览 textarea 的 keydown 开头同样直接 return；按钮补 `title="Ctrl+Tab"`。⑥**首启指南** — 新增 `js/shortcuts-guide.js`（中英正文 + `getShortcutGuide()` 按 locale 选 `快捷键操作指南.md` / `Shortcut Guide.md`），`filesystem.js` 的 `ensureShortcutGuide()` 用标记文件 `.shortcuts-guide.v1` 保证**只投一次**：用户删了、改名了、清空回收站都不会再长回来；老用户也补投一次且不覆盖同名文件。⑦**顺带修默认文件重复生成** — `createDefaultFiles()` 原来 `existing.length > 0` 会被 `.order.json` 这类隐藏文件骗过，改为只按**非隐藏文件**判断有无内容。⑧**测试** — 新增 `scripts/test-fasttxt-rename-guide.js` 15 项（mock `window.hundun.fs` 加载真实 `main.html`）：指南存在/删掉不复活/✎ 可改文件夹/子条目 id 重写/磁盘目录确实改名/`M` 可改文件夹/非法名被拒/重名被拒/`.md` 双向切换/编辑态不插缩进/非 `.md` 不变视图；`test-md-preview` 48/48 回归过。

70. **设置→主题键盘导航改两列网格语义 + README 去掉「游戏掌机」表述**: ①**问题** — 主题卡是两列网格（`1fr 1fr`），通用列表导航「↑↓ 逐个 / ← 直接回左栏」套上去会斜着跳（↓ 从右列跳到下一行左列），且 ← 永远无法行内左移。②**网格语义** — 新增纯函数 `src/renderer/utils/grid-nav.js` 的 `gridNavigate(index, count, cols, key)`：↑/↓ 整行跳（±cols，越界钳边）、→ 行内右移（最右列与奇数末尾单项不动）、← 行内左移（**最左列才退出回左侧标签栏**，保留全局返回语义）、WASD 归一化、非方向键返回 null 交给通用分支（Enter 照常执行）。凡是网格/多列布局的键盘导航都该走这套，别复用单列列表逻辑。③**激活后高亮跳卡（顺带修）** — 官方⇄非官方激活切换会改变扁平列表形状（官方卡显隐 + 恢复入口增减），原下标指到别的卡；新增 `activateTheme(action)`：应用主题后按主题 id 在新列表重新定位 `detailIndex`，模板三处 @click 与键盘 Enter 统一走它。④**README** — 标语改「复古像素风的桌面效率工具」、简介改「卡带式桌面效率应用」（保留卡带隐喻）、计算器行改「复古像素风计算器」。⑤**测试** — `scripts/test-grid-nav.js` 25 项（纯 Node `require()` ESM 纯函数，Node 22.23 支持 require(esm)），build 前台通过。

71. **可复用帮助页 = 内容注册表 + 通用组件 + 全局主机**: ①**结构** — `src/renderer/help/topics.js`（教程正文 `{zh,en}`，一篇一条）/ `src/renderer/help/art.js`（SVG 线稿示意图）/ `src/renderer/components/HelpView.vue`（与设置页同壳，`z-index:1003`）/ `src/renderer/composables/useHelp.js`（inject 全局 `openHelp`）；App.vue 顶层挂 `HelpView` 并 `provide(HELP_PROVIDE_KEY, openHelp)`。②**复用方式** — 任意组件 `const { openHelp } = useHelp()` 后 `openHelp('topic-id')` 即可，不自建覆盖层；新增教程只改 topics.js。③**图** — 步骤可配 `image`（真实截图，优先）或 `art`（线稿 key），`maxWidth` 控制每步宽度；首篇前三步是隔离 Edge + CDP 实截的 Gitee 界面（裁剪到操作区、头像打码、仓库名/令牌列表不入图），第 4 步「令牌只显示一次」无法不真生成令牌而截到，保留 `help/art.js` 线稿。④**键盘** — 打开期间 ESC 优先关帮助页、其余键吞掉不透传底层；onMounted 聚焦「返回」按钮。⑤**首篇** — `gitee-token`（四步：头像→设置 / 私人令牌→生成 / 只勾 projects / 立刻复制只显示一次），入口在仓库页令牌栏 label 旁与未关联引导语旁的圆形问号。

72. **仓库页键盘适配（两区模型，与设置页同款）**: ①**背景** — 此前仓库页除 Esc 外无任何键盘交互（App.vue 全局键处理在 `repoVisible` 时只留 Esc 其余全吞）；SyncView 现自建 `document` 级 keydown。②**左栏 = 四个同步动作** — `↑↓`（W/S）选、`Enter` 执行（危险动作照旧「上膛」二次确认）、`→`（D）进右栏；未关联时 `canAct=false`，Enter 播 `error` 音而非静默。③**右栏 = 扁平聚焦项（随关联态/冲突动态伸缩）** — `focusItems` computed：令牌输入 → 保存令牌 → 接入表单（未关联，5 项）或 同步范围勾选 + 插件勾选 + 冲突解决按钮（已关联）；**不支持同步的子程序不进序列**（跳过置灰行）；`↑↓` 选、`→` 也前进、`←`（A）回左栏、`Enter` 执行/聚焦。④**输入框** — Enter 聚焦 + `select()` 全选；聚焦后（target 是 INPUT/TEXTAREA）方向键不被劫持、交给原生，Esc 由 App.vue 全局关页。⑤**高亮** — 每项一个稳定 token（`tokenOf`），模板用 `sel(token)` 比对当前项；`.kb-selected` 纯视觉（左栏复用 hover 色条+描边、危险用品红，右栏主色描边+辉光、scope 行用底色+内描边），不 `!important`、不改布局。⑥**页脚** — `keys.repoNav`（`↑↓ 移动 · Enter 确认 · ESC 返回`，zh/en）。⑦**验证** — CDP 驱动真实 dev 实测 11/11 + scope 遍历 3/3；跑法：`env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron-vite dev --remoteDebuggingPort 9222 --noSandbox` 后用 Node 24（内置 WebSocket）连 `/json/list` 驱动。

77. **系统「打开方式」集成（文件 → 子程序 → 数据目录）**: ①**三入口** — 冷启动 `process.argv`（打包态从索引 1、开发态从索引 2 找，兼容 `.desktop` 的 `%U` 传来的 `file://` URI）；已在运行走 `second-instance` 的 argv；macOS 走 ready 前的 `open-file` 事件排队。全部汇入 `open-with.js` 的 `createOpenWithService().open()`，**串行处理**，失败只弹窗不阻塞窗口启动。②**候选筛选** — manifest 新字段 `fileTypes`（如 fast-txt 声明 `[".txt",".md"]`，安装侧 `plugin-installer.js` 做字符串数组校验；`platforms` 不合当前系统的排除）；0 个 → 提示不支持并列出已支持类型；1 个 → 直接开；多个 → `dialog.showMessageBox` 按子程序名列按钮让用户选。③**数据目录** — 子程序 fs API 用 `safeJoin` 锁死在自己的 `<userData>/plugins/<id>/file`，所以文件不在库里必须搬：弹窗三选一 `移动并打开` / `仅复制并打开` / `取消`（拒绝移动却直接打开原路径做不到，故用"仅复制"兜底）；已在库内则完全不问。同名不同内容 → `名字 (2).md`，同名同内容 → 复用不复制不删源；`move` 复制成功但删源失败不算失败。④**送文件给插件** — 新建窗口用 `webPreferences.additionalArguments = ['--hundun-open-file=' + encodeURIComponent(relPath)]`，`plugin-preload` 暴露 `window.hundun.openFile.getInitialPath()`，FastTXT 在 `init()` 读盘后 `openFromHost()` 自动打开；窗口已在运行则改发 `plugin:open-file` IPC（`PluginManager._sendOpenFile()`，页面未加载完挂 did-finish-load）。⑤**系统注册** — Linux 用 `linux.mimeTypes: ["text/plain","text/markdown"]` 让 `.desktop` 带 `MimeType` 且 Exec 自动追加 `%U`（验证：`dpkg-deb -x` 后 `gio mime` 能看到候选）；Windows **不用** electron-builder 的 `fileAssociations`（`APP_ASSOCIATE` 宏会改写 `.txt` 默认关联，属于抢占），改在 `build/installer.nsh` 的 `customInstall/customUnInstall` 里只写 `OpenWithProgids` + `Applications/<exe>/SupportedTypes`，只进「打开方式」列表不动默认。⑥**顺带修** — 单实例锁失败的第二个进程原本仍会走 `whenReady()` 建窗口（两个进程共用 userData），现在在 `whenReady` 开头 `if (!gotTheLock) return`，“打开方式”的第二次启动才能只把参数交给第一个进程。⑦**测试** — `scripts/test-open-with.js` 34 项纯 Node；打包态 CDP 实测冷启动 + 二次启动两条链路都把文件送进 FastTXT 编辑器，MimeType 注册由 `gio mime` 复核。

78. **FastTXT 编辑器字号快捷键（键盘与滚轮同一入口）**: ①**问题** — 原来只在 textarea / md 浏览区绑了 Ctrl+滚轮缩放字号，键盘用户没有对应键；而 Electron 默认 `CommandOrControl+Plus/Minus` 是整窗 `zoomLevel` 缩放，直接让系统菜单处理会放大整窗、程序比例崩。②**唯一入口** — `events.js` 的 `adjustEditorFontSize(delta)`：clamp 8~32px、写 textarea 字号与 line-height、`renderLineNumbers()` 同步行高；md 浏览模式经 `mdFontZoomHook` 同步活动块 textarea 字号与失效 `_mdCharW` 字符宽度缓存（用"先声明后赋值"避开跨 script 的 TDZ，不要改成 `typeof` 检查）。③**键盘** — `keyboard.js` 在 editor 视图拦 `(ctrlKey||metaKey) && !altKey && key in ['=','+','-','_']`，`preventDefault + stopImmediatePropagation` 后调 `adjustEditorFontSize`，**主列表视图不拦**（职责边界）。`+` / `_` 是 Shift 组合，照常映射放大/缩小。④**验证** — `scripts/test-zoom-shortcut.js`（真实 main.html + 真实脚本、页面内派发 KeyboardEvent、6 组断言，含整窗 zoomLevel 全程不变）；快捷键指南 zh/en 同步列出两条。

79. **禁用整窗缩放 + 清除已持久化的缩放（三道防线）**: ①**78 漏在哪** — 78 只在 FastTXT **编辑器视图**拦截 `Ctrl+=/-`，但 Electron 默认菜单的 Zoom In/Out/Reset 绑定同样按键：文件列表视图和其他子程序里照旧把整个 webContents 缩放；且 Chromium 把 zoom level 持久化到 `<userData>/Preferences` 的 `partition.per_host_zoom_levels`，用户误触后更新、重启都会自动恢复脏值。②**第一道（建窗前）** — `src/main/zoom-guard.js` 的 `clearPersistedZoom(prefsPath)`：只把 `per_host_zoom_levels` 置空、其余字段原样保留、临时文件 + rename 原子写；**必须在 `createWindow` 之前调用**才能零闪烁（页面加载后再 reset 会先小一下再跳回）。文件损坏/被占用时放弃，交给第二道。③**第二道（菜单）** — `index.js` 的 `disableWindowZoomShortcuts()`：取默认菜单 `viewMenu` 子菜单，滤掉 `zoomin/zoomout/resetzoom` 三个 role 后 `Menu.buildFromTemplate` 重建；复制粘贴、DevTools、刷新等保留，幂等。在 `whenReady` 里、`createWindow` 之前调用。④**第三道（运行时兜底）** — `resetWebContentsZoom(webContents)`：母窗口（`index.js`）与每个子程序窗口（`plugin-manager.js`）的 `did-finish-load` 里非 0 则 `setZoomLevel(0)`，它同时会清掉该 host 的持久化记录。⑤**测试** — `scripts/test-zoom-guard.js` 17 项纯 Node；`scripts/test-zoom-disable.js` 6 项 Electron（跑法：`env -u ELECTRON_RUN_AS_NODE electron --no-sandbox scripts/test-zoom-disable.js`）。字号缩放本身仍归 FastTXT 渲染层（78），两者是两回事，别再把它们混成一个开关。
80. **「打开方式」重构为文件模式（原位打开 + 退出即结束进程）+ 母子过渡动画 + 文件图标**: ①**推翻 77 的搬运设计** — 77 要求「打开方式」必须把文件搬进 FastTXT 数据目录并弹「移动 / 仅复制」询问，实际是把外部文档强行收编进库，用户体验差（原文件被挪走、多出副本、每次都弹窗）。80 起：带文件启动 = **文件模式**，文件留在原位置，`open-with.js` 只负责选子程序然后把**绝对路径**交给插件，`importIntoLibrary` / `askImportMode` 及相关文案全部删除。②**文件模式生命周期** — 冷启动 `process.argv` 带文件时 `index.js` 置 `fileMode=true`：`whenReady` 里**不创建母窗口**，只给 `PluginManager` 注册一个 `main:null` 的 `file` 会话（`addSession` 允许 `mainWin=null`，用占位对象作 Map 键；母窗口相关逻辑各处已空值保护），然后 `startPlugin` 直接建子程序窗口并 `show()`。子程序关闭（`plugin-closed`）或打开失败（文件不存在 / 不支持 / 取消 / 启动异常）都走 `quitIfFileMode()` → `app.quit()`，不留无窗口僵尸进程；普通启动 `fileMode` 恒为 false，所有普通行为（母窗口、镜像、过渡、二次启动聚焦）不变。③**原位读写 API** — `plugin-preload` 暴露 `hundun.openFile.{getInitialPath,isFileMode,read,write,exitFileMode}`，对应主进程 `plugin:openFile.read/write/exit`；**授权白名单**：`PluginManager.openFileAuth`（窗口 → 路径集合）只登记宿主通过「打开方式」交给该窗口的绝对路径，插件不能借这条通道读写任意文件；`write` 用临时文件 + rename 原子写。④**FastTXT 外部文档** — 新增 `plugins/fast-txt/js/external-doc.js`：`isExternalDoc / createExternalDoc / readExternalDoc / saveExternalDoc / exitExternalDoc / isHostFileMode`。外部文档对象与库内文件同构（`id/name/content`）但带 `isExternal + absolutePath`，**不进 `files[]`、不写 `.order.json`、不参与回收站 / 书签 / 同步**。`open-with.js` 收到路径后直接 `openExternalDocument()` 进编辑器；`autosave.saveEditorContent` / `closeEditor` / `beforeunload` 识别外部文档走 `openFile.write`；编辑器内 Esc 与头部 ✕ 在文件模式下走 `exitExternalDoc()`（先保存再通知主进程关闭并退出进程），普通模式照旧 `returnToParent`。⑤**母子过渡动画（解决「切换生硬」）** — 原先 `launchPluginWithTransition` 直接 `hide()` 母窗口再 `show()` 子窗口，中间没有任何过渡；母程序的 `LoadingMask` 和 `transition:exit` 监听都是死代码，所以用户看到的是硬切。现在：**进入 / 退出统一为 CRT 关机⇄开机**（见下文「白屏修复」之后的说明），`LoadingMask` 不再参与过渡。**复用窗口黑屏修复**：`launchPluginWithTransition` 原先对**已可见**的窗口（从插槽「继续使用」/ 二次进入）也执行 `_fadeInPluginWindow`，`setOpacity(0)` 让正在显示的窗口变透明 —— Wayland 下透明窗口呈黑色，表现为「从插槽进入后子程序黑屏」。现在调用前算 `reuseWindow`（存在 + 可见 + 未最小化），复用时直接 `show()` 不碰 opacity。**`executeJavaScript` 返回值陷阱**：宿主注入 `window.__hundunCrtOn = function () {…}` 时，赋值表达式返回函数，Electron 克隆函数回主进程报 `An object could not be cloned`（IIFE 返回 `undefined` 同理）；所有注入表达式末尾必须补 `0` 之类可序列化值。**进入/退出统一为 CRT 关机⇄开机（去掉 Loading 蒙版）**：进入时母程序不再拉下 Loading 蒙版（`maskPhase` 恒为 hidden），改为母程序自身播放 **CRT 关机**（`.console.crt-off`，界面纵向收束成过曝亮线，200ms，`launchApp`/`continueToChild` 先 `crtOff=true` 等 200ms 再启动）→ 主进程隐藏母窗口 → 子程序 **CRT 开机**（淡入开始时宿主调注入的 `window.__hundunCrtOn()`，同帧未注册则 rAF + setTimeout 重试；页面根元素加 `.hundun-crt-on` 从一条亮线展开，260ms）→ 淡入。退出反过来：子程序关机收束 → 母程序 `transition:exit` 时先清 `crtOff` 再 `crtOn=true` 开机展开。两个方向同一套视觉语言。**白屏修复**：子窗口原先没设 `backgroundColor`（Electron 默认白底），插件 CSS 的深色背景要首帧后才生效，`show()` 早于首帧就露白。修法 = 创建时显式 `backgroundColor`（插件可在 manifest 声明 `windowBackgroundColor` 覆盖）。**「母程序关机后子程序先显示一整块灰、再开机展开」修复**：两层根因 —— ① 子窗口在开机动画前就 `show()`（Wayland 下 `setOpacity(0)` 无效）；② **插件 `body` 自带 `background:#141414`，即使根元素压扁成亮线，整块深灰仍铺满窗口 —— 这是持续灰屏的真凶**。修法 = ① 窗口底色改纯黑；② `_fadeInPluginWindow` 重排时序：窗口保持隐藏 → 页面 `did-finish-load` → `executeJavaScript` 把根元素压扁成亮线，并给 `html` 加 `.hundun-crt-squashed` 让 `html/body` 背景 `transparent`（露出纯黑窗口底）→ `show()`（黑 + 中央亮线，无灰块）→ 下一帧播 `.hundun-crt-on` 展开，260ms 后才移除 squashed 恢复 body 背景；三条兜底（超时 / 加载失败 / EJ 卡住）都先压扁再 show。顺带修了三个潜伏 bug：(a) `querySelector('.fasttxt-app, …, body')` 的选择器列表按**文档顺序**返回首个匹配，`body` 永远排在插件根元素之前，动画全打在 body 上 → 改为逐个尝试取第一个存在的根元素（`window.__hundunCrtRoot`）；(b) `webContents.isLoading()` 在 `did-finish-load` 之后仍返回 true 数百毫秒，若用它判断「是否等事件」会等一个早已触发的事件、窗口永不显示 → 改为 `did-finish-load` 里置显式标记 `__hundunPageLoaded`；(c) `_fadeInPluginWindow` 改为返回 Promise（`show()` 后 resolve），`launchPluginWithTransition` await 它以保住「返回即可见」的语义，并补 `did-fail-load` / 5s 超时 / 400ms EJ 超时 / 窗口被关的兜底；`$crtSquashJs`/`$crtExpandJs` 抽成公共方法避免三处重复；子窗口 `setBounds` 改到 `show()` 之后（Wayland 下对隐藏窗口调用会被 clamp 到 minWidth/minHeight 且不可逆）。**返回过渡（CRT 关机/开机）**：子程序可被拖到屏幕任意位置而母窗口停在原处。**不要尝试用 `setBounds` / `setPosition` 让母窗口跟随子窗口** —— 实测 Wayland（GNOME）下对 hide→show 的窗口定位完全无效，合成器会重新放置，`getBounds` 也不可靠；只有创建时的位置参数生效。改为视觉衔接：子程序退场时宿主用 `insertCSS` 注入 **CRT 关机**（`.hundun-crt-off`，页面纵向收束成过曝亮线再淡出，200ms，`plugin:transition-enter` 触发，与 `:focus` 兜底同一注入链，插件零改动）；母程序返回时 `.console.crt-on` 播放 **CRT 开机**（从一条亮线纵向展开、亮度回落，300ms，`transition:exit` 触发），蒙版同步快速淡出（`maskFadeOut`）。用户注意力被关机→开机牵引，位置跳变不再突兀。⑥**文件图标（用户设想，采纳）** — 用户把本程序设为 `.txt/.md` 默认应用后，文件图标会显示成馄饨（exe 图标），不直观。新增 `scripts/gen-file-icons.js`（零依赖手写 PNG/ICO，16×16 像素网格 ×16）：竖版纸张 + 右上折角 + 深色描边 + 奶油白纸面 + 底部品红色带，`.md` 纸面是霓虹青粗体 M、`.txt` 是四条错落文字线；产出 `build/file-icons/{md,txt}.{ico,png}` 与 `hicolor/<size>/mimetypes/text-{x-markdown,plain}.png`。**Windows**：`installer.nsh` 安装时把 `resources/file-icons/*.ico` 复制到 `$INSTDIR\file-icons\`，ProgID `DefaultIcon` 从 `exe,0` 改为对应 ico；卸载清理目录。**Linux**：`package.json` 的 `extraResources` 带上 `build/file-icons`，自定义 `deb.afterInstall/afterRemove` 模板把 hicolor 图标装进 `/usr/share/icons/hicolor` 并刷新缓存（AppImage 无系统级安装，不处理）。**不改默认关联**，只在用户自己选了本程序为默认后生效。⑦**母程序退出也走 CRT 关机（音效不截断）** — `quitApp`（头部 ✕ / Esc 共用）原先硬切 `window-close`（延迟 1000ms 等音效）；现在 0~200ms `crtOff` 收束成过曝亮线 → 200ms 经新增 `window-hide` IPC 隐藏窗口（渲染进程仍在，音效后台播完）→ 1000ms 发 `window-close` 销毁进程，`isQuitting` 防连按。⑧**测试** — `scripts/test-open-with.js` 重写为 28 项（原位打开零弹窗 / 绝对路径 / 多候选 / 失败不影响原文件 / 旧搬运 API 已移除）；CDP 端到端：文件模式 11/11（无母窗口、直接进编辑器、Esc 后进程退出、修改原位写回、数据目录无副本）、普通模式 6/6（母窗口正常、打开 FastTXT 停在列表、Esc 回母程序不退出）、过渡时序 4/4（子窗口在蒙版之后出现、返回 500ms）；淡入时序专项 5/5（真实 BrowserWindow：压扁先于 show / 开机在 show 后 / 内联样式已清 / show 仅一次）；Electron 回归 mirror-lock 20 / window-lifecycle 61 / settings-ipc 17 / fasttxt-rename 15 / md-preview 48 全过（`test-mirror` 的「级联偏移」一项在改动前即失败，属 Wayland 定位差异，与本决策无关）。

### 已决策 (2026-12-26, 稳定版发版规则)

81. **年度稳定标尺（tag `vX.0`），不是独立更新通道**：① **含义与节奏** — `v1.0` 记录 2026 年常用功能达到较稳定状态的里程碑，暂定一年最多立一次；软件仍在被使用并且经历较大迭代后，再考虑 `v2.0`。② **发布** — 首个 tag 为 `v1.0`，标题先写 `1.0 Test`，待用户反馈确认稳定后仅将标题改为 `1.0`。标尺供手动下载，后续常规迭代不修改其发布物。③ **更新方向** — 常规版 `YYYY.Q.N` 不会在应用内更新到标尺。已安装的标尺版可经同一 GitHub/Gitee 更新源升级到超过构建基线的常规版（如 `2027.1.1`），不会回退或跳到另一标尺。任一源的 `latest` 若是标尺，更新器回查该源的发布列表。④ **首发复用** — `v1.0` 指向 `v2026.4.10` 对应的源码，复用其已发布安装包，包内仍显示 `2026.4.10`。若以后单独构建 `X.0.0` 标尺包，则在 `src/main/update-service.js` 的 `MILESTONE_BASELINES` 固定实际对应的常规版本。

### 待定
1. 插件市场实现方案
2. 插件签名和安全验证

---

## 📝 开发规范

### 代码风格
- ESLint + Prettier
- Vue3 Composition API
- 中文注释

### 提交规范
```
feat: 新功能
fix: 修复问题
docs: 文档更新
style: 代码格式调整
refactor: 代码重构
perf: 性能优化
test: 测试相关
chore: 构建/工具链更新
```

---

## 🐛 已知问题

### 已修复
- ✅ 浅色模式卡带样式丢失
- ✅ 浅色模式拖拽插槽显示黑色
- ✅ 悬浮提示框被遮挡
- ✅ 浅色模式底部标签区过长
- ✅ 窗口缩放基准改为中心 (原: 左上角固定)
- ✅ 动画 setTimeout 漂移 (改为时间戳驱动)
- ✅ 设置页面键盘导航 detailIndex 未重置
- ✅ 设置页面左箭头需按两次才能返回左侧栏
- ✅ 关闭音效后仍有声音播放
- ✅ 子程序状态未保留 (KeepAlive 缓存)
- ✅ 生产构建 `Cannot find module './plugin-manager'` (copyMainModules 插件修复)
- ✅ 刚进入程序时音效满格音量 (audio.js 启动时 applySavedVolume() 读取保存的设置；无存档默认 50%)
- ✅ 插件音效转发路径固定 0.5 音量、忽略静音开关 (preload.js 改读同一份设置)
- ✅ 音效时有时无/刚启动无声 (playSound 改以 readyState 为准 + 多就绪事件监听 + error 恢复，不再死等 canplaythrough)
- ✅ FastTXT md 浏览模式点击/聚焦后视口跳回文档顶部 (`renderMdPreview()` 在搬空容器后才读 scrollTop，读到的已是 0；改为搬移 DOM 前捕获 + 目标块锚点补偿，见 CHANGELOG 2026-10-02)
- ✅ 进入子程序后音效特别大 (插件 sdk 直放硬编码 0.5 无视音量/静音；改为读主进程镜像 `hundun.sound`，见 CHANGELOG 2026-10-03)
- ✅ 主窗口 preload 长期失效 (`contextBridge` 在 contextIsolation:false 下抛错 → electronAPI 一直 undefined；插件 IPC 音效无声、插件磁盘扫描不生效、dev preload 路径错误一并修复，见 CHANGELOG 2026-10-03)
- ✅ 子程序启动时母程序意外出现 / 母子同时运行 (主窗口 show 路径无互斥保护：页面重载 did-finish-load、returnToParent 只藏活动插件、startPlugin 直启不藏母；中央 `show` 监听 + `maybeShowMainWindow` + 先藏母再显子，见 CHANGELOG 2026-10-03 与决策 38)
- ✅ 插件窗口 X 关闭/挂起后整个应用无可见窗口 (closed/suspend → `_recoverMainWindowIfIdle()` 恢复母程序)
- ✅ FastCmd 点运行弹「已启动」但脚本从未执行 (相对路径 spawn cwd 错位 + 异步 error 抓不到假成功；改 `resolveScriptAbsPath` 绝对路径 + `start /wait` 可见控制台 + wrapper 延迟展开写退出码文件，见 CHANGELOG 2026-10-04)
- ✅ FastCmd「编辑」用 `shell.openPath` 对 .bat 是 open 动词 = 执行而非编辑 (改 PowerShell `-Verb Edit`)
- ✅ FastCmd 执行中文 .ps1 报「表达式或语句中包含意外的标记」(UTF-8 无 BOM 被 PowerShell 5.1 按 GBK 读取 → 乱码+引号错位; `ensurePs1Bom` 执行前就地补 BOM, 见 CHANGELOG 2026-10-07 与决策 40)

### 待修复
- [ ] `test-window-lifecycle` 的 J 段 (最小化/恢复) 在 Linux 窗口管理器下**偶发**失败 (约 5 次 1 次: `restore()` 后母程序未及时隐藏或短暂双可见) — 功能路径正常, 属事件时序抖动; 已加 `focus` 兜底 + `setImmediate` 防重复点击竞态, 仍偶发, 暂按已知问题记录
- [ ] 插件窗口**非手势触发**的音效可能被自动播放策略拦截 (母程序有 `autoplayPolicy: no-user-gesture-required`，插件窗口未配置；插件窗口"直放"路径不受影响，仅 IPC 兜底路径理论上有风险)
- [ ] 大量卡带时性能优化

---

## 🎯 下一步行动

### 下一步
1. ~~完善定时任务管理器~~ ✅ 2026-10-14 已全量重构为 TASK 任务清单 (状态徽章/排序/截止过期/提醒弹窗); 后续: 提醒方式扩展 (现仅"弹窗提醒", 其他方式待补充)、FastCmd 执行类断言待 Windows 复跑
2. 插件社区/插件市场对接（ADD 菜单"逛逛社区"目前跳转 Gitee 仓库，待官网完成后切换）
3. ~~清理旧 Vue 组件文件 (CalculatorApp.vue, FastTXTApp.vue, TestApp.vue)~~ ✅ 2026-09-25 已完成
4. 音效架构后续整改 (可选): 音效文件清单由主进程统一下发（现存母程序 `audio.js` 与插件 sdk 两份）、清理无引用死代码 `src/renderer/services/plugin-service.js`、插件窗口统一配置 `autoplayPolicy`
5. ~~镜像模式~~ ✅ 2026-10-14 已完成 (决策45, `scripts/test-mirror.js` 61/61); 日常回归请一并跑 `npx electron --no-sandbox scripts/test-mirror.js` 与 `test-window-lifecycle`。后续可选: 双开时母程序 CPU/GPU 占用观察、镜像窗口独立窗口位置记忆
6. ~~设置·插件页管理~~ ✅ 2026-10-14 已完成 (决策46, `scripts/test-plugin-uninstall.js` 22/22); 后续可选: 拖拽动画/排序视觉反馈增强、已移除区显示移除时间、批量移除
7. ~~FastTXT 云端库后续~~ ⚠️ 该功能已整体移除（决策67 收编为母程序「仓库」，2026-11-24）。仓库同步本版范围外可做: 自动/定时同步与后台重试、SSH 地址支持（现只允许 `https://`）、冲突三方编辑视图（现为按文件二选一）、多 profile（不同数据目录接不同远端）、令牌改走系统凭据库而非 `sync/token.bin`

---

**项目状态**: 🟢 Phase 4 完成 - BrowserWindow 插件架构完成，生产构建已修复
