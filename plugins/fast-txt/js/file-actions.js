    // ========== File Operations ==========
    const handleFileClick = (file) => {
      playSound('click');
      isSearchFocused = false;
      const list = getDisplayFiles();
      const idx = list.findIndex(f => f.id === file.id);

      // 已经选中了这个文件 → 打开
      if (selectedRow === 0 && selectedCol === idx) {
        openFile(file);
        return;
      }

      // 没选中 → 选中它
      selectedRow = 0;
      selectedCol = idx;
      updateUI();
    };

    // ========== Rename ==========
    // 文件名/文件夹名里出现这些字符会破坏相对路径 (Windows 尤其严格), 直接拒绝
    const INVALID_NAME_RE = /[\\/:*?"<>|]/;

    const startRename = (file) => {
      if (isRenaming) return;
      // 回收站里的条目 (含已删除标记的) 不允许改名
      if (isTrashMode || !file || file.deleted) return;

      // DOM 卡片可能持有 loadFilesFromDisk() 之前的旧对象引用 (刷新后卡片不重建,
      // id 又没变) —— 一律以 files 里的当前对象为准, 否则改名会改到"孤儿对象"上
      const target = files.find(f => f.id === file.id) || file;
      if (target.deleted) return;

      playSound('click');

      isRenaming = true;
      renamingFileId = target.id;

      const list = getDisplayFiles();
      const idx = list.findIndex(f => f.id === target.id);
      const cards = fileList.querySelectorAll('.ftxt-file-card');
      const card = cards[idx];
      if (!card) { isRenaming = false; return; }

      const nameEl = card.querySelector('.file-name');
      if (!nameEl) { isRenaming = false; return; }

      // 创建 input 元素
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'file-rename-input';
      input.value = target.name;

      // 替换文件名文本为 input
      nameEl.textContent = '';
      nameEl.appendChild(input);
      input.focus();
      const extensionStart = target.isFolder ? -1 : input.value.lastIndexOf('.');
      input.setSelectionRange(0, extensionStart > 0 ? extensionStart : input.value.length);

      // Enter → 确认, Esc → 取消, 失焦 → 确认
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          confirmRename(target, input.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancelRename(target);
        } else if (e.key === 'Tab') {
          // Tab → 确认当前，重命名下一个
          e.preventDefault();
          confirmRename(target, input.value).then(() => {
            const nextIdx = idx + 1;
            const nextList = getDisplayFiles();
            if (nextIdx < nextList.length) {
              selectedCol = nextIdx;
              updateUI();
              startRename(nextList[nextIdx]);
            }
          });
        }
      });

      input.addEventListener('blur', () => {
        // 延迟处理，避免与 click 事件冲突
        setTimeout(() => {
          if (isRenaming && renamingFileId === target.id) {
            confirmRename(target, input.value);
          }
        }, 100);
      });

      // 阻止点击 input 时的文件选中逻辑
      input.addEventListener('click', (e) => e.stopPropagation());
    };

    const confirmRename = async (file, newName) => {
      if (!isRenaming) return;
      isRenaming = false;
      renamingFileId = null;

      // 二次确认对象仍是最新的 (startRename 之后可能发生过重新读盘)
      file = files.find(f => f.id === file.id) || file;

      newName = newName.trim();

      // 空名 → 取消
      if (!newName || newName === file.name) {
        cancelRename(file);
        return;
      }

      // 非法字符 / 纯点号 → 拒绝 (否则相对路径会被拆坏, 或指向当前/上级目录)
      if (INVALID_NAME_RE.test(newName) || newName === '.' || newName === '..') {
        cancelRename(file);
        showModal('⚠️', FastTXTI18n.t('modal.renameFailed'), FastTXTI18n.t('modal.renameInvalid'), [
          { text: FastTXTI18n.t('modal.ok'), class: 'primary', action: closeModal }
        ]);
        return;
      }

      // 检查重名（同目录下不能有同名项; 文件与文件夹共用一层命名空间）
      const currentFiles = file.parentPath
        ? files.filter(f => !f.deleted && f.parentPath === file.parentPath && f.id !== file.id)
        : files.filter(f => !f.deleted && !f.parentPath && f.id !== file.id);
      const duplicate = currentFiles.some(f => f.name === newName);
      if (duplicate) {
        showModal('⚠️', FastTXTI18n.t('modal.renameFailed'), FastTXTI18n.t('modal.renameExists', { name: newName }), [
          { text: FastTXTI18n.t('modal.ok'), class: 'primary', action: closeModal }
        ]);
        cancelRename(file);
        return;
      }

      const api = fsAPI();
      if (api) {
        const oldPath = file.parentPath ? `${file.parentPath}/${file.name}` : file.name;
        const newPath = file.parentPath ? `${file.parentPath}/${newName}` : newName;
        const ok = await api.rename(oldPath, newPath);
        if (ok === false) {
          cancelRename(file);
          showModal('⚠️', FastTXTI18n.t('modal.renameFailed'), FastTXTI18n.t('modal.renameDiskError', { name: file.name }), [
            { text: FastTXTI18n.t('modal.ok'), class: 'primary', action: closeModal }
          ]);
          return;
        }
      }

      const oldId = file.id;
      file.name = newName;
      file.id = file.parentPath ? `${file.parentPath}/${newName}` : newName;
      // content 缓存清空，下次打开时从磁盘重新读取
      file.content = null;

      // 文件夹改名 → 里面的条目 id / parentPath 全是路径拼的, 必须一起改
      // (否则点进去读到的是旧路径, 表现为"文件夹空了")
      if (file.isFolder && oldId !== file.id) {
        for (const child of files) {
          if (child.parentPath !== oldId) continue;
          child.parentPath = file.id;
          child.id = `${file.id}/${child.name}`;
        }
        if (isFolderMode && currentFolderPath === oldId) currentFolderPath = file.id;
      }

      await saveFiles();
      playSound('OK');
      updateUI();
    };

    const cancelRename = (file) => {
      isRenaming = false;
      renamingFileId = null;
      // 恢复文件名显示
      const list = getDisplayFiles();
      const idx = list.findIndex(f => f.id === file.id);
      const cards = fileList.querySelectorAll('.ftxt-file-card');
      const card = cards[idx];
      if (card) {
        const nameEl = card.querySelector('.file-name');
        if (nameEl) {
          // 移除 input，恢复原始文本
          const input = nameEl.querySelector('.file-rename-input');
          if (input) {
            nameEl.removeChild(input);
          }
          nameEl.textContent = file.name;
        }
      }
      playSound('click');
    };

    let openingFile = false;
    const openFile = async (file) => {
      if (file.deleted) {
        await restoreFile(file);
        return;
      }

      // 文件夹 → 进入文件夹
      if (file.isFolder) {
        enterFolder(file);
        return;
      }

      const api = fsAPI();
      if (!api || openingFile || editingFile) return;
      const host = window.hundun?.host;
      openingFile = true;
      try {
        if (host?.setEditing && !(await host.setEditing(true))) {
          showToast('!', FastTXTI18n.t('status.syncBusy'));
          return;
        }
        await openLibraryEditor(file, api);
      } finally {
        openingFile = false;
        if (!editingFile) await host?.setEditing?.(false);
      }
    };

    const openLibraryEditor = async (file, api) => {
      // 始终从磁盘读取最新内容（不信任缓存，防止旧数据覆盖新编辑）
      const subPath = file.parentPath ? `${file.parentPath}/${file.name}` : file.name;
      const diskContent = await api.readFile(subPath);
      file.content = diskContent !== null ? diskContent : '';
      editorContent = file.content;

      // 加载书签
      await loadBookmarksFromDisk(subPath);

      // 初始化撤销/重做历史
      undoStack = [editorContent];
      redoStack = [];

      playSound('OK');
      editingFile = file;
      currentView = 'editor';
      // 更新编辑器标题
      editorTitle.textContent = file.name;
      editorIcon.textContent = file.name.endsWith('.md') ? '📝' : '📄';
      // Reset find bar state
      findBarVisible = false;
      findBar.style.display = 'none';
      findMatches = [];
      findCurrentIdx = -1;
      // Markdown 文件 → 初始化浏览模式 (默认实时渲染); 其他 → 标准视图
      if (typeof initMdForCurrentFile === 'function') initMdForCurrentFile();
      updateUI();
      // 立即将内容写入 textarea（避免异步时序导致空内容覆盖磁盘数据）
      editorTextarea.value = editorContent;
      renderEditorStatus();
      renderLineNumbers();
      
      // 跳转到第一个书签位置
      const bookmarkLines = Object.keys(bookmarks).map(Number).sort((a, b) => a - b);
      
      // 先 focus，再滚动到书签 (focus 会滚到光标末尾，所以必须在 focus 之后重新滚)
      setTimeout(() => {
        if (typeof isMdBrowse === 'function' && isMdBrowse()) {
          // 浏览模式: 主 textarea 隐藏, 书签跳到对应渲染块
          if (bookmarkLines.length > 0) scrollMdToLine(bookmarkLines[0]);
          return;
        }
        editorTextarea.focus();
        if (bookmarkLines.length > 0) {
          const firstBookmarkLine = bookmarkLines[0];
          const lineHeight = editorFontSize * 1.8;
          const scrollTo = (firstBookmarkLine - 1) * lineHeight;
          editorTextarea.scrollTop = scrollTo;
          renderLineNumbers();
        }
      }, 0);
    };

    // ========== Delete to Trash (统一入口: 键盘 Delete / 拖入垃圾桶) ==========
    // 删除文件 → 平铺移入 .trash/<唯一名>; 不再保留文件夹归属/路径, 恢复时回到 file/ 根目录
    const deleteFileToTrash = async (file) => {
      const api = fsAPI();
      if (!api) {
        // fallback: 无磁盘 API，仅内存标记
        file.deleted = true;
        saveFiles();
        updateUI();
        return;
      }
      await runFsOp(async () => {
        try {
          await api.mkdir(TRASH_DIR);
          const diskName = await pickFreeName(TRASH_DIR, file.name); // 磁盘不存在为目标, 防覆盖
          await api.rename(getRelPath(file), `${TRASH_DIR}/${diskName}`);
        } catch (err) {
          console.error('[FastTXT] move to trash failed:', err);
          showModal('⚠️', FastTXTI18n.t('modal.trashFailed'), FastTXTI18n.t('modal.trashCannotMove', { name: file.name }), [
            { text: FastTXTI18n.t('modal.ok'), class: 'primary', action: closeModal }
          ]);
          playSound('error');
          return;
        }
        await finalizeFsChange('exit');
      });
    };

    // ========== 文件夹删除 (不保留文件夹/路径, 内容平铺入回收站) ==========
    // 空文件夹 → 直接物理删除; 非空 → 弹警告, 确认后把文件夹内所有文件(含子目录, 递归)逐个
    // 移入 .trash/ 平铺存放, 最后删除已搬空的文件夹树; 恢复时每个文件回到 file/ 根目录
    const deleteFolderToTrash = async (folderFile) => {
      const api = fsAPI();
      if (!api) {
        folderFile.deleted = true;
        saveFiles();
        updateUI();
        return;
      }
      const rel = getRelPath(folderFile);
      const relFiles = await collectFolderFiles(rel);
      if (relFiles.length > 0) {
        showModal('⚠️', FastTXTI18n.t('modal.deleteFolder'),
          FastTXTI18n.t('modal.deleteFolderConfirm', { name: folderFile.name, count: relFiles.length }), [
          { text: FastTXTI18n.t('modal.cancel'), class: 'secondary', action: closeModal },
          { text: FastTXTI18n.t('modal.deleteFolderBtn'), class: 'danger', action: () => { closeModal(); performFolderDelete(folderFile, relFiles); } }
        ]);
        playSound('click');
        return;
      }
      // 空文件夹 → 直接物理删除
      await runFsOp(async () => {
        try {
          await api.deleteFile(rel);
        } catch (err) {
          console.error('[FastTXT] delete empty folder failed:', err);
          showModal('⚠️', FastTXTI18n.t('modal.deleteFailed'), FastTXTI18n.t('modal.deleteCannotFolder', { name: folderFile.name }), [
            { text: FastTXTI18n.t('modal.ok'), class: 'primary', action: closeModal }
          ]);
          playSound('error');
          return;
        }
        await finalizeFsChange('exit');
      });
    };

    // 收集文件夹内所有文件 (任意深度, 跳过隐藏项), 返回相对路径数组
    const collectFolderFiles = async (rel) => {
      const api = fsAPI();
      const out = [];
      if (!api) return out;
      let entries = [];
      try { entries = await readFileEntries(api, rel); } catch (_) { return out; }
      for (const en of entries) {
        const subRel = `${rel}/${en.name}`;
        if (en.isDirectory) {
          out.push(...await collectFolderFiles(subRel));
        } else {
          out.push(subRel);
        }
      }
      return out;
    };

    // 确认后的级联删除: 逐个搬移文件入回收站 → 全部成功后删除空文件夹树
    const performFolderDelete = async (folderFile, relFiles) => {
      const api = fsAPI();
      if (!api) return;
      await runFsOp(async () => {
        await api.mkdir(TRASH_DIR);
        let moved = 0;
        for (const relPath of relFiles) {
          const name = relPath.split('/').pop();
          try {
            const diskName = await pickFreeName(TRASH_DIR, name); // 逐个取磁盘上不存在的名字
            await api.rename(relPath, `${TRASH_DIR}/${diskName}`);
            moved++;
          } catch (err) {
            console.warn('[FastTXT] move file to trash failed:', relPath, err);
          }
        }
        // 仅当所有文件都搬移成功, 且文件夹内确实无残留文件时, 才删除文件夹树
        // (二次核对避免确认期间有新文件进入文件夹而被误删)
        let folderRemoved = false;
        const folderRel = getRelPath(folderFile);
        const remaining = (await collectFolderFiles(folderRel)).length;
        if (moved === relFiles.length && remaining === 0) {
          try {
            await api.deleteFile(folderRel);
            folderRemoved = true;
          } catch (err) {
            console.warn('[FastTXT] remove folder tree failed:', err);
          }
        }
        if (moved !== relFiles.length || !folderRemoved) {
          const msg = folderRemoved 
            ? FastTXTI18n.t('modal.deleteIncompleteMsg', { moved, total: relFiles.length })
            : FastTXTI18n.t('modal.deleteIncompleteMsg', { moved, total: relFiles.length }) + ' ' + FastTXTI18n.t('modal.deleteIncompleteRemain', { n: remaining });
          showModal('⚠️', FastTXTI18n.t('modal.deleteIncomplete'), msg, [
            { text: FastTXTI18n.t('modal.ok'), class: 'primary', action: closeModal }
          ]);
          playSound('error');
        }
        await finalizeFsChange('exit');
      });
    };

    const restoreFile = async (file) => {
      playSound('click');
      const api = fsAPI();
      if (!api) {
        file.deleted = false;
        saveFiles();
        updateUI();
        return;
      }
      // 恢复: 直接移回 file/ 根目录 (平铺); 根目录已有同名项 → 自动 +1 递增改名
      await runFsOp(async () => {
        const diskName = file.diskName || file.name; // .trash 下的实际磁盘名
        try {
          const targetName = await pickFreeName('', file.name); // 目标必须磁盘上不存在
          await api.rename(`${TRASH_DIR}/${diskName}`, targetName);
        } catch (err) {
          console.error('[FastTXT] restore failed:', err);
          showModal('⚠️', FastTXTI18n.t('modal.restoreFailed'), FastTXTI18n.t('modal.restoreCannot', { name: file.name }), [
            { text: FastTXTI18n.t('modal.ok'), class: 'primary', action: closeModal }
          ]);
          playSound('error');
          return;
        }
        await finalizeFsChange('OK');
      });
    };

    // ========== Ctrl+X: 剪切当前行 ==========
    const cutCurrentLine = () => {
      const textarea = editorTextarea;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const content = editorContent;

      // 找到当前行的起始和结束位置
      let lineStart = content.lastIndexOf('\n', start - 1) + 1;
      let lineEnd = content.indexOf('\n', start);
      if (lineEnd === -1) lineEnd = content.length;

      // 如果有选中文本，只剪切选中部分
      if (start !== end) {
        const selectedText = content.substring(start, end);
        navigator.clipboard.writeText(selectedText);
        editorContent = content.substring(0, start) + content.substring(end);
        textarea.value = editorContent;
        textarea.selectionStart = textarea.selectionEnd = start;
      } else {
        // 剪切整行
        const lineText = content.substring(lineStart, lineEnd);
        navigator.clipboard.writeText(lineText);
        // 如果是最后一行且前面有换行符，删除换行符
        if (lineEnd === content.length && lineStart > 0) {
          editorContent = content.substring(0, lineStart - 1);
        } else {
          editorContent = content.substring(0, lineStart) + content.substring(lineEnd);
        }
        textarea.value = editorContent;
        textarea.selectionStart = textarea.selectionEnd = lineStart;
      }

      renderEditorStatus();
      renderLineNumbers();
    };

    // ========== Ctrl+D: 复制当前行到下一行 ==========
    const duplicateCurrentLine = () => {
      const textarea = editorTextarea;
      const start = textarea.selectionStart;
      const content = editorContent;

      // 找到当前行的起始和结束位置
      let lineStart = content.lastIndexOf('\n', start - 1) + 1;
      let lineEnd = content.indexOf('\n', start);
      if (lineEnd === -1) lineEnd = content.length;

      // 如果有选中文本，复制选中部分到下一行
      if (textarea.selectionStart !== textarea.selectionEnd) {
        const selectedText = content.substring(textarea.selectionStart, textarea.selectionEnd);
        const insertPos = textarea.selectionEnd;
        const newline = insertPos < content.length ? '\n' : '';
        editorContent = content.substring(0, insertPos) + newline + selectedText + content.substring(insertPos);
        textarea.value = editorContent;
        textarea.selectionStart = textarea.selectionEnd = insertPos + newline.length + selectedText.length;
      } else {
        // 复制整行到下一行
        const lineText = content.substring(lineStart, lineEnd);
        if (lineEnd === content.length) {
          // 文件末尾：追加换行 + 重复行
          editorContent = content + '\n' + lineText;
          textarea.value = editorContent;
          textarea.selectionStart = textarea.selectionEnd = content.length + 1 + lineText.length;
        } else {
          // 非末尾：在下一行插入
          const insertPos = lineEnd + 1;
          editorContent = content.substring(0, insertPos) + lineText + '\n' + content.substring(insertPos);
          textarea.value = editorContent;
          textarea.selectionStart = textarea.selectionEnd = insertPos + lineText.length + 1;
        }
      }

      renderEditorStatus();
      renderLineNumbers();
    };

    // ========== 撤销/重做 ==========
    // 不变式: undoStack 存放"历史状态" (当前内容之前的每一版), 当前内容单独保存。
    // 变化发生前 pushUndoState() 把"变化前的内容"压栈。
    // 修正 (2026-09-30): 原实现 pop 后再读新栈顶会一次跳过两个状态 (差一 bug),
    // 现改为 "当前内容进重做栈 → pop 历史状态直接恢复"。
    const pushUndoState = () => {
      // 保存当前状态到撤销栈
      if (undoStack.length === 0 || undoStack[undoStack.length - 1] !== editorContent) {
        undoStack.push(editorContent);
        if (undoStack.length > MAX_UNDO) undoStack.shift();
        // 新操作清空重做栈
        redoStack = [];
      }
    };

    const undo = () => {
      if (undoStack.length === 0) return;
      redoStack.push(editorContent);   // 当前状态交给重做栈
      editorContent = undoStack.pop(); // 恢复上一历史状态
      editorTextarea.value = editorContent;
      renderEditorStatus();
      renderLineNumbers();
      if (typeof refreshMdAfterExternalChange === 'function') refreshMdAfterExternalChange();
    };

    const redo = () => {
      if (redoStack.length === 0) return;
      undoStack.push(editorContent);   // 当前状态压回撤销栈
      editorContent = redoStack.pop(); // 恢复重做状态
      editorTextarea.value = editorContent;
      renderEditorStatus();
      renderLineNumbers();
      if (typeof refreshMdAfterExternalChange === 'function') refreshMdAfterExternalChange();
    };

    /**
     * 打开外部文档 (决策80): 宿主通过系统「打开方式」交来的文件, 原位读写。
     * 与 openFile 共用编辑器初始化流程, 但不进 files[]、不写书签 / 排序文件。
     */
    const openExternalDocument = async (absolutePath, content) => {
      const doc = createExternalDoc(absolutePath, content);

      undoStack = [doc.content];
      redoStack = [];
      bookmarks = {};

      playSound('OK');
      editingFile = doc;
      currentView = 'editor';
      editorTitle.textContent = doc.name;
      editorIcon.textContent = doc.name.endsWith('.md') ? '📝' : '📄';
      findBarVisible = false;
      findBar.style.display = 'none';
      findMatches = [];
      findCurrentIdx = -1;
      if (typeof initMdForCurrentFile === 'function') initMdForCurrentFile();
      updateUI();
      editorTextarea.value = doc.content;
      editorContent = doc.content;
      renderEditorStatus();
      renderLineNumbers();
      setTimeout(() => {
        if (typeof isMdBrowse === 'function' && isMdBrowse()) return;
        editorTextarea.focus();
      }, 0);
    };

    const closeEditor = async () => {
      // 外部文档 (决策80): Esc / 关闭按钮 = 保存并退出文件模式, 不回文件列表
      if (isExternalDoc(editingFile)) {
        if (findBarVisible) closeFindBar();
        await exitExternalDoc();
        return;
      }
      // Close find bar if open
      if (findBarVisible) {
        closeFindBar();
      }
      if (editingFile) {
        const api = fsAPI();
        const newContent = editorContent;
        editingFile.content = newContent;
        // 写入磁盘（使用完整路径）
        if (api) {
          const subPath = editingFile.parentPath ? `${editingFile.parentPath}/${editingFile.name}` : editingFile.name;
          if ((await api.writeFile(subPath, newContent)) === false) {
            showToast('!', FastTXTI18n.t('status.saveFailed'));
            return false;
          }
        }
        await saveFiles();
      }
      playSound('exit');
      currentView = 'main';
      editingFile = null;
      await window.hundun?.host?.setEditing?.(false);
      if (typeof resetMdEditor === 'function') resetMdEditor();
      updateUI();
    };

    // ========== External File Import ==========
    // 导入已迁移到 js/importer.js (决策58): 与 Music 同一套规范 —— 主进程字节级复制 +
    // 重名加序号 + 移动语义 + 批量成功/失败回报 + Linux uri-list 兜底 + 文件夹展开。
    // 旧的 FileReader 重写盘 / 渲染层 unlinkSync 已移除 (会丢 BOM、覆盖重名、写失败仍删源)。
