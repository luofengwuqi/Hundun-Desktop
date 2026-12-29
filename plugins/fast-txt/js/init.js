    // ========== Init ==========
    const init = async () => {
      // 窗口按钮先绑定 (不依赖后续异步初始化, 避免 fs 初始化失败时按钮失效)
      setupPinButton();
      setupMinButton();
      // 外部文件拖入导入 (决策58): 捕获阶段监听, 不依赖后续异步初始化
      setupDragImport();

      const api = fsAPI();
      if (api) {
        // 确保回收站目录存在
        await api.mkdir(TRASH_DIR);
        // 创建默认文件（如果目录为空）
        await createDefaultFiles();
        // 从磁盘加载文件列表
        await loadFilesFromDisk();
      } else {
        // 无 fs API 时的 fallback（不应发生）
        files = [];
      }

      // 系统「打开方式」(决策77): 列表就绪后再打开宿主送来的文件,
      // 并订阅后续的打开请求 (窗口一直开着、用户又开了另一个文件)
      setupHostOpenFile();
      if (initialHostFile) {
        await openFromHost(initialHostFile);
      }

      // 加载本地主题设置
      loadTheme();

      // 绑定主题切换拨动开关
      const themeToggle = document.getElementById('themeToggle');
      const themeToggleEditor = document.getElementById('themeToggleEditor');
      if (themeToggle) {
        themeToggle.addEventListener('click', toggleTheme);
      }
      if (themeToggleEditor) {
        themeToggleEditor.addEventListener('click', toggleTheme);
      }


      updateUI();

      // 启动自动保存定时器 (每5秒)
      startAutoSaveTimer();

      // 添加 beforeunload 事件监听，窗口关闭前保存文档
      window.addEventListener('beforeunload', handleBeforeUnload);

      if (window.hundun?.host?.onSyncPrepare) {
        window.hundun.host.onSyncPrepare(async () => {
          if (openingFile) return { ok: false };
          if (editingFile && currentView === 'editor') {
            if (await closeEditor() === false) return { ok: false, message: FastTXTI18n.t('status.saveFailed') };
          }
          return { ok: true };
        });
      }
      window.hundun?.host?.onSyncRefresh?.(async () => {
        if (currentView !== 'main' || openingFile) return;
        await loadFilesFromDisk();
        if (currentView === 'main') updateUI();
      });

      // 同步母程序主题（如果可用，且本地无设置则使用母程序主题）
      if (window.hundun && window.hundun.host) {
        const savedTheme = localStorage.getItem('fasttxt-theme');
        if (!savedTheme) {
          window.hundun.host.getTheme().then(applyTheme);
        }
        window.hundun.host.onThemeChange((theme) => {
          // 仅在本地无设置时同步母程序主题
          if (!localStorage.getItem('fasttxt-theme')) {
            applyTheme(theme);
          }
        });
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
