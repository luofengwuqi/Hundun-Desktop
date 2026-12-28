    // ========== Event Listeners ==========
    // 外部文件拖入由 js/importer.js 在 document 捕获阶段统一接管 (决策58)。
    // 下方 fileList / trashZone / shredderZone 的监听只处理应用内拖拽 (排序 / 回收站 / 粉碎)。

    // Search
    searchInput.addEventListener('focus', () => { isSearchFocused = true; updateUI(); });
    searchInput.addEventListener('input', (e) => { searchQuery = e.target.value; selectedCol = 0; updateUI(); });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        searchInput.value = ''; searchQuery = ''; searchInput.blur(); isSearchFocused = false; updateUI();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation();
        searchInput.blur(); isSearchFocused = false; selectedRow = 0; selectedCol = 0;
        playSound('click'); updateUI();
      } else if (e.key === 'Backspace' && searchInput.value === '') {
        e.preventDefault(); e.stopPropagation();
      } else { e.stopPropagation(); }
    });
    searchInput.addEventListener('blur', () => {
      setTimeout(() => { if (document.activeElement !== searchInput) { isSearchFocused = false; updateUI(); } }, 150);
    });

    // File list drag
    fileList.addEventListener('dragover', handleListDragOver);
    fileList.addEventListener('drop', handleListDrop);
    fileList.addEventListener('click', (e) => {
      const card = e.target.closest('.fcmd-file-card');
      if (!card || !fileList.contains(card)) return;
      const file = files.find(entry => entry.id === card.dataset.fileId);
      if (!file) return;
      if (e.target.closest('.file-rename-btn')) {
        e.stopPropagation();
        if (!isTrashMode) startRename(file);
        return;
      }
      handleFileClick(file);
    });
    fileList.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.fcmd-file-card');
      if (!card || !fileList.contains(card)) return;
      const file = files.find(entry => entry.id === card.dataset.fileId);
      if (file) handleFileDragStart(e, file);
    });
    fileList.addEventListener('dragend', () => handleFileDragEnd());

    // Trash zone
    trashZone.addEventListener('dragover', (e) => { e.preventDefault(); isTrashDragOver = true; trashZone.classList.add('drag-over'); });
    trashZone.addEventListener('dragleave', () => { isTrashDragOver = false; trashZone.classList.remove('drag-over'); });
    trashZone.addEventListener('drop', handleTrashDrop);

    // Shredder zone
    shredderZone.addEventListener('dragover', (e) => { e.preventDefault(); isShredderDragOver = true; shredderZone.classList.add('drag-over'); });
    shredderZone.addEventListener('dragleave', () => { isShredderDragOver = false; shredderZone.classList.remove('drag-over'); });
    shredderZone.addEventListener('drop', handleShredderDrop);

    // Close buttons
    closeBtn.addEventListener('click', returnToParent);

    // Modal overlay click to close
    modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });
    createMenuOverlay.addEventListener('click', (e) => { if (e.target === createMenuOverlay) closeCreateMenu(); });

    // 创建菜单选项 (按钮由 renderCreateMenu 按平台动态生成并各自绑定点击)
    createMenuCancel.addEventListener('click', closeCreateMenu);

    // Global keyboard
    document.addEventListener('keydown', handleKeydown);
