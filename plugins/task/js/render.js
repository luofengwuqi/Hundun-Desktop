    // ========== UI Render ==========
    let _lastListSig = null; // null = 尚未渲染过 (首次必定重建, 空列表也要出空态)
    const taskCards = new Map();
    let selectedTaskCard = null;

    const cardSignature = (task, status) =>
      `${task.id}\u0001${task.name}\u0001${status}\u0001${task.deadline}\u0001${task.reminders.length}`;

    const updateUI = () => {
      if (currentView !== 'main') return;
      clampSelection();
      renderTaskList();
      renderFooter();
    };

    const renderTaskList = () => {
      const list = TaskStore.getSorted();
      const now = Date.now();
      const records = list.map(task => {
        const status = TaskStore.statusOf(task, now);
        return { task, status, signature: cardSignature(task, status) };
      });
      const sig = records.map(record => record.signature).join('\n');
      if (sig !== _lastListSig) {
        _lastListSig = sig;
        reconcileTaskList(records);
      } else {
        updateTaskListSelection(list);
      }
    };

    const reconcileTaskList = (records) => {
      const scrollTop = taskList.scrollTop; // 搬移 DOM 前捕获滚动位置 (决策34 同理)

      if (records.length === 0) {
        taskCards.clear();
        selectedTaskCard = null;
        const empty = document.createElement('div');
        empty.className = 'task-empty';
        empty.innerHTML = `
          <div class="empty-icon">📋</div>
          <div class="empty-text">${escapeHtml(TaskI18n.t('empty.title'))}</div>
          <div class="empty-hint">${escapeHtml(TaskI18n.t('empty.hint'))}</div>
        `;
        taskList.replaceChildren(empty);
        return;
      }

      if (taskCards.size === 0) {
        taskList.innerHTML = records.map(({ task, status }) =>
          `<div class="task-card status-${status}" data-task-id="${escapeHtml(task.id)}" data-index="0">` +
          `${taskCardInner(task, status)}</div>`
        ).join('');
        records.forEach(({ task, signature }, index) => {
          const card = taskList.children[index];
          card.dataset.index = index;
          taskCards.set(task, { card, signature, index });
        });
        selectedTaskCard = null;
        updateTaskListSelection();
        taskList.scrollTop = scrollTop;
        return;
      }

      taskList.querySelector('.task-empty')?.remove();
      const currentSignatures = new Map(records.map(({ task, signature }) => [task, signature]));
      for (const [task, record] of taskCards) {
        if (currentSignatures.get(task) === record.signature) continue;
        record.card.remove();
        taskCards.delete(task);
      }

      let next = taskList.firstElementChild;
      records.forEach(({ task, status, signature }, index) => {
        let record = taskCards.get(task);
        if (!record) {
          record = createTaskCard(task, status, signature);
          taskCards.set(task, record);
        }
        record.index = index;
        record.card.dataset.index = index;
        if (record.card !== next) taskList.insertBefore(record.card, next);
        next = record.card.nextElementSibling;
      });

      updateTaskListSelection();
      taskList.scrollTop = scrollTop;
    };

    const taskCardInner = (task, status) => {
      const metaParts = [];
      if (task.deadline != null) metaParts.push(TaskI18n.t('card.due', { time: TaskStore.formatShort(task.deadline) }));
      if (task.reminders.length) metaParts.push(TaskI18n.t('card.reminders', { n: task.reminders.length }));
      return `
        <div class="task-info">
          <div class="task-name">${escapeHtml(task.name)}</div>
          ${metaParts.length ? `<div class="task-meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
        </div>
        <span class="task-status status-${status}" title="${escapeHtml(TaskI18n.t('card.toggle'))}">${escapeHtml(TaskI18n.t('status.' + status))}</span>
        <button class="task-edit-btn" title="${escapeHtml(TaskI18n.t('card.edit'))}">✎</button>
      `;
    };

    const createTaskCard = (task, status, signature) => {
      const card = document.createElement('div');
      const record = { card, signature, index: 0 };
      card.className = `task-card status-${status}`;
      card.dataset.taskId = task.id;
      card.innerHTML = taskCardInner(task, status);
      return record;
    };

    const updateTaskListSelection = () => {
      const nextSelected = selectedRow === 0 ? (taskList.children[selectedCol] || null) : null;
      if (nextSelected !== selectedTaskCard) {
        selectedTaskCard?.classList.remove('selected');
        nextSelected?.classList.add('selected');
        selectedTaskCard = nextSelected;
      }
    };

    taskList.addEventListener('click', (e) => {
      const card = e.target.closest('.task-card');
      if (!card || !taskList.contains(card)) return;
      const task = TaskStore.getById(card.dataset.taskId);
      if (!task) return;
      selectedRow = 0;
      selectedCol = Number(card.dataset.index);
      if (e.target.closest('.task-status')) {
        e.stopPropagation();
        toggleCompleteFlow(task.id);
      } else if (e.target.closest('.task-edit-btn')) {
        e.stopPropagation();
        openEditForm(task);
      } else {
        updateUI();
      }
    });

    // ========== 底部按钮群 ==========
    const getFooterButtons = () => ([
      { id: 'add', icon: '+', action: openCreateForm, title: TaskI18n.t('footer.create') },
      { id: 'clean', icon: '🧹', action: clearCompletedFlow, title: TaskI18n.t('footer.clean') },
    ]);

    const renderFooter = () => {
      const btns = getFooterButtons();
      if (!footerBuilt) { rebuildFooterDOM(btns); footerBuilt = true; }
      updateFooterSelection(btns);
      updateFooterInfo();
    };

    const rebuildFooterDOM = (btns) => {
      footerButtons.innerHTML = '';
      btns.forEach((btn, idx) => {
        const el = document.createElement('button');
        el.className = 'footer-btn ' + btn.id + '-btn';
        el.title = btn.title;
        el.innerHTML = `<span class="btn-icon">${btn.icon}</span>`;
        el.addEventListener('click', () => {
          selectedRow = 1;
          selectedCol = idx;
          btn.action();
        });
        footerButtons.appendChild(el);
      });
    };

    const updateFooterSelection = (btns) => {
      const els = footerButtons.querySelectorAll('.footer-btn');
      els.forEach((el, idx) => {
        el.classList.toggle('btn-focused', selectedRow === 1 && selectedCol === idx);
      });
    };

    const updateFooterInfo = () => {
      const counts = TaskStore.countByStatus();
      let text = TaskI18n.t('footer.count', { n: TaskStore.getAll().length });
      if (counts.completed > 0) text += ' ' + TaskI18n.t('footer.done', { n: counts.completed });
      taskCountEl.textContent = text;
    };

    // ========== 视图切换 (主列表 ↔ 创建/编辑表单, 同一窗口内切换, 大小一致) ==========
    const switchView = (name) => {
      currentView = name;
      viewMain.style.display = name === 'main' ? '' : 'none';
      viewForm.style.display = name === 'form' ? '' : 'none';
      setHeaderTitle();
    };

    const setHeaderTitle = () => {
      if (currentView === 'form') {
        const title = formMode === 'edit' ? TaskI18n.t('form.editTitle') : TaskI18n.t('form.createTitle');
        const chip = formMode === 'edit' ? 'EDIT' : 'NEW';
        headerTitle.innerHTML = `<span class="form-header-title">${escapeHtml(title)}</span><span class="logo-chip">${chip}</span>`;
      } else {
        headerTitle.innerHTML = `
          <span class="logo-icon">📋</span>
          <span class="logo-text">TASK</span>
          <span class="logo-chip">v1.0</span>
        `;
      }
    };

    // ========== 选区夹取 / 滚动跟随 ==========
    const clampSelection = () => {
      if (currentView !== 'main') return;
      const len = selectedRow === 0 ? TaskStore.getSorted().length : getFooterButtons().length;
      if (selectedCol >= len) selectedCol = Math.max(0, len - 1);
      if (selectedCol < 0) selectedCol = 0;
    };

    const scrollSelectionIntoView = () => {
      if (currentView !== 'main' || selectedRow !== 0) return;
      const el = taskList.querySelector('.task-card.selected');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    };
