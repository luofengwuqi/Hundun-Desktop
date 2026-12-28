    // ========== UI Render ==========
    const updateUI = () => {
      if (currentView === 'main') {
        viewMain.style.display = '';
        viewEditor.style.display = 'none';
        // Close find bar when leaving editor
        if (findBarVisible) {
          findBarVisible = false;
          findBar.style.display = 'none';
        }
        // 面包屑
        if (isFolderMode) {
          folderBreadcrumb.style.display = '';
          breadcrumbPath.textContent = `📁 ${currentFolderPath}`;
        } else {
          folderBreadcrumb.style.display = 'none';
        }
        // 搜索框聚焦视觉状态
        document.querySelector('.ftxt-search').classList.toggle('search-focused', isSearchFocused);
        renderFileList();
        renderFooter();
        updateFooterInfo();
        updateTrashShredderZones();
      } else if (currentView === 'editor') {
        viewMain.style.display = 'none';
        viewEditor.style.display = '';
        renderEditorStatus();
        renderLineNumbers();
      }
      clampSelection();
    };

    let renderedFileIds = null;
    let selectedFileCard = null;
    let draggingFileCard = null;

    const renderFileList = () => {
      const list = getDisplayFiles();

      // 重命名中不重建 DOM（保留 input 元素）
      if (isRenaming) {
        updateFileListSelection(list);
        return;
      }

      // 仅当现有卡片集合与目标列表【数量+顺序+id】完全一致时增量更新选中态；
      // 否则(切垃圾桶/文件夹、搜索、排序、删除恢复等导致内容变化)完整重建 DOM，
      // 避免卡片残留上一视图的 DELETED 徽标/图标/删除样式(表现为"正常文件显示为已删除")
      let sameSet = renderedFileIds !== null && renderedFileIds.length === list.length;
      if (sameSet) {
        for (let i = 0; i < list.length; i++) {
          if (renderedFileIds[i] !== list[i].id) {
            sameSet = false;
            break;
          }
        }
      }
      if (!sameSet) {
        rebuildFileListDOM(list);
      } else {
        // 只更新选中状态
        updateFileListSelection(list);
      }
    };

    const rebuildFileListDOM = (list) => {
      selectedFileCard = null;
      draggingFileCard = null;
      renderedFileIds = list.map(file => file.id);

      if (list.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'ftxt-empty';
        const emptyText = isTrashMode 
          ? FastTXTI18n.t('empty.trash') 
          : isFolderMode 
            ? FastTXTI18n.t('empty.folder', { folder: currentFolderPath }) 
            : FastTXTI18n.t('empty.root');
        const emptyHint = isTrashMode || isFolderMode ? '' : FastTXTI18n.t('empty.hint');
        emptyDiv.innerHTML = `
          <div class="empty-icon">📁</div>
          <div class="empty-text">${emptyText}</div>
          <div class="empty-hint">${emptyHint}</div>
        `;
        fileList.replaceChildren(emptyDiv);
        return;
      }

      let html = '';
      for (let idx = 0; idx < list.length; idx++) {
        const file = list[idx];
        let icon = '📄';
        if (file.isFolder) icon = '📁';
        else if (file.name.endsWith('.md')) icon = '📝';
        const classes = ['ftxt-file-card'];
        if (selectedRow === 0 && selectedCol === idx && !isSearchFocused) classes.push('selected');
        if (dragFileId === file.id) classes.push('dragging');
        if (file.deleted) classes.push('is-deleted');
        html += `<div class="${classes.join(' ')}" draggable="true" data-file-id="${escapeAttr(file.id)}">` +
          `<div class="file-icon">${icon}</div>` +
          `<div class="file-info"><div class="file-name">${escapeHtml(file.name)}</div></div>` +
          (file.deleted ? `<div class="file-deleted-badge">${FastTXTI18n.t('file.deleted')}</div>` : '') +
          `<button class="file-rename-btn" title="${escapeAttr(FastTXTI18n.t('file.rename'))}">✎</button>` +
          '</div>';
      }
      fileList.innerHTML = html;
      updateFileListSelection(list);
    };

    const updateFileListSelection = (list) => {
      const selectedIdx = selectedRow === 0 && !isSearchFocused ? selectedCol : -1;
      const nextSelected = fileList.children[selectedIdx] || null;
      if (nextSelected !== selectedFileCard) {
        selectedFileCard?.classList.remove('selected');
        nextSelected?.classList.add('selected');
        selectedFileCard = nextSelected;
      }

      const dragIdx = dragFileId && renderedFileIds ? renderedFileIds.indexOf(dragFileId) : -1;
      const nextDragging = dragIdx >= 0 ? (fileList.children[dragIdx] || null) : null;
      if (nextDragging !== draggingFileCard) {
        draggingFileCard?.classList.remove('dragging');
        nextDragging?.classList.add('dragging');
        draggingFileCard = nextDragging;
      }
    };

    const renderFooter = () => {
      const btns = getFooterButtons();

      // 如果按钮数量变了，重建 DOM
      const existingBtns = footerButtons.querySelectorAll('.footer-btn');
      if (existingBtns.length !== btns.length) {
        rebuildFooterDOM(btns);
      } else {
        // 只更新选中状态
        updateFooterSelection(btns);
      }
    };

    const rebuildFooterDOM = (btns) => {
      footerButtons.innerHTML = '';

      btns.forEach((btn, idx) => {
        const el = document.createElement('button');
        el.className = 'footer-btn ' + btn.id + '-btn';
        if (btn.id === 'trash' && isTrashMode) el.classList.add('active');
        if (selectedRow === 1 && selectedCol === idx) el.classList.add('btn-focused');
        el.title = btn.title;
        el.innerHTML = `<span class="btn-icon">${btn.icon}</span>`;
        el.addEventListener('click', () => {
          isSearchFocused = false;
          // 手柄式两步：第一次点击只选中（信息栏显示按钮名），再点一次才执行。
          // 与母程序卡带「选中 → Enter 插入」的行为保持一致，也避免误触设置/粉碎。
          const alreadySelected = selectedRow === 1 && selectedCol === idx;
          selectedRow = 1;
          selectedCol = idx;
          if (!alreadySelected) {
            playSound('click');
            updateUI();
            return;
          }
          btn.action();
          updateUI();
        });
        footerButtons.appendChild(el);
      });
    };

    const updateFooterSelection = (btns) => {
      const elements = footerButtons.querySelectorAll('.footer-btn');
      elements.forEach((el, idx) => {
        const btn = btns[idx];
        if (!btn) return;
        const isFocused = selectedRow === 1 && selectedCol === idx;
        const wasFocused = el.classList.contains('btn-focused');
        if (isFocused !== wasFocused) {
          el.classList.toggle('btn-focused', isFocused);
        }
        const isActive = (btn.id === 'trash' && isTrashMode) || (btn.id === 'folder' && isFolderMode);
        const wasActive = el.classList.contains('active');
        if (isActive !== wasActive) {
          el.classList.toggle('active', isActive);
        }
      });
    };

    const updateFooterInfo = () => {
      const deleted = getDeletedFiles();
      if (isTrashMode) {
        fileCountEl.textContent = FastTXTI18n.t('footer.deleted', { count: deleted.length });
        trashCountEl.style.display = 'none';
      } else if (isFolderMode) {
        const inFolder = getFilesInCurrentFolder();
        fileCountEl.textContent = FastTXTI18n.t('footer.inFolder', { count: inFolder.length, folder: currentFolderPath });
        trashCountEl.style.display = 'none';
      } else {
        const rootCount = getRootFiles().length;
        fileCountEl.textContent = FastTXTI18n.t('footer.files', { count: rootCount });
        trashCountEl.style.display = 'none';
      }
    };

    const updateTrashShredderZones = () => {
      trashZone.style.display = (isTrashMode || isFolderMode) ? 'none' : '';
      shredderZone.style.display = isTrashMode ? '' : 'none';
      emptyTrashBtn.style.display = isTrashMode ? '' : 'none';
    };

    const lineNumberTrack = document.createElement('div');
    lineNumberTrack.className = 'line-number-track';
    lineNumbers.appendChild(lineNumberTrack);
    const lineNumberCards = new Map();
    let lineNumberHeight = 0;
    let lineNumberCount = 0;
    let lineNumberFrame = 0;

    const updateLineBookmark = (lineEl, lineNum, marked) => {
      lineEl.classList.toggle('has-bookmark', marked);
      lineEl.textContent = marked ? '' : lineNum;
      if (marked) {
        const dot = document.createElement('div');
        dot.className = 'bookmark-dot';
        lineEl.appendChild(dot);
      }
    };

    const renderLineNumbers = () => {
      const viewport = lineNumbers.clientHeight;
      if (!viewport) return;
      const count = getLineCount();
      const lineHeight = Math.floor(editorFontSize * 1.8 * 64) / 64;
      const resized = lineHeight !== lineNumberHeight;
      if (resized || lineNumberCount !== count) {
        lineNumberTrack.style.height = `${lineHeight * count}px`;
        lineNumberHeight = lineHeight;
        lineNumberCount = count;
      }
      lineNumbers.scrollTop = editorTextarea.scrollTop;
      const scrollTop = lineNumbers.scrollTop;
      const start = Math.max(1, Math.floor(scrollTop / lineHeight) - 2);
      const end = Math.min(count, Math.ceil((scrollTop + viewport) / lineHeight) + 3);
      for (const [line, node] of lineNumberCards) {
        if (line >= start && line <= end) continue;
        node.remove();
        lineNumberCards.delete(line);
      }
      for (let line = start; line <= end; line++) {
        const marked = !!bookmarks[line];
        let node = lineNumberCards.get(line);
        if (!node) {
          node = document.createElement('div');
          node.className = 'line-num';
          node.dataset.line = line;
          node.addEventListener('click', () => toggleBookmark(line, node));
          updateLineBookmark(node, line, marked);
          lineNumberCards.set(line, node);
          lineNumberTrack.appendChild(node);
          node.style.top = `${(line - 1) * lineHeight}px`;
          node.style.height = `${lineHeight}px`;
        } else {
          if (resized) {
            node.style.top = `${(line - 1) * lineHeight}px`;
            node.style.height = `${lineHeight}px`;
          }
          if (node.classList.contains('has-bookmark') !== marked) updateLineBookmark(node, line, marked);
        }
      }
    };

    const scheduleLineNumbersRender = () => {
      if (lineNumberFrame) return;
      lineNumberFrame = requestAnimationFrame(() => {
        lineNumberFrame = 0;
        renderLineNumbers();
      });
    };

    new ResizeObserver(renderLineNumbers).observe(lineNumbers);

    const toggleBookmark = async (lineNum, lineEl) => {
      if (bookmarks[lineNum]) delete bookmarks[lineNum];
      else bookmarks[lineNum] = true;
      updateLineBookmark(lineEl, lineNum, !!bookmarks[lineNum]);
      playSound('click');
      // 持久化书签
      const filePath = editingFile ? (editingFile.parentPath ? `${editingFile.parentPath}/${editingFile.name}` : editingFile.name) : null;
      await saveBookmarksToDisk(filePath);
    };

    let _statusWordTimer = null; // 字数统计防抖定时器
    const renderEditorStatus = () => {
      statusLines.textContent = FastTXTI18n.t('status.lines', { n: getLineCount() });
      statusChars.textContent = FastTXTI18n.t('status.chars', { n: editorContent.length });
      // Word count (防抖: 大文件避免每次击键全量 split)
      if (_statusWordTimer) clearTimeout(_statusWordTimer);
      _statusWordTimer = setTimeout(() => {
        _statusWordTimer = null;
        const words = editorContent.trim() ? editorContent.trim().split(/\s+/).length : 0;
        statusWords.textContent = FastTXTI18n.t('status.words', { n: words });
      }, 200);
      statusType.textContent = editingFile && editingFile.name.endsWith('.md') ? FastTXTI18n.t('status.markdown') : FastTXTI18n.t('status.plainText');
    };

    const escapeHtml = (str) => str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const escapeAttr = (str) => escapeHtml(String(str)).replace(/"/g, '&quot;').replace(/'/g, '&#39;');

    // ========== Selection Clamping ==========
    const clampSelection = () => {
      if (currentView === 'main') {
        const list = getDisplayFiles();
        if (isSearchFocused) {
          // 搜索框聚焦时不需要clamp文件列表
          return;
        }
        if (selectedRow === 0) {
          // 仅在文件行时 clamp 文件列表
          if (list.length === 0) {
            selectedCol = 0;
          } else if (selectedCol >= list.length) {
            selectedCol = list.length - 1;
          }
          if (selectedCol < 0) selectedCol = 0;
        }
        if (selectedRow === 1) {
          const btns = getFooterButtons();
          if (selectedCol >= btns.length) selectedCol = btns.length - 1;
          if (selectedCol < 0) selectedCol = 0;
        }
      }
    };
