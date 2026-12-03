    // ========== 系统「打开方式」(决策77) ==========
    // 用户在操作系统里选「用 HundunDesktop 打开 <文件>」时, 母程序会把文件搬进本插件的
    // 数据目录, 再把相对路径交过来:
    //   启动时就带来 → hundun.openFile.getInitialPath()
    //   窗口已开着又打开一个 → hundun.openFile.onOpen(cb)
    // 这里只负责"在文件列表里找到它, 然后像用户点击一样打开"。
    // 找不到 (被删/被改名) 就退回列表 + 提示, 不能把界面卡在半路。

    const hostRelPath = (file) => (file.parentPath ? `${file.parentPath}/${file.name}` : file.name);

    const findFileByRelPath = (relPath) =>
      files.find((f) => !f.deleted && !f.isFolder && hostRelPath(f) === relPath) || null;

    const openFromHost = async (relPath) => {
      if (!relPath) return false;

      // 编辑器里可能有还没落盘的内容 (自动保存 5 秒一次) → 先存, 别被这次跳转吃掉
      if (editingFile && currentView === 'editor' && typeof saveEditorContent === 'function') {
        try {
          await saveEditorContent();
        } catch (err) {
          console.warn('[FastTXT] save before host open failed:', err);
        }
      }

      let target = findFileByRelPath(relPath);
      if (!target) {
        // 列表来自启动时的读盘, 宿主可能之后才把文件放进来 → 重新读一次
        await loadFilesFromDisk();
        target = findFileByRelPath(relPath);
      }
      if (!target) {
        showToast('!', t('import.openMissing'));
        return false;
      }

      await openFile(target);
      return true;
    };

    // 宿主送来的启动文件 (没有则为 null)
    const initialHostFile = (() => {
      const api = window.hundun && window.hundun.openFile;
      if (!api || typeof api.getInitialPath !== 'function') return null;
      try {
        return api.getInitialPath();
      } catch (err) {
        return null;
      }
    })();

    // 窗口已经开着时, 后续的「打开方式」事件
    const setupHostOpenFile = () => {
      const api = window.hundun && window.hundun.openFile;
      if (!api || typeof api.onOpen !== 'function') return;
      api.onOpen(({ relPath }) => {
        openFromHost(relPath);
      });
    };
