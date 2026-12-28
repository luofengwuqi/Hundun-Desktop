    // ========== File System Helpers ==========
    const fsAPI = () => window.hundun && window.hundun.fs ? window.hundun.fs : null;
    const readFileEntries = (api, directory = '') => api.readDir(directory, { metadata: false });

    // ========== 回收站唯一命名 ==========
    const pickFreeName = async (rel, name) => {
      const api = fsAPI();
      const prefix = rel ? `${rel}/` : '';
      let candidate = name;
      let guard = 0;
      while (api && guard++ < 10000 && (await api.exists(prefix + candidate))) {
        const dotIdx = candidate.lastIndexOf('.');
        candidate = dotIdx > 0
          ? candidate.slice(0, dotIdx) + '1' + candidate.slice(dotIdx)
          : candidate + '1';
      }
      return candidate;
    };

    // ========== 文件系统操作串行队列 ==========
    let _fsOpChain = Promise.resolve();
    const runFsOp = (fn) => {
      const run = _fsOpChain.then(fn);
      _fsOpChain = run.then(() => {}, () => {});
      return run;
    };

    // ========== File Management (Disk-based) ==========
    const createDefaultFiles = async () => {
      const api = fsAPI();
      if (!api) return;
      const existing = await readFileEntries(api);
      if (existing.length > 0) return;
      // 默认脚本按平台生成 (Windows: hello.bat + hello.ps1 / Linux: hello.sh)
      for (const type of FastCmdPlatform.createTypes) {
        const meta = FastCmdPlatform.CREATE_TYPES[type];
        await api.writeFile('hello' + meta.ext, FastCmdI18n.t(meta.defaultsKey));
      }
    };

    const loadFilesFromDisk = async () => {
      if (currentView === 'editor') return;
      const api = fsAPI();
      if (!api) { files = []; return; }

      const [orderJson, activeEntries, trashEntries] = await Promise.all([
        api.readFile(ORDER_FILE).catch(() => null),
        readFileEntries(api),
        readFileEntries(api, TRASH_DIR)
      ]);
      const orderMap = Object.create(null);
      try {
        if (orderJson) {
          const parsed = JSON.parse(orderJson);
          if (parsed && Array.isArray(parsed.ids)) {
            parsed.ids.forEach((id, idx) => { orderMap[id] = idx; });
          }
        }
      } catch (_) {}

      const newFiles = [];
      let maxOrder = 0;

      // 单级目录: 只收集根目录文件, 文件夹与其内容不进列表;
      // 且只收当前系统支持的脚本后缀 (不支持的脚本文件不显示, 见 platform.js)
      for (const entry of activeEntries) {
        if (entry.name === ORDER_FILE || entry.name === TRASH_DIR) continue;
        if (entry.name.startsWith('.')) continue;
        if (entry.isDirectory) continue;
        if (!isScriptFile(entry.name)) continue;
        const id = entry.name;
        const order = orderMap[id] !== undefined ? orderMap[id] : maxOrder++;
        if (order >= maxOrder) maxOrder = order + 1;
        newFiles.push({ id, name: id, content: null, deleted: false, order, isFolder: false });
      }

      for (const entry of trashEntries) {
        if (entry.name.startsWith('.')) continue;
        if (entry.isDirectory) continue;
        if (!isScriptFile(entry.name)) continue;
        const diskName = entry.name;
        const order = orderMap[diskName] !== undefined ? orderMap[diskName] : maxOrder++;
        if (order >= maxOrder) maxOrder = order + 1;
        newFiles.push({ id: diskName, name: diskName, content: null, deleted: true, order, isFolder: false, diskName });
      }

      newFiles.sort((a, b) => a.order - b.order);
      files = newFiles;
    };

    const saveOrderToDisk = async () => {
      const api = fsAPI();
      if (!api) return;
      const active = getActiveFiles();
      const deleted = getDeletedFiles();
      const allSorted = [...active, ...deleted];
      const ids = allSorted.map(f => f.id);
      await api.writeFile(ORDER_FILE, JSON.stringify({ ids }, null, 2));
    };

    const saveFiles = async () => { await saveOrderToDisk(); };

    // ========== 手动刷新: 读取磁盘真实文件并同步到程序 ==========
    // 用于外部修改文件目录后 (资源管理器增删文件) 手动同步列表
    const refreshFilesFromDisk = async () => {
      playSound('click');
      await loadFilesFromDisk();
      updateUI();
    };

    const finalizeFsChange = async (soundName) => {
      await loadFilesFromDisk();
      saveFiles();
      playSound(soundName || 'exit');
      updateUI();
    };
