(() => {
  const text = window.fastImageText

  class FastImageBookmarks {
    constructor(editor) {
      this.editor = editor
      this.addButton = document.getElementById('bookmarkAdd')
      this.toggle = document.getElementById('bookmarksToggle')
      this.panel = document.getElementById('bookmarksPanel')
      this.empty = document.getElementById('bookmarksEmpty')
      this.list = document.getElementById('bookmarksList')
      this.dialog = document.getElementById('bookmarkRenameDialog')
      this.input = document.getElementById('bookmarkName')
      this.entries = []
      this.addButton.addEventListener('click', () => this.add())
      this.toggle.addEventListener('click', () => {
        if (this.expanded) this.editor.setFocus('image')
        else {
          this.editor.setFocus('bookmarks', false)
          this.panel.focus({ preventScroll: true })
        }
      })
      document.getElementById('bookmarkCancel').addEventListener('click', () => this.dialog.close())
      document.getElementById('bookmarkRemove').addEventListener('click', () => {
        this.remove(this.editPage)
        this.dialog.close()
      })
      document.getElementById('bookmarkRenameForm').addEventListener('submit', event => {
        event.preventDefault()
        const label = this.input.value.trim()
        this.save(this.entries.map(entry => entry.page === this.editPage ? { ...entry, label } : entry))
        this.dialog.close()
      })
      this.dialog.addEventListener('close', () => {
        if (this.enabled && !this.editor.closing && this.editor.region === 'bookmarks') {
          this.panel.focus({ preventScroll: true })
        }
      })
    }

    open(file) {
      this.enabled = file.format === 'pdf'
      this.entries = file.bookmarks || []
      this.selected = null
      this.expanded = false
      this.addButton.hidden = this.panel.hidden = !this.enabled
      this.toggle.hidden = true
      this.list.scrollTop = 0
    }

    reset() {
      if (this.dialog.open) this.dialog.close()
      this.open({})
      this.list.replaceChildren()
    }

    layout() {
      if (!this.enabled) return
      const space = (this.editor.viewport.clientWidth - this.editor.widestVisiblePage * this.editor.scale) / 2
      this.docked = space >= this.panel.offsetWidth + 12
      this.show()
    }

    show() {
      const shown = this.enabled && (this.docked || this.expanded)
      this.panel.inert = !shown
      this.panel.classList.toggle('drawer', !this.docked)
      this.panel.classList.toggle('shown', shown)
      this.toggle.hidden = !this.enabled || this.docked
      this.toggle.setAttribute('aria-expanded', String(shown))
    }

    setFocused(focused) {
      if (!this.enabled) return
      this.expanded = focused
      this.show()
    }

    visibleEntries() {
      let number = 0
      const pageNumbers = new Map()
      for (const [index, slot] of this.editor.slots.entries()) {
        if (!slot.element.hidden) pageNumbers.set(index, ++number)
      }
      return this.entries.filter(entry => pageNumbers.has(entry.page))
        .map(entry => ({ ...entry, number: pageNumbers.get(entry.page) }))
    }

    render() {
      if (!this.enabled) return
      const entries = this.visibleEntries()
      if (!entries.some(entry => entry.page === this.selected)) this.selected = null
      this.empty.hidden = entries.length > 0
      this.list.replaceChildren(...entries.map(entry => {
        const item = document.createElement('li')
        item.className = 'bookmark-card'
        item.dataset.page = entry.page
        const current = entry.page === this.selected
        item.classList.toggle('selected', current)
        const pageLabel = text('bookmarkPage', { number: entry.number })
        const go = document.createElement('button')
        go.type = 'button'
        go.tabIndex = -1
        go.className = 'bookmark-target'
        go.title = entry.label ? `${entry.label} · ${pageLabel}` : pageLabel
        go.setAttribute('aria-pressed', String(current))
        go.textContent = entry.label || pageLabel
        if (entry.label) {
          const number = document.createElement('span')
          number.textContent = pageLabel
          go.appendChild(number)
        }
        go.addEventListener('click', () => {
          const alreadySelected = this.selected === entry.page
          this.selected = entry.page
          this.editor.setFocus('bookmarks')
          this.render()
          if (alreadySelected) this.jump()
        })
        const edit = document.createElement('button')
        edit.type = 'button'
        edit.tabIndex = -1
        edit.className = 'bookmark-edit'
        edit.title = text('bookmarkRename')
        edit.setAttribute('aria-label', edit.title)
        edit.textContent = '✎'
        edit.hidden = !current
        edit.addEventListener('click', () => this.rename())
        item.append(go, edit)
        return item
      }))
    }

    focus() {
      if (this.selected === null) {
        this.selected = this.visibleEntries()[0]?.page ?? null
        this.render()
      }
      this.panel.focus({ preventScroll: true })
      this.revealSelection()
    }

    revealSelection() {
      const row = this.list.querySelector('.selected')
      if (!row) return
      const rowBounds = row.getBoundingClientRect()
      const listBounds = this.list.getBoundingClientRect()
      if (rowBounds.top < listBounds.top) this.list.scrollTop += rowBounds.top - listBounds.top
      else if (rowBounds.bottom > listBounds.bottom) this.list.scrollTop += rowBounds.bottom - listBounds.bottom
    }

    move(step) {
      const entries = this.visibleEntries()
      if (!entries.length) return
      const index = entries.findIndex(entry => entry.page === this.selected)
      const next = index < 0 ? 0 : Math.max(0, Math.min(entries.length - 1, index + step))
      this.selected = entries[next].page
      this.render()
      this.revealSelection()
    }

    jump() {
      const slot = this.editor.slots[this.selected]
      if (!slot || slot.element.hidden) return
      const viewport = this.editor.viewport
      const offset = slot.element.getBoundingClientRect().top - viewport.getBoundingClientRect().top
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      viewport.scrollTo({ top: viewport.scrollTop + offset - 10, behavior })
      if (!this.docked) this.editor.setFocus('image')
    }

    rename() {
      const entry = this.entries.find(item => item.page === this.selected)
      if (!entry || this.pending || this.dialog.open) return
      this.editPage = entry.page
      this.input.value = entry.label
      this.dialog.showModal()
      this.input.select()
    }

    remove(page) {
      if (page !== null) this.save(this.entries.filter(entry => entry.page !== page))
    }

    async add() {
      const page = this.editor.focusedPage
      if (!this.enabled || page === null || this.editor.slots[page]?.element.hidden) return
      if (this.entries.some(entry => entry.page === page)) {
        this.editor.report(null, 'bookmarkExists')
      } else if (await this.save([...this.entries, { page, label: '' }])) {
        this.editor.report(null, 'bookmarkAdded')
      }
    }

    async save(entries) {
      if (!this.enabled || this.editor.closing || this.pending) return false
      this.pending = this.editor.call('bookmarks', this.editor.document.file.id, entries)
        .then(saved => {
          this.entries = saved
          this.render()
          return true
        })
        .catch(error => {
          this.editor.report(error, 'bookmarkFailed')
          return false
        })
      try {
        return await this.pending
      } finally {
        this.pending = null
      }
    }
  }

  window.FastImageBookmarks = FastImageBookmarks
})()
