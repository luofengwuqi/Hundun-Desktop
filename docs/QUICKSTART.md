# 快速开始

## 环境要求

- Node.js >= 20.16（推荐 22 或 24 LTS）
- npm >= 9
- Windows 10+ 或主流 Linux 发行版

## 安装与运行

```bash
git clone https://github.com/luofengwuqi/Hundun-Desktop.git
cd Hundun-Desktop
npm install
npm run dev
```

Linux 下可直接运行 `./start.sh`。脚本会自动安装缺失依赖，并在 `chrome-sandbox` 未设置 SUID 时追加 `--noSandbox`：

```bash
sudo chown root:root node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
```

只想查看界面效果时，可直接用浏览器打开 `hundundesktop-prototype.html`。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发模式（Vite 热更新 + Electron） |
| `npm run build` | 构建到 `out/` |
| `npm run build:win` | 打包 Windows NSIS 安装程序 |
| `npm run build:linux` | 打包 Linux AppImage + deb |
| `npm run build:setup` | 一次产出 Windows / Linux 三件套 |
| `npm run preview` | 预览构建结果 |

产物位于 `dist/`：

```text
HundunDesktop Setup <version>.exe
HundunDesktop-<version>.AppImage
hundundesktop_<version>_amd64.deb
```

国内网络构建前建议设置镜像：

```bash
export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
export ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
```

在 Linux 上构建 Windows 包还需要 `wine64`。

## 项目结构

```text
HundunDesktop/
├── src/
│   ├── main/        # 主进程：窗口、IPC、插件与镜像管理、安装器
│   ├── renderer/    # Vue 3 母程序：卡带货架、设置、i18n、音效
│   └── shared/      # 插件加载器与 PluginSDK
├── plugins/         # 内置子程序：fast-txt / fast-image / music / task / fast-cmd / calculator
├── scripts/         # 构建补丁与回归测试
├── sounds/          # 音效资源
├── docs/            # 开发文档（本文件也在这里）
├── user-data/       # 运行期数据（不提交）
└── package.json
```

## 基础操作

| 按键 | 功能 |
| --- | --- |
| `W` / `↑` | 切换到卡带行 |
| `S` / `↓` | 切换到按钮 / 插槽行 |
| `A` / `D`、`←` / `→` | 左右移动 |
| `Space` / `Enter` | 插入卡带 / 执行按钮 |
| `Esc` | 关闭弹窗 / 返回母程序 |

- 点击卡带选中，再按 Enter 或再次点击将其插入插槽并启动
- 底部 `+` 安装 `.zip` 插件，`⚙` 打开设置，镜像按钮开启第二个母窗口
- 镜像货架会标记另一窗口的「运行中」卡带，以及返回母程序后仍留在对方插槽里的「已挂起」卡带。挂起卡带仍可由镜像接管；弹出或切换卡带后，旧标记会清除。
- 设置页的插件列表支持实时运行状态、拖拽排序、移除与恢复

### FastImage

从卡带货架启动 FastImage，选择、拖入或从最近列表打开 PDF、JPG/JPEG、PNG。FastImage 将所有内容当作图片处理，PDF 会先渲染成连续滚动的页面。

- 水笔、荧光笔和文本框用于添加批注。拖动确定文本框尺寸，拖上边缘可以移动（多页 PDF 可拖到另一页），点画面空白处确认。文字按框宽换行，框高之外的文字仍可在编辑时滚动查看。
- 批注选择框可以移动或删除整条批注，单独选中文本框时可以重编内容、颜色、框尺寸和字号。像素选择框连同底图移动或删除框内像素，也可以截断批注。两种选区均可跨页拖动，也可拖四角等比例缩放。
- 在画面焦点下按 `Ctrl+V` 可粘贴剪贴板图片，或把图片直接拖进编辑页，图片会作为蒙层居中放到当前焦点页。图片层位于底图之上、文本与线条批注之下，可等比例缩放、旋转和调整图层顺序；有选区时粘贴/拖入只在右下角提示，选中文本框时只粘贴文字。
- 选中批注、图片或像素选区后，拖动上方旋转把手可自由旋转；按住 `Shift` 吸附 15° 步进，双击把手归零。缩放会保持在页面内，旋转允许临时越界，显示和保存时按页面裁切。像素选区旋转后会立即栅格化并变为轴对齐外接框。
- 编辑页底部居中显示当前笔类的粗细滑块，可用 `Ctrl+Tab` 聚焦后以 `A/←` 调细、`D/→` 调粗；每个工具分别保存自己的色板，水笔和荧光笔另各存一份粗细，重开窗口后仍会恢复。
- 页长工具调整亮边标记的焦点页。滑块实时写回，左滑从底部裁剪，右滑可恢复被裁掉的内容或追加白底。最右端为同宽竖版 A4 的高度，达到或超过该高度的原页最多可延长到两倍。滑到最左端可确认删除多页 PDF 的当前页。
- 一轮页长调节在焦点回到画面或关闭文件时合并为一步撤销。PDF 采用双版本：隐藏工作版保留原始 PDF 与分层编辑历史，可见文件写回修改页栅格化、未修改页保留原文字和链接的成品。重命名后仍能接回隐藏工作版；复制到别处且原路径仍在时，副本按普通栅格 PDF 打开。
- 完成编辑后自动写回原文件。进程异常退出时，重新打开同一文件即可补写已记录但尚未写回的操作。若文件已在外部修改，FastImage 会保留本机编辑记录并提示冲突。
- 保存失败时，把鼠标悬停在红色状态文字上可查看错误码。保存与窗口过渡的异常记录在本机数据目录的 `logs/diagnostics.jsonl`（Windows 默认是 `%APPDATA%\hundundesktop\logs\diagnostics.jsonl`），不记录文档名称、路径或内容，也不上云。

| 编辑页操作 | 快捷键 |
| --- | --- |
| 在画面、工具抽屉、滑块和色板间切换 | `Ctrl+Tab` / `Ctrl+Shift+Tab`（无滑块时跳过，编辑文本框时暂停切换） |
| 滚动画面或移动放大后的画面 | `W/A/S/D` 或方向键 |
| 在抽屉里选工具或颜色 | `W/A/S/D` 或方向键，按住 `Shift` 与相邻位置交换并记住顺序 |
| 调整当前笔类粗细 | `Ctrl+Tab` 切到粗细区域后，`A/←` 变细、`D/→` 变粗 |
| 在展开的 4×4 色板中选色 | `W/A/S/D`，按 `Enter` 覆盖当前色位（如 `#fff` 或 `(25, 25, 25)`） |
| 删除选中的批注或像素 | `Delete` / `Backspace`（批注整条移除，像素选区可截断批注） |
| 缩放画面或调整当前文本框字号 | `Ctrl+滚轮` |
| 用水笔或荧光笔画定角直线 | `Shift` + 拖动，吸附到相对水平最近的 0°、30°、45°、60°、75° 或 90° |
| 调整选中图片的图层顺序 | `Ctrl+W` / `↑` 上移，`Ctrl+S` / `↓` 下移（选中单张图片时；`Ctrl+W` 不会关闭窗口） |
| 编辑选中的唯一文本框 | `Enter` 或双击选区 |
| 确认当前文本框 | `Ctrl+Enter` 或点画面空白处 |
| 撤销、重做、手动保存 | `Ctrl+Z`、`Ctrl+Shift+Z` / `Ctrl+Y`、`Ctrl+S` |

### 用户数据仓库

- 从母程序底部进入「仓库」。使用 Gitee 时，程序优先复用账号下已有的程序数据仓库；只有找不到时才创建 `hundun-data`。发现多个历史仓库时由你选择，程序不会另建带编号的仓库。
- 关联仓库和新增同步范围时会自动合并一次。取消勾选只是暂停同步，不会删除本地或云端文件。平时可主动拉取；推送会先拉取并进行合并。
- 同名但内容不同的文件逐个选择保留本地或采用云端。选「稍后」会保留双方版本，不妨碍其他项同步。重命名按新文件同步，不自动删除云端旧名。
- 勾选 FastImage 会同步成品、原图、可撤销的编辑历史和插入图片，另一台设备可继续编辑；回收站、排序、最近文件及恢复副本不上云。单个文件超过 50 MiB 时，依赖该文件的整份 FastImage 文档会跳过，不会同步半份文档。

## 开发子程序

1. 在 `plugins/` 下新建目录，目录名即插件 ID
2. 编写 `manifest.json` 与入口页面（如 `index.html`）
3. 重启应用，卡带会自动出现在货架上

```json
{
  "id": "my-plugin",
  "name": "MYAPP",
  "version": "1.0.0",
  "description": "我的第一个子程序",
  "icon": "🎮",
  "color": "#00ff88",
  "entry": "index.html",
  "permissions": ["storage"]
}
```

插件通过 `window.hundun` 使用存储、文件、主题、音效、窗口控制等能力。完整说明见：

- [插件开发指南](PLUGIN_DEVELOPMENT.md)
- [子程序开发规范](PLUGIN_SPEC.md)

也可以把插件目录打包为 `.zip`，通过母程序 `+` 按钮安装。

## 自定义外观

- 深色 / 浅色主题：母程序左上角拨动开关
- 音效：设置页调整总音量或静音，插件音效同样跟随
- 主题色与卡带色：见 `src/renderer/assets/styles/main.css` 与各插件 `manifest.json` 的 `color`

## 回归测试

```bash
npx electron --no-sandbox scripts/test-mirror.js
npx electron --no-sandbox scripts/test-window-lifecycle.js
npx electron --no-sandbox scripts/test-plugin-uninstall.js
npx electron --no-sandbox scripts/test-fastimage.js
npx electron --no-sandbox scripts/test-task.js
node scripts/test-platform-support.js
```

## 常见问题

**应用启动后没有窗口 / 立即退出？**

检查 Node.js 版本、是否已执行 `npm install`，以及终端中的 Electron 报错。Linux 下优先尝试 `./start.sh`。

**Linux 下提示 No usable sandbox？**

给 `chrome-sandbox` 设置 root 属主与 4755 权限，或使用 `--noSandbox` 启动。

**AppImage 双击无反应？**

安装 `libfuse2`（Ubuntu 24.04+ 为 `libfuse2t64`）。AppImage 构建时已自动注入 `--no-sandbox`。

**音效不播放？**

确认 `sounds/` 与 `src/renderer/public/sounds/` 存在，并在设置页检查音量与静音状态。

**插件没有出现在货架上？**

检查 `manifest.json` 的 `id`、`entry` 是否有效，以及 `platforms` 是否包含当前系统。必要时到设置 → 插件中刷新或恢复。
