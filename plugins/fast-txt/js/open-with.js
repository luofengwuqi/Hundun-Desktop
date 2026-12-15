    // ========== 系统「打开方式」(决策77 / 决策80) ==========
    // 用户在操作系统里双击 .txt / .md (默认应用是本程序) 时, 宿主把文件的**绝对路径**交过来:
    //   冷启动 → hundun.openFile.getInitialPath()
    //   窗口已开着又打开一个 → hundun.openFile.onOpen(cb)
    // 文件留在原位置 (不搬进数据目录, 不询问), 以「外部文档」身份直接进入编辑器;
    // 退出时保存回原路径并结束文件模式 (external-doc.js)。
    // 普通模式 (母程序里点开 FastTXT) 不会带路径, 这里的逻辑不会被触发。

    const openFromHost = async (filePath) => {
      if (!filePath) return false;

      // 编辑器里可能有还没落盘的内容 (自动保存 5 秒一次) → 先存, 别被这次跳转吃掉
      if (editingFile && currentView === 'editor' && typeof saveEditorContent === 'function') {
        try {
          await saveEditorContent();
        } catch (err) {
          console.warn('[FastTXT] save before host open failed:', err);
        }
      }

      const content = await readExternalDoc(filePath);
      if (content === null) {
        showToast('!', FastTXTI18n.t('import.openMissing'));
        return false;
      }

      await openExternalDocument(filePath, content);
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
      api.onOpen(({ filePath }) => {
        openFromHost(filePath);
      });
    };
