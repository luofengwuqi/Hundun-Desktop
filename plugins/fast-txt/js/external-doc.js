    // ========== 外部文档 (决策80: 系统「打开方式」文件模式) ==========
    // 用户把 .txt / .md 的默认应用设为 HundunDesktop 后双击文件, 宿主不建母窗口、
    // 不搬文件, 只带着文件的**绝对路径**启动 FastTXT。这里把「原位打开的外部文件」
    // 与库内文件区分开:
    //   - 不进 files[] 列表, 不写 .order.json, 不参与回收站 / 书签 / 同步
    //   - 读: hundun.openFile.read(absolutePath)
    //   - 写: hundun.openFile.write(absolutePath)  (自动保存 / Ctrl+S / 关闭前)
    //   - 退出 (✕ / Esc / 编辑器内 Esc): 保存 → 关闭子程序 → 宿主结束进程 (不弹母程序)
    // 普通模式下没有任何路径会构造出外部文档对象, 行为完全不变。

    const externalDocAPI = () => window.hundun && window.hundun.openFile ? window.hundun.openFile : null;

    /** 当前正在编辑的是否为外部文档 */
    const isExternalDoc = (file) => !!(file && file.isExternal && file.absolutePath);

    /** 是否处于文件模式 (宿主以文件启动且没有母窗口) */
    const isHostFileMode = () => {
      const api = externalDocAPI();
      return !!(api && typeof api.isFileMode === 'function' && api.isFileMode());
    };

    /** 构造外部文档对象 (与库内文件对象保持 id/name/content 同构, 供渲染层复用) */
    const createExternalDoc = (absolutePath, content) => {
      const name = absolutePath.split(/[\\/]/).pop() || 'document';
      return {
        id: `external:${absolutePath}`,
        name,
        content: content || '',
        absolutePath,
        isExternal: true,
        deleted: false,
        isFolder: false,
        parentPath: ''
      };
    };

    /** 读取外部文件 (宿主授权路径); 失败返回 null */
    const readExternalDoc = async (absolutePath) => {
      const api = externalDocAPI();
      if (!api || typeof api.read !== 'function') return null;
      try {
        return await api.read(absolutePath);
      } catch (err) {
        console.warn('[FastTXT] external read failed:', err);
        return null;
      }
    };

    /** 保存外部文档 (原子写回原位置); 返回是否成功 */
    const saveExternalDoc = async (content) => {
      if (!isExternalDoc(editingFile)) return false;
      const api = externalDocAPI();
      if (!api || typeof api.write !== 'function') return false;
      try {
        return await api.write(editingFile.absolutePath, content);
      } catch (err) {
        console.warn('[FastTXT] external save failed:', err);
        return false;
      }
    };

    /**
     * 退出文件模式: 保存 → 通知宿主关闭。
     * 宿主 (plugin:openFile.exit) 关闭子程序窗口, 文件模式下随后结束整个进程。
     */
    const exitExternalDoc = async () => {
      if (editingFile && currentView === 'editor') {
        await saveEditorContent();
      }
      const api = externalDocAPI();
      if (api && typeof api.exitFileMode === 'function') {
        await api.exitFileMode();
        return;
      }
      if (typeof returnToParent === 'function') await returnToParent();
    };
