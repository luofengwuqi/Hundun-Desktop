(() => {
  const zh = {
    dark: '深色', light: '浅色', changeTheme: '切换深浅色', pin: '窗口置顶',
    minimize: '最小化', close: '关闭', image: '画面', tools: '工具栏', palette: '色板',
    search: '搜索图片…', open: '导入图片', drop: '点击导入，或将文件拖到这里',
    imageNotice: 'FastImage 将内容当作图片处理。PDF 会先渲染为页面再编辑。',
    back: '返回列表', save: '保存', saveTitle: '保存到原文件 (Ctrl+S)',
    pen: '水笔', highlighter: '荧光笔', text: '文本框', annotations: '批注选择框', pixels: '像素选择框',
    pageLength: '修改页长度', pageLengthLabel: '页长', heightKeys: 'A / ← 裁短 · D / → 恢复或延长',
    deletePage: '删除页面', deletePageConfirm: '删除第 {number} 页？', keepPage: '文件至少保留一页',
    moveText: '移动文本框', resizeText: '调整文本框大小', rotateText: '旋转文本框',
    scaleSelection: '等比例缩放选区', rotateSelection: '旋转选区（Shift 吸附 15°）',
    white: '白', black: '黑', red: '红', blue: '蓝', green: '绿', yellow: '馄饨黄', ink: '馄饨黑',
    fluorescentYellow: '荧光黄', fluorescentBlue: '荧光蓝',
    emptyColor: '未定义颜色', customColor: '自定义色位', colorError: '请输入 #fff、#ffffff 或 (25, 25, 25)',
    cancel: '取消', confirm: '确认', opening: '正在打开…', saving: '写回原文件…', saved: '已保存到原文件',
    ready: '原位编辑', recovered: '已恢复上次未写回的编辑', archived: '原文件或编辑记录已变化，旧记录已保留',
    noColor: '请先在色板中为该色位设置颜色', noMatch: '没有匹配的文件',
    renderFailed: '无法渲染此页面', saveFailed: '保存失败，编辑记录可重试',
    openFailed: '无法打开文件', badFile: '文件损坏或格式无法读取',
    sourceChanged: '原文件已在外部变更，已保留本次编辑记录',
    closeRecovery: '无法写回原文件。再点返回或关闭可保留本机恢复记录。',
    imageInTextBox: '文本框内只能粘贴文字',
    selectionBlocksImage: '请先取消当前选区，再粘贴或拖入图片',
    imageDropBlocked: '请先结束文本编辑或输入状态，再拖入图片',
    unsupportedImage: '仅支持 PNG / JPG / WebP / GIF / BMP 图片',
    imagesSkipped: '已跳过 {count} 个不支持的图片',
    thickness: '粗细',
    keys: 'Ctrl+Tab 切换区域 · Ctrl+S 保存',
    thicknessKeys: 'A / ← 变细 · D / → 变粗',
    pixelPdf: '移动或删除 PDF 底图后，此页会以图片写回',
    textHint: 'Ctrl+Enter 确认 · Esc 取消 · Ctrl+滚轮调字号',
    readyFiles: '图库文件', toolKeys: '方向键选工具 · Shift＋方向键换位',
    paletteKeys: '方向键选色 · Shift 换位 · Enter 自定义',
    emptyImages: '还没有图片', emptyHint: '点击 + 导入，或将 PDF / JPG / PNG 拖入窗口',
    emptyTrash: '回收站为空', emptyTrashHint: '删除的图片会暂存在这里',
    importTitle: '导入图片（源文件会移入 FastImage 图库）',
    dropHint: '松开以导入（源文件会被移入 FastImage 图库）',
    showDeleted: '查看已删除', backToFiles: '返回文件列表',
    openFolder: '在文件管理器中打开图库', refresh: '刷新图库',
    shredAll: '粉碎全部', shredBtn: '粉碎全部', shredder: '碎纸机',
    footerFiles: '{count} 个文件', footerDeleted: '{count} 个已删除',
    importing: '正在导入…', imported: '已导入 {count} 个文件',
    importFailed: '{count} 个文件导入失败', importNone: '没有可导入的 PDF / JPG / PNG 文件',
    importSkipped: '已跳过 {count} 个不支持的文件',
    importSourceRetained: '{count} 个文件已复制，源文件未能移除',
    importBusy: 'FastImage 正忙，请稍后重新拖入',
    rename: '重命名 (M)', deletedBadge: '已删除', renameFailed: '重命名失败',
    renameInvalid: '名称里不能包含 \\ / : * ? " < > | 这些字符，也不能是 . 或 ..',
    renameUnsupported: '只支持 .pdf / .jpg / .jpeg / .png 文件',
    renameFormat: '不能修改图片格式后缀',
    renameExists: '文件名 "{name}" 已存在', renameDiskError: '无法重命名 "{name}"',
    trashFailed: '移动到回收站失败', restoreFailed: '恢复失败', shredFailed: '粉碎失败',
    shredConfirm: '永久删除 {count} 个文件？', openFolderFailed: '无法打开图库目录'
  }
  const en = {
    dark: 'Dark', light: 'Light', changeTheme: 'Toggle theme', pin: 'Keep on top',
    minimize: 'Minimize', close: 'Close', image: 'Image', tools: 'Tools', palette: 'Palette',
    search: 'Search images…', open: 'Import images', drop: 'Click to import or drop a file here',
    imageNotice: 'FastImage treats content as images. PDF pages are rendered before editing.',
    back: 'Back to files', save: 'Save', saveTitle: 'Save to original (Ctrl+S)',
    pen: 'Pen', highlighter: 'Highlighter', text: 'Text box', annotations: 'Select annotations', pixels: 'Select pixels',
    pageLength: 'Change page height', pageLengthLabel: 'Height', heightKeys: 'A / ← crop · D / → restore or extend',
    deletePage: 'Delete page', deletePageConfirm: 'Delete page {number}?', keepPage: 'Keep at least one page in the file',
    moveText: 'Move text box', resizeText: 'Resize text box', rotateText: 'Rotate text box',
    scaleSelection: 'Scale selection proportionally', rotateSelection: 'Rotate selection (Shift snaps to 15°)',
    white: 'White', black: 'Black', red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Hundun Yellow', ink: 'Hundun Black',
    fluorescentYellow: 'Fluorescent Yellow', fluorescentBlue: 'Fluorescent Blue',
    emptyColor: 'Undefined color', customColor: 'Customize color', colorError: 'Enter #fff, #ffffff or (25, 25, 25)',
    cancel: 'Cancel', confirm: 'Apply', opening: 'Opening…', saving: 'Saving to original…', saved: 'Saved to original',
    ready: 'Editing original', recovered: 'Recovered the last edits', archived: 'File or editing data changed. Previous data was kept.',
    noColor: 'Set a color for this slot first', noMatch: 'No matching files',
    renderFailed: 'Could not render this page', saveFailed: 'Could not save. Retry to keep your edits.',
    openFailed: 'Could not open this file', badFile: 'The file is damaged or unreadable',
    sourceChanged: 'The file changed outside FastImage. Editing data was kept.',
    closeRecovery: 'Could not write to the original. Go back or close again to keep the local recovery record.',
    imageInTextBox: 'Only text can be pasted into a text box',
    selectionBlocksImage: 'Clear the current selection before pasting or dropping an image',
    imageDropBlocked: 'Finish text editing or input before dropping an image',
    unsupportedImage: 'Only PNG / JPG / WebP / GIF / BMP images are supported',
    imagesSkipped: 'Skipped {count} unsupported image(s)',
    thickness: 'Thickness',
    keys: 'Ctrl+Tab switches area · Ctrl+S saves',
    thicknessKeys: 'A / ← thinner · D / → thicker',
    pixelPdf: 'Moving or deleting PDF pixels saves that page as an image',
    textHint: 'Ctrl+Enter applies · Esc cancels · Ctrl+scroll resizes',
    readyFiles: 'Library files', toolKeys: 'Arrows select tools · Shift swaps positions',
    paletteKeys: 'Arrows select colors · Shift swaps · Enter customizes',
    emptyImages: 'No images yet', emptyHint: 'Click + or drop PDF / JPG / PNG files here',
    emptyTrash: 'Trash is empty', emptyTrashHint: 'Deleted images stay here until shredded',
    importTitle: 'Import images (source files move into FastImage)',
    dropHint: 'Drop to import (source files move into FastImage)',
    showDeleted: 'Show deleted', backToFiles: 'Back to files',
    openFolder: 'Open library in file manager', refresh: 'Refresh library',
    shredAll: 'Shred all', shredBtn: 'Shred All', shredder: 'SHREDDER',
    footerFiles: '{count} files', footerDeleted: '{count} deleted',
    importing: 'Importing…', imported: 'Imported {count} files',
    importFailed: '{count} imports failed', importNone: 'No PDF / JPG / PNG files to import',
    importSkipped: 'Skipped {count} unsupported files',
    importSourceRetained: 'Copied {count} files without removing their originals',
    importBusy: 'FastImage is busy. Drop the files again when ready.',
    rename: 'Rename (M)', deletedBadge: 'DELETED', renameFailed: 'RENAME FAILED',
    renameInvalid: 'Name cannot contain \\ / : * ? " < > |, and cannot be . or ..',
    renameUnsupported: 'Only .pdf / .jpg / .jpeg / .png files are supported',
    renameFormat: 'The image format extension cannot be changed',
    renameExists: 'A file named "{name}" already exists', renameDiskError: 'Cannot rename "{name}"',
    trashFailed: 'TRASH FAILED', restoreFailed: 'RESTORE FAILED', shredFailed: 'SHRED FAILED',
    shredConfirm: 'Permanently delete {count} file(s)?', openFolderFailed: 'Could not open the library folder'
  }
  const locale = localStorage.getItem('hundundesktop-locale') ||
    (navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en')
  const strings = locale === 'zh' ? zh : en
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
  window.fastImageText = (key, values) => {
    const template = strings[key] || zh[key] || key
    return String(template).replace(/\{(\w+)\}/g, (match, name) =>
      values && Object.hasOwn(values, name) ? String(values[name]) : match)
  }
  for (const element of document.querySelectorAll('[data-label]')) element.textContent = window.fastImageText(element.dataset.label)
  for (const element of document.querySelectorAll('[data-title]')) {
    const label = window.fastImageText(element.dataset.title)
    if (!element.hasAttribute('data-no-tooltip')) element.title = label
    element.setAttribute('aria-label', label)
  }
  for (const element of document.querySelectorAll('[data-placeholder]')) {
    const label = window.fastImageText(element.dataset.placeholder)
    element.placeholder = label
    element.setAttribute('aria-label', label)
  }
})()
