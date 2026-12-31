<template>
  <div class="settings-view" :class="{ 'light-mode': !isDarkMode }">
    <!-- Header -->
    <header class="settings-header">
      <div class="toggle-container">
        <span class="toggle-label">{{ t('settings.dark') }}</span>
        <div 
          class="toggle-switch" 
          :class="{ active: !isDarkMode }"
          @click="toggleTheme"
        >
          <div class="toggle-knob"></div>
        </div>
        <span class="toggle-label">{{ t('settings.light') }}</span>
      </div>
      <div class="settings-logo">
        <span class="logo-icon">⚙️</span>
        <span class="logo-text">{{ t('settings.title') }}</span>
      </div>
      <button class="settings-close-btn" @click="closeSettings" :title="t('settings.back')">✕</button>
    </header>

    <!-- Content -->
    <main class="settings-content">
      <!-- Navigation Tabs -->
      <div class="settings-nav" :class="`lang-${currentLocale}`">
        <button 
          v-for="(tab, idx) in tabs" 
          :key="tab.id"
          class="nav-tab"
          :class="{ selected: currentSide === 'left' && selectedTab === idx }"
          @click="selectTab(idx)"
        >
          <span class="tab-icon">{{ tab.icon }}</span>
          <span class="tab-label">{{ tab.label }}</span>
        </button>
      </div>

      <!-- Tab Content -->
      <div class="settings-panel">
        <!-- Sound Settings -->
        <div v-if="selectedTab === 0" class="tab-content">
          <div class="setting-group">
            <div class="setting-row detail-item" :class="{ selected: currentSide === 'right' && detailIndex === 0 }">
              <span class="setting-label">{{ t('settings.soundEffects') }}</span>
              <div class="toggle-with-status">
                <span v-if="settings.soundEnabled" class="in-use-tag">{{ t('settings.inUse') }}</span>
                <div 
                  class="toggle-switch small"
                  :class="{ active: settings.soundEnabled }"
                  @click="selectDetail(0); toggleSoundEnabled()"
                >
                  <div class="toggle-knob"></div>
                </div>
              </div>
            </div>
            <div class="setting-row detail-item" :class="{ disabled: !settings.soundEnabled, selected: currentSide === 'right' && detailIndex === 1 }" @click="selectDetail(1)">
              <span class="setting-label">{{ t('settings.volume') }}</span>
              <div class="volume-control">
                <span class="volume-icon">🔊</span>
                <input 
                  type="range" 
                  class="volume-slider"
                  min="0" 
                  max="100" 
                  :value="settings.volume"
                  :disabled="!settings.soundEnabled"
                  @input="updateVolume"
                />
                <span class="volume-value">{{ settings.volume }}%</span>
              </div>
            </div>
            <button 
              class="test-sound-btn detail-item"
              :class="{ selected: currentSide === 'right' && detailIndex === 2 }"
              :disabled="!settings.soundEnabled"
              @click="selectDetail(2); testSound()"
            >
              <span class="btn-icon">▶</span>
              <span class="btn-text">{{ t('settings.testSound') }}</span>
            </button>
          </div>
        </div>

        <!-- Theme Settings (决策55: 官方样式/非官方主题分区, 非官方激活时隐藏官方卡) -->
        <div v-if="selectedTab === 1" class="tab-content">
          <div class="setting-group">
            <!-- 官方样式 -->
            <template v-if="themeStore.isOfficial()">
              <div class="theme-section-label">{{ t('settings.officialThemes') }}</div>
              <div class="theme-options">
                <button
                  v-for="(opt, i) in officialThemeCards"
                  :key="opt.id"
                  class="theme-option detail-item"
                  :class="{ active: themeStore.theme === opt.id, selected: currentSide === 'right' && detailIndex === i }"
                  @click="selectDetail(i); activateTheme(opt.id)"
                >
                  <div class="theme-preview" :class="opt.previewClass">
                    <div class="preview-header"></div>
                    <div class="preview-body"></div>
                  </div>
                  <span class="theme-name">{{ t(opt.labelKey) }}</span>
                  <span class="official-tag">{{ t('settings.officialBadge') }}</span>
                  <span v-if="themeStore.theme === opt.id" class="in-use-tag">{{ t('settings.inUse') }}</span>
                </button>
              </div>
            </template>
            <!-- 非官方主题 -->
            <div class="theme-section-label">{{ t('settings.communityThemes') }}</div>
            <div class="theme-options">
              <button
                v-for="(opt, i) in communityThemeCards"
                :key="opt.id"
                class="theme-option detail-item"
                :class="{ active: themeStore.theme === opt.id, selected: currentSide === 'right' && detailIndex === communityIndexOffset + i }"
                @click="selectDetail(communityIndexOffset + i); activateTheme(opt.id)"
              >
                <div class="theme-preview" :class="opt.previewClass">
                  <div class="preview-header"></div>
                  <div class="preview-body"></div>
                </div>
                <span class="theme-name">{{ t(opt.labelKey) }}</span>
                <span v-if="themeStore.theme === opt.id" class="in-use-tag">{{ t('settings.inUse') }}</span>
              </button>
              <!-- 恢复官方样式入口 (仅非官方主题激活时出现) -->
              <button
                v-if="!themeStore.isOfficial()"
                class="theme-option restore detail-item"
                :class="{ selected: currentSide === 'right' && detailIndex === communityThemeCards.length }"
                @click="selectDetail(communityThemeCards.length); activateTheme('__restore__')"
              >
                <div class="theme-preview restore">
                  <div class="preview-header"></div>
                  <div class="preview-body"></div>
                </div>
                <span class="theme-name">{{ t('settings.restoreOfficial') }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Language Settings -->
        <div v-if="selectedTab === 2" class="tab-content">
          <div class="setting-group">
            <div class="language-options">
              <button 
                v-for="(option, index) in languageOptions"
                :key="option.id"
                class="language-option detail-item"
                :class="{ selected: currentSide === 'right' && detailIndex === index }"
                @click="selectDetail(index); setLanguage(option.id)"
              >
                <span class="lang-flag">{{ option.flag }}</span>
                <div class="lang-info">
                  <span class="lang-name">{{ option.name }}</span>
                  <span class="lang-native">{{ option.id === 'zh' ? '中文' : 'English' }}</span>
                </div>
                <span v-if="currentLocale === option.id" class="in-use-tag">{{ t('settings.inUse') }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Plugin Settings -->
        <div v-if="selectedTab === 3" class="tab-content">
          <div class="setting-group">
            <div class="plugin-list">
              <div 
                v-for="(plugin, index) in plugins" 
                :key="plugin.id"
                class="plugin-item detail-item"
                :class="{
                  selected: currentSide === 'right' && detailIndex === index,
                  dragging: dragPluginId === plugin.id,
                  'drop-before': dropTargetId === plugin.id && dropBefore,
                  'drop-after': dropTargetId === plugin.id && !dropBefore
                }"
                draggable="true"
                @click="selectDetail(index)"
                @dragstart="onDragStart($event, plugin)"
                @dragover.prevent="onDragOver($event, plugin)"
                @dragleave="onDragLeave(plugin)"
                @drop.prevent="onDrop(plugin)"
                @dragend="onDragEnd"
              >
                <!-- 拖拽柄 (决策46): 左侧, 拖动排序 -->
                <span class="plugin-grip" title="⋮⋮">⣿</span>
                <span class="plugin-icon" :style="{ '--icon-color': plugin.iconColor || plugin.color }"><span v-if="plugin.iconSvg" class="icon-svg" v-html="plugin.iconSvg"></span><template v-else>{{ plugin.icon }}</template></span>
                <div class="plugin-info">
                  <span class="plugin-name">{{ plugin.name }}</span>
                  <span class="plugin-version">v{{ plugin.version }}</span>
                </div>
                <!-- 实时状态 (决策46): 存在插件窗口 = 运行中 -->
                <span v-if="occupiedIds.includes(plugin.id)" class="in-use-tag">{{ t('settings.inUse') }}</span>
                <span v-else class="plugin-status idle">{{ t('plugin.idle') }}</span>
                <!-- 移除 (决策46) -->
                <button
                  class="plugin-remove-btn"
                  :title="t('settings.removeTitle')"
                  @click.stop="requestRemove(plugin)"
                >✕</button>
              </div>
            </div>

            <!-- 已移除列表 + 恢复 (决策46) -->
            <div v-if="removedRecords.length" class="removed-section">
              <button class="removed-toggle" @click="removedOpen = !removedOpen">
                <span>{{ t('settings.removedSection') }} ({{ removedRecords.length }})</span>
                <span class="removed-arrow">{{ removedOpen ? '▾' : '▸' }}</span>
              </button>
              <div v-if="removedOpen" class="removed-list">
                <div v-for="r in removedRecords" :key="r.id" class="removed-item">
                  <span class="removed-icon"><span v-if="r.iconSvg" class="icon-svg" v-html="r.iconSvg"></span><template v-else>{{ r.icon }}</template></span>
                  <span class="removed-name">{{ r.name }}</span>
                  <button class="restore-btn" @click="restoreRemoved(r)">{{ t('settings.restore') }}</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- About -->
        <div v-if="selectedTab === 4" class="tab-content">
          <div class="setting-group about-section">
            <div class="about-head">
              <img class="about-logo" :src="logoUrl" :alt="t('settings.about')" />
              <div class="about-head-text">
                <div class="about-title">HUNDUN DESKTOP</div>
                <div class="about-desc">{{ t('settings.desc') }}</div>
              </div>
            </div>

            <div class="about-links">
              <div class="about-link detail-item" :class="{ selected: currentSide === 'right' && detailIndex === 0 }" @click="selectDetail(0)">
                <span class="link-label">{{ t('settings.version') }}</span>
                <span class="link-value">{{ appVersion }}</span>
                <button class="about-update-btn" @click.stop="selectDetail(0); checkUpdate()">
                  <span class="btn-icon">↻</span>
                  <span class="btn-text">{{ t('settings.checkUpdate') }}</span>
                </button>
              </div>
              <div class="about-link">
                <span class="link-label">{{ t('settings.stack') }}</span>
                <span class="link-value">{{ stackValue }}</span>
              </div>
              <div class="about-link">
                <span class="link-label">{{ t('settings.system') }}</span>
                <span class="link-value">{{ systemName }}</span>
              </div>
            </div>

            <!-- 关于作者 -->
            <div class="about-author">
              <div class="about-author-title">{{ t('settings.author') }}</div>
              <div class="about-author-body">
                <img class="author-avatar" :src="authorAvatarUrl" :alt="author.name" />
                <div class="author-info">
                  <div class="author-name">{{ author.name }}</div>
                  <div class="author-sign">{{ author.signature }}</div>
                  <div class="author-links">
                    <button
                      v-for="(link, i) in author.links"
                      :key="link.label"
                      class="author-link detail-item"
                      :class="{ selected: currentSide === 'right' && detailIndex === i + 1 }"
                      @click="selectDetail(i + 1); openExternal(link.url)"
                    >{{ link.label }}</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- Footer -->
    <footer class="settings-footer">
      <span class="footer-hint">{{ t('keys.escToExit') }}</span>
    </footer>

    <!-- 弹窗 (移除确认 / 结果提示, 决策46) -->
    <Modal
      v-if="modalVisible"
      :icon="modalIcon"
      :title="modalTitle"
      :message="modalMessage"
      :buttons="modalButtons"
      @close="closeModal"
    />
  </div>
</template>

<script setup>
import { ref, computed, reactive, onMounted, onUnmounted } from 'vue'
import { useThemeStore, THEME_REGISTRY, OFFICIAL_THEMES } from '../stores/theme'
import { usePluginStore } from '../stores/plugin'
import { useI18nStore } from '../stores/i18n'
import { playSound, setGlobalVolume } from '../utils/audio'
import { gridNavigate } from '../utils/grid-nav'
import { loadSoundSettings, saveSoundSettings } from '../utils/sound-settings'
import { localeOptions } from '../i18n/index.js'
import Modal from './Modal.vue'
import logoUrl from '../assets/logo-512.png'
import authorAvatarUrl from '../assets/author-avatar.png'

const emit = defineEmits(['close'])

const themeStore = useThemeStore()
const pluginStore = usePluginStore()
const i18nStore = useI18nStore()

// State
const isDarkMode = computed(() => themeStore.isDarkMode)

// ========== 主题卡 (决策55: 注册表驱动, 官方/非官方分区) ==========
const officialThemeCards = computed(() =>
  THEME_REGISTRY
    .filter(t => t.official)
    .map(t => ({
      id: t.id,
      labelKey: t.labelKey,
      previewClass: t.id === 'hun-tun-yellow' ? 'light' : 'dark'
    }))
)

const communityThemeCards = computed(() =>
  THEME_REGISTRY
    .filter(t => !t.official)
    .map(t => ({ id: t.id, labelKey: t.labelKey, previewClass: t.preview || 'handheld' }))
)

// 非官方卡在键盘导航扁平序列中的起始下标 (官方卡显示时排在其后)
const communityIndexOffset = computed(() =>
  themeStore.isOfficial() ? OFFICIAL_THEMES.length : 0
)

// 主题 Tab 键盘导航的扁平动作序列:
// 官方激活 → [官方卡..., 非官方卡...] / 非官方激活 → [非官方卡..., 恢复官方]
const themeDetailActions = computed(() => {
  const actions = []
  if (themeStore.isOfficial()) actions.push(...OFFICIAL_THEMES)
  actions.push(...communityThemeCards.value.map(c => c.id))
  if (!themeStore.isOfficial()) actions.push('__restore__')
  return actions
})
const plugins = computed(() => pluginStore.plugins)
const selectedTab = ref(0)
const detailIndex = ref(-1)
const currentSide = ref('left') // 'left' 或 'right'
const previousSideIndex = ref(0) // 记住从右侧返回时要恢复的左侧栏索引
const platform = ref('Unknown')
// 应用版本 (主进程 app.getVersion(), 避免硬编码)
const appVersion = ref('v0.0.0')
// 作者信息 (个人资料, 不随语言切换)
const author = {
  name: '芜柒',
  signature: '音乐区最失败的程序员',
  links: [
    { label: 'Gitee', url: 'https://gitee.com/luofengwuqi' },
    { label: 'GitHub', url: 'https://github.com/luofengwuqi' },
    { label: 'Bilibili', url: 'https://space.bilibili.com/3546961076554583' }
  ]
}
// 系统名 (win32 → Windows 等)
const systemName = computed(() => {
  const map = {
    win32: 'Windows',
    darwin: 'macOS',
    linux: 'Linux',
    freebsd: 'FreeBSD',
    openbsd: 'OpenBSD'
  }
  return map[platform.value] || platform.value || 'Unknown'
})
// 技术栈 (显示实际 Electron 主版本)
const stackValue = computed(() => {
  const ev = window.nodeInfo && window.nodeInfo.versions && window.nodeInfo.versions.electron
  return ev ? `Electron ${ev.split('.')[0]} + Vue 3` : 'Electron + Vue3'
})
const currentLocale = computed(() => i18nStore.locale)
const languageOptions = localeOptions

// ========== 插件页状态 (决策46) ==========
// 全局运行中 (存在插件窗口, 含镜像另一窗口与隐藏窗口)
const occupiedIds = ref([])
// 已移除名单 (含展示信息, 供恢复区)
const removedRecords = ref([])
const removedOpen = ref(false)
// 拖拽排序
const dragPluginId = ref(null)
const dropTargetId = ref(null)
const dropBefore = ref(true)
// 弹窗 (移除确认 / 结果)
const modalVisible = ref(false)
const modalIcon = ref('')
const modalTitle = ref('')
const modalMessage = ref('')
const modalButtons = ref([])
// 生命周期事件退订
let unsubPluginStarted = null
let unsubPluginClosed = null

// i18n
const t = (key, params = {}) => i18nStore.t(key, params)

// Settings
const settings = reactive({
  soundEnabled: true,
  volume: 50
})

// Tabs
const tabs = computed(() => [
  { id: 'sound', icon: '🔊', label: t('settings.sound') },
  { id: 'theme', icon: '🎨', label: t('settings.theme') },
  { id: 'language', icon: '🌐', label: t('settings.language') },
  { id: 'plugins', icon: '📦', label: t('settings.plugins') },
  { id: 'about', icon: 'ℹ️', label: t('settings.about') }
])

const detailItemCount = computed(() => {
  switch (selectedTab.value) {
    case 0: // 声音标签
      return 3 // 音效开关、音量滑块、测试按钮
    case 1: // 主题标签 (决策55: 随注册表/激活态动态伸缩)
      return themeDetailActions.value.length
    case 2: // 语言标签
      return 2 // 中文、英文
    case 3: // 插件标签
      return plugins.value.length // 插件数量
    case 4: // 关于标签
      return 4 // 检查更新按钮 + 3 个作者主页链接
    default:
      return 0
  }
})

// Methods
const selectTab = (idx) => {
  selectedTab.value = idx
  detailIndex.value = -1
  currentSide.value = 'left'
  playSound('click')
}

const toggleTheme = () => {
  playSound('change')
  themeStore.toggleTheme()
}

const setTheme = (theme) => {
  playSound('click')
  themeStore.setTheme(theme)
}

// 应用主题动作并让键盘高亮跟上: 激活后列表形状会变 (官方/非官方分区显隐 + 恢复入口增减),
// 原下标会指到另一张卡上, 按主题 id 在新列表里重新定位
const activateTheme = (action) => {
  const targetId = action === '__restore__' ? 'hun-tun-black' : action
  setTheme(targetId)
  const next = themeDetailActions.value.indexOf(targetId)
  if (next !== -1) detailIndex.value = next
}

const setLanguage = (lang) => {
  playSound('click')
  i18nStore.setLocale(lang)
}

const toggleSoundEnabled = () => {
  settings.soundEnabled = !settings.soundEnabled
  if (settings.soundEnabled) {
    setGlobalVolume(settings.volume / 100)
  } else {
    setGlobalVolume(0)
  }
  saveSettings()
}

const updateVolume = (e) => {
  settings.volume = parseInt(e.target.value)
  if (settings.soundEnabled) {
    setGlobalVolume(settings.volume / 100)
  }
  saveSettings()
}

const testSound = () => {
  playSound('OK')
}

const closeSettings = () => {
  playSound('exit')
  emit('close')
}

const saveSettings = () => {
  saveSoundSettings(settings)
}

const loadSettings = () => {
  // 与启动时 audio.js 使用同一份设置 (utils/sound-settings.js)
  const saved = loadSoundSettings()
  settings.soundEnabled = saved.soundEnabled
  settings.volume = saved.volume
  // 根据设置应用全局音量
  setGlobalVolume(settings.soundEnabled ? settings.volume / 100 : 0)
}

const selectDetail = (index) => {
  detailIndex.value = index
  currentSide.value = 'right'
}

// ========== 关于页: 检查更新 / 自动更新 (决策62, 决策74) ==========
// 决策74: 「立即更新」直接下载安装包并装好 (deb 走系统授权框 / AppImage 原地替换 /
//          Windows 静默安装), 不再打开浏览器; 只有自动更新不可用或失败时才给下载页兜底。
const checkingUpdate = ref(false)
const updating = ref(false)

// 已知失败原因的本地化文案; 未收录的原样显示 (方便排错)
const UPDATE_REASON_KEYS = {
  'no-asset': 'updateReasonNoAsset',
  'not-packaged': 'updateReasonNotPackaged',
  'auth-cancelled': 'updateReasonAuthCancelled',
  'install-failed': 'updateReasonInstallFailed',
  'installer-failed': 'updateReasonInstallFailed',
  'replace-failed': 'updateReasonInstallFailed',
  'timeout': 'updateReasonTimeout',
  'network': 'updateReasonNetwork',
  'checksum-mismatch': 'updateReasonCorrupt',
  'size-mismatch': 'updateReasonCorrupt',
  'not-a-deb': 'updateReasonCorrupt',
  'not-an-appimage': 'updateReasonCorrupt',
  'not-an-exe': 'updateReasonCorrupt',
  'file-empty': 'updateReasonCorrupt',
  'empty-body': 'updateReasonCorrupt',
  'api-missing': 'updateReasonNotPackaged'
}

const updateReasonText = (reason) => {
  const key = UPDATE_REASON_KEYS[String(reason || '')]
  return key ? t('settings.' + key) : String(reason || 'unknown')
}

const formatBytes = (bytes) => {
  const v = Number(bytes) || 0
  if (v >= 1024 * 1024 * 1024) return (v / 1024 / 1024 / 1024).toFixed(2) + ' GB'
  if (v >= 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + ' MB'
  if (v >= 1024) return (v / 1024).toFixed(0) + ' KB'
  return v + ' B'
}

// 进度条走 inline style: 弹窗正文是 v-html, 拿不到 scoped 样式
const progressHtml = (percent, detail) => {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0))
  return '<div style="min-width:340px;">' +
    `<div style="height:12px;border:2px solid var(--accent-primary);border-radius:3px;background:rgba(127,127,127,.18);overflow:hidden;">` +
    `<div style="height:100%;width:${clamped.toFixed(1)}%;background:var(--accent-primary);transition:width .2s linear;"></div>` +
    '</div>' +
    `<div style="margin-top:10px;">${detail}</div>` +
    '</div>'
}

const checkUpdate = async () => {
  playSound('click')
  if (checkingUpdate.value || updating.value) return
  checkingUpdate.value = true
  // 先弹"检查中"提示框 (请求最长 10s 超时, 不会卡死)
  showModal('🔍', t('settings.updateCheckingTitle'), t('settings.updateCheckingMsg'), [])
  try {
    const res = (window.electronAPI && window.electronAPI.checkForUpdate)
      ? await window.electronAPI.checkForUpdate()
      : { ok: false, reason: 'api-missing' }
    if (res && res.ok) {
      if (res.hasUpdate) {
        playSound('OK')
        // 已打包的正式版能自动装 (targetKind 有值); dev 运行只能给下载页
        const buttons = res.targetKind
          ? [
              { text: t('settings.updateInstallNow'), class: 'primary', action: () => applyUpdate(res.latest) },
              { text: t('settings.updateLater'), action: closeModal }
            ]
          : [
              { text: t('settings.updateManualDownload'), class: 'primary', action: () => { closeModalSilent(); openExternalSilent(res.latest.htmlUrl || res.feedPage) } },
              { text: t('settings.updateLater'), action: closeModal }
            ]
        showModal('🆕', t('settings.updateFoundTitle'),
          t('settings.updateFoundMsg', { version: res.latest.version, current: res.currentVersion }),
          buttons)
      } else {
        playSound('OK')
        const buttons = [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }]
        if (res.targetKind && res.latest?.version === res.currentVersion) {
          buttons.push({
            text: t('settings.updateReinstall'),
            action: () => applyUpdate(res.latest, { reinstall: true })
          })
        }
        showModal('✅', t('settings.updateLatestTitle'),
          t('settings.updateLatestMsg', { version: res.currentVersion }),
          buttons)
      }
    } else {
      playSound('error')
      showModal('⚠️', t('settings.updateFailTitle'),
        t('settings.updateFailMsg', { reason: escapeHtml(updateReasonText(res && res.reason)) }),
        [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
    }
  } catch (e) {
    console.error('[Settings] checkForUpdate failed:', e)
    playSound('error')
    showModal('⚠️', t('settings.updateFailTitle'),
      t('settings.updateFailMsg', { reason: escapeHtml((e && e.message) || 'error') }),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
  } finally {
    checkingUpdate.value = false
  }
}

// 下载 → 安装 → 重启, 全流程在弹窗里推进度
const applyUpdate = async (latest, { reinstall = false } = {}) => {
  if (updating.value) return
  const api = window.electronAPI || {}
  const version = (latest && latest.version) || ''
  if (!api.downloadUpdate || !api.installUpdate) {
    failUpdate({ reason: 'api-missing' }, latest)
    return
  }
  updating.value = true
  playSound('click')

  // ---- 1/2 下载 ----
  let received = 0
  let total = 0
  const drawDownload = () => {
    const percent = total > 0 ? (received / total) * 100 : 0
    modalMessage.value = progressHtml(percent, t('settings.updateDownloadingMsg', {
      version,
      percent: Math.floor(percent),
      done: formatBytes(received),
      total: total > 0 ? formatBytes(total) : '—'
    }))
  }
  modalIcon.value = '⬇️'
  modalTitle.value = t(reinstall ? 'settings.updateReinstallDownloading' : 'settings.updateDownloadingTitle')
  modalButtons.value = []
  modalVisible.value = true
  drawDownload()

  const off = typeof api.onUpdateProgress === 'function'
    ? api.onUpdateProgress((p) => {
        if (!p) return
        received = Number(p.received) || 0
        if (Number(p.total) > 0) total = Number(p.total)
        drawDownload()
      })
    : () => {}

  let dl
  try {
    dl = await api.downloadUpdate(version)
  } catch (e) {
    dl = { ok: false, reason: (e && e.message) || 'download-failed' }
  } finally {
    off()
  }
  if (!dl || !dl.ok) {
    failUpdate(dl, latest)
    return
  }

  // ---- 2/2 安装 (deb 会弹系统授权框, 给足心理预期) ----
  modalIcon.value = '📦'
  modalTitle.value = t(reinstall ? 'settings.updateReinstall' : 'settings.updateInstallingTitle')
  modalMessage.value = t('settings.updateInstallingMsg', { version })
  let inst
  try {
    inst = await api.installUpdate(dl.filePath)
  } catch (e) {
    inst = { ok: false, reason: (e && e.message) || 'install-failed' }
  }
  if (!inst || !inst.ok) {
    failUpdate(inst, latest, dl.filePath)
    return
  }

  playSound('OK')
  if (inst.needRelaunch) {
    modalIcon.value = '✅'
    modalTitle.value = t('settings.updateReadyTitle')
    modalMessage.value = t('settings.updateRestartingMsg', { version })
    modalButtons.value = []
    // 留一点时间让「正在重启」被看见, 再真正重启
    setTimeout(() => {
      try { api.relaunchApp() } catch (e) { /* 进程即将退出 */ }
    }, 1200)
    return
  }

  // Windows 静默安装: 安装器自己接管并重启应用; dmg: 需手动拖入
  updating.value = false
  showModal('✅', t('settings.updateReadyTitle'),
    inst.manual ? t('settings.updateDmgMsg', { version }) : t('settings.updateInstallerMsg', { version }),
    [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
}

const failUpdate = (res, latest, filePath) => {
  updating.value = false
  playSound('error')
  const page = (latest && (latest.htmlUrl || latest.feedPage)) || ''
  const reason = escapeHtml(updateReasonText(res && res.reason))
  let msg = t('settings.updateInstallFailMsg', { reason })
  if (filePath) {
    // 只显示文件名: 完整路径太长会把弹窗撑满, 用户真要用也能按名字找到
    const name = escapeHtml(String(filePath).split(/[\\/]/).pop())
    msg += `<br><span style="opacity:.6">${name}</span>`
  }
  const buttons = []
  if (page) {
    buttons.push({ text: t('settings.updateManualDownload'), class: 'primary', action: () => { closeModalSilent(); openExternalSilent(page) } })
  }
  buttons.push({ text: t('cartridge.ok'), class: buttons.length ? 'secondary' : 'primary', action: closeModal })
  showModal('⚠️', t('settings.updateInstallFailTitle'), msg, buttons)
}

// 检查更新流程内跳转下载页 (流程中切换弹窗, 避免叠加 exit 音效)
const openExternalSilent = (url) => {
  try {
    if (window.electronAPI && window.electronAPI.openExternal) {
      window.electronAPI.openExternal(url)
    }
  } catch (e) {
    console.error('[Settings] openExternal failed:', e)
  }
}

// ========== 关于页: 打开作者主页 (系统浏览器) ==========
const openExternal = (url) => {
  playSound('click')
  try {
    if (window.electronAPI && window.electronAPI.openExternal) {
      window.electronAPI.openExternal(url)
    }
  } catch (e) {
    console.error('[Settings] openExternal failed:', e)
  }
}

// ========== 决策46: 运行状态实时化 ==========
const refreshOccupied = async () => {
  try {
    if (window.electronAPI && window.electronAPI.getOccupiedPlugins) {
      const ids = await window.electronAPI.getOccupiedPlugins()
      occupiedIds.value = Array.isArray(ids) ? ids : []
    }
  } catch (e) {
    console.warn('[Settings] Failed to load occupied plugins:', e)
  }
}

// ========== 决策46: 弹窗 helpers ==========
// 插件图标优先用 iconSvg（图片），缺失才回退 emoji 字符
const svgSized = (svg, px) => String(svg || '').replace(/<svg\b/, `<svg width="${px}" height="${px}"`)
const pluginIconHtml = (plugin, px = 18) => {
  if (!plugin) return ''
  if (plugin.iconSvg) {
    const raw = plugin.iconColor || plugin.color
    const color = typeof raw === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : 'currentColor'
    return `<span style="display:inline-block;color:${color};vertical-align:-3px;margin-right:6px;line-height:0;">${svgSized(plugin.iconSvg, px)}</span>`
  }
  return escapeHtml(plugin.icon || '')
}

const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const showModal = (icon, title, message, buttons) => {
  modalIcon.value = icon
  modalTitle.value = title
  modalMessage.value = message
  modalButtons.value = buttons
  modalVisible.value = true
}

const closeModal = () => {
  playSound('exit')
  modalVisible.value = false
}

// 流程中切换到下一个弹窗 (避免叠加 exit 音效)
const closeModalSilent = () => {
  modalVisible.value = false
}

// ========== 决策46: 移除插件 ==========
const requestRemove = (plugin) => {
  if (!plugin) return
  // 运行中拦截 (含镜像另一窗口占用)
  if (occupiedIds.value.includes(plugin.id)) {
    playSound('error')
    showModal('⚠️', t('settings.removeTitle'),
      t('settings.removeRunningMsg', { name: escapeHtml(plugin.name) }),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
    return
  }
  playSound('click')
  showModal(
    '🗑️',
    t('settings.removeTitle'),
    t('settings.removeMsg', { name: `${pluginIconHtml(plugin)}${escapeHtml(plugin.name)}` }),
    [
      { text: t('settings.keepData'), class: 'primary', action: () => doRemove(plugin, false) },
      { text: t('settings.removeDataBtn'), class: 'danger', action: () => doRemove(plugin, true) },
      { text: t('cartridge.cancel'), class: 'secondary', action: closeModal }
    ]
  )
}

const doRemove = async (plugin, removeData) => {
  closeModalSilent()
  playSound('click')
  try {
    const { ipcRenderer } = require('electron')
    const r = await ipcRenderer.invoke('plugin-install:uninstall', plugin.id, { removeData })

    if (!r || !r.success) {
      playSound('error')
      showModal('❌', t('settings.removeFailTitle'),
        escapeHtml(r && r.error ? r.error : t('error.unknownError')),
        [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
      return
    }

    // 配置汇总 (决策46): 目录已删 (安装插件) → 不进名单, 重装 zip 即回;
    // 内置/保留目录 → 进"已移除名单"挡 DEFAULT/磁盘扫描回灌, 可恢复
    pluginStore.removePluginFromConfig(plugin, { trackRemoved: !r.removedDir })
    removedRecords.value = pluginStore.getRemovedRecords()
    if (detailIndex.value >= plugins.value.length) {
      detailIndex.value = plugins.value.length - 1
    }

    playSound('OK')
    showModal('✅', t('settings.removeOkTitle'),
      t('settings.removeOkMsg', {
        name: `${pluginIconHtml(plugin)}${escapeHtml(plugin.name)}`,
        data: r.removedData ? t('settings.dataDeleted') : t('settings.dataKept')
      }),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
  } catch (e) {
    console.error('[Settings] Remove plugin failed:', e)
    playSound('error')
    showModal('❌', t('settings.removeFailTitle'),
      escapeHtml(e.message || t('error.unknownError')),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
  }
}

// ========== 决策46: 恢复已移除插件 ==========
const restoreRemoved = async (record) => {
  playSound('click')
  try {
    const ok = await pluginStore.restorePlugin(record.id)
    removedRecords.value = pluginStore.getRemovedRecords()
    if (ok) {
      playSound('OK')
    } else {
      playSound('error')
      showModal('❌', t('settings.restoreFailTitle'),
        t('settings.restoreMissingMsg', { name: escapeHtml(record.name) }),
        [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
    }
  } catch (e) {
    console.error('[Settings] Restore plugin failed:', e)
    playSound('error')
    showModal('❌', t('settings.restoreFailTitle'),
      escapeHtml(e.message || t('error.unknownError')),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }])
  }
}

// ========== 决策46: 拖拽排序 ==========
const onDragStart = (e, plugin) => {
  dragPluginId.value = plugin.id
  e.dataTransfer.effectAllowed = 'move'
  // Firefox 需要 setData 才会启动拖拽
  try { e.dataTransfer.setData('text/plain', plugin.id) } catch (_) { /* ignore */ }
}

const onDragOver = (e, plugin) => {
  // 外部文件在 Linux 下 effectAllowed 常为 'copy'; 写死 'move' 会让 Chromium
  // 取消放置(drop 不派发)。仅当拖拽源允许 move 时才声明 move。
  const ea = e.dataTransfer?.effectAllowed || 'all'
  const canMove = ea === 'all' || ea === 'uninitialized' || String(ea).includes('move')
  e.dataTransfer.dropEffect = canMove ? 'move' : 'copy'
  if (dragPluginId.value === plugin.id) {
    dropTargetId.value = null
    return
  }
  const rect = e.currentTarget.getBoundingClientRect()
  dropBefore.value = e.clientY < rect.top + rect.height / 2
  dropTargetId.value = plugin.id
}

const onDrop = (plugin) => {
  const fromId = dragPluginId.value
  const before = dropBefore.value
  dragPluginId.value = null
  dropTargetId.value = null
  if (!fromId || fromId === plugin.id) return

  const list = plugins.value
  const targetIdx = list.findIndex(p => p.id === plugin.id)
  const fromIdx = list.findIndex(p => p.id === fromId)
  if (targetIdx === -1 || fromIdx === -1) return

  // 目标最终下标: 上半区插到目标前, 下半区插到目标后; 源在前则左移补偿
  let to = before ? targetIdx : targetIdx + 1
  if (fromIdx < to) to -= 1
  if (pluginStore.movePlugin(fromId, to)) {
    // 选中跟随被移动项
    if (currentSide.value === 'right') {
      detailIndex.value = pluginStore.plugins.findIndex(p => p.id === fromId)
    }
    playSound('click')
  }
}

const onDragEnd = () => {
  dragPluginId.value = null
  dropTargetId.value = null
}

// ========== 决策46: 键盘排序 (Ctrl+↑/↓) ==========
const moveCurrent = (delta) => {
  const list = plugins.value
  const from = detailIndex.value
  if (from < 0 || from >= list.length) return
  const to = from + delta
  if (to < 0 || to >= list.length) return
  if (pluginStore.movePlugin(list[from].id, to)) {
    detailIndex.value = to
    playSound('click')
  }
}

// Execute action for selected detail item (Enter key)
const executeDetailAction = () => {
  if (detailIndex.value < 0) return
  
  switch (selectedTab.value) {
    case 0: // Sound settings
      if (detailIndex.value === 0) {
        // Toggle sound effects
        toggleSoundEnabled()
      } else if (detailIndex.value === 2) {
        // Test sound
        testSound()
      }
      break
    case 1: // Theme settings (决策55: 注册表驱动)
      {
        const action = themeDetailActions.value[detailIndex.value]
        if (action) activateTheme(action)
      }
      break
    case 2: // Language settings
      if (detailIndex.value === 0) {
        setLanguage('zh')
      } else if (detailIndex.value === 1) {
        setLanguage('en')
      }
      break
    case 3: // Plugin settings
      // Plugin items are display only, no action on Enter
      break
    case 4: // About settings
      if (detailIndex.value === 0) {
        checkUpdate()
      } else if (detailIndex.value >= 1 && detailIndex.value <= 3) {
        const link = author.links[detailIndex.value - 1]
        if (link) openExternal(link.url)
      }
      break
  }
}

// Keyboard navigation
const handleKeydown = (e) => {
  // 如果焦点在输入元素中，只处理Escape键
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
    if (e.key === 'Escape') {
      closeSettings()
    }
    return
  }

  // 弹窗打开时键盘交给 Modal (其自带 document 监听), 设置页不响应 (决策46)
  if (modalVisible.value) {
    return
  }
  
  if (e.key === 'Escape') {
    closeSettings()
    return
  }
  
  // 左侧栏导航
  if (currentSide.value === 'left') {
    // 上下箭头键切换标签页
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault()
      selectedTab.value = Math.max(0, selectedTab.value - 1)
      detailIndex.value = -1
      playSound('click')
    }
    
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault()
      selectedTab.value = Math.min(tabs.value.length - 1, selectedTab.value + 1)
      detailIndex.value = -1
      playSound('click')
    }
    
    // 右箭头键或Enter键切换到右侧栏
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (detailItemCount.value > 0) {
        currentSide.value = 'right'
        detailIndex.value = 0
        playSound('click')
      }
    }
    
    // 左箭头键无操作（已在最左侧）
  }
  
  // 右侧栏导航
  else if (currentSide.value === 'right') {
    // Ctrl+↑/↓ 移动排序 (决策46, 仅插件页)
    if ((e.ctrlKey || e.metaKey) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      if (selectedTab.value === 3) {
        moveCurrent(e.key === 'ArrowUp' ? -1 : 1)
      }
      return
    }

    // Delete/Backspace 打开移除确认 (决策46, 仅插件页)
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedTab.value === 3 && detailIndex.value >= 0) {
      e.preventDefault()
      requestRemove(plugins.value[detailIndex.value])
      return
    }

    // 主题 Tab: 主题卡是两列网格, 通用列表导航会斜着跳 —— 用网格语义
    // (↑/↓ 整行跳, ←/→ 行内移动; 最左列按 ← 才回左侧栏)。非方向键返回 null,
    // 落到下面通用分支 (Enter 执行选中项)
    if (selectedTab.value === 1) {
      const step = gridNavigate(detailIndex.value, detailItemCount.value, 2, e.key)
      if (step) {
        e.preventDefault()
        if (step.exit) {
          currentSide.value = 'left'
          detailIndex.value = -1
        } else {
          detailIndex.value = step.index
        }
        playSound('click')
        return
      }
    }

    // 上下箭头键移动细节焦点
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault()
      if (detailItemCount.value > 0) {
        detailIndex.value = Math.max(0, detailIndex.value - 1)
        playSound('click')
      }
    }
    
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault()
      if (detailItemCount.value > 0) {
        detailIndex.value = Math.min(detailItemCount.value - 1, detailIndex.value + 1)
        playSound('click')
      }
    }
    
    // 左箭头键：直接回到左侧栏
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault()
      currentSide.value = 'left'
      detailIndex.value = -1
      playSound('click')
    }
    
    // 右箭头键：移动到下一个项目
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault()
      if (detailItemCount.value > 0) {
        detailIndex.value = Math.min(detailItemCount.value - 1, detailIndex.value + 1)
        playSound('click')
      }
    }
    
    // Enter键：执行当前选中项
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      executeDetailAction()
    }
  }
}

// Lifecycle
onMounted(() => {
  loadSettings()
  document.addEventListener('keydown', handleKeydown)
  
  // Get platform info
  if (window.nodeInfo) {
    platform.value = window.nodeInfo.platform
  }

  // 应用版本 (主进程 app.getVersion(), 避免硬编码)
  try {
    if (window.electronAPI && window.electronAPI.getAppVersion) {
      Promise.resolve(window.electronAPI.getAppVersion()).then((v) => {
        if (v) appVersion.value = `v${v}`
      }).catch(() => {})
    }
  } catch (e) {
    console.error('[Settings] getAppVersion failed:', e)
  }

  // 决策46: 运行状态实时化 (初始拉取 + 生命周期事件增删)
  refreshOccupied()
  try {
    if (window.electronAPI) {
      if (window.electronAPI.onPluginStarted) {
        unsubPluginStarted = window.electronAPI.onPluginStarted((pluginId) => {
          if (pluginId && !occupiedIds.value.includes(pluginId)) {
            occupiedIds.value.push(pluginId)
          }
        })
      }
      if (window.electronAPI.onPluginClosed) {
        unsubPluginClosed = window.electronAPI.onPluginClosed((pluginId) => {
          occupiedIds.value = occupiedIds.value.filter(id => id !== pluginId)
        })
      }
    }
  } catch (e) {
    console.warn('[Settings] Failed to register plugin lifecycle handlers:', e)
  }

  // 已移除名单
  removedRecords.value = pluginStore.getRemovedRecords()
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
  const safeUnsub = (fn) => { try { if (fn) fn() } catch (e) { /* ignore */ } }
  safeUnsub(unsubPluginStarted)
  unsubPluginStarted = null
  safeUnsub(unsubPluginClosed)
  unsubPluginClosed = null
})
</script>

<style scoped>
.settings-view {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: var(--bg-secondary);
  border-radius: 50px;
  border: 3px solid var(--border-color);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  z-index: 1002;
  animation: slideIn 0.3s ease;
}

@keyframes slideIn {
  from {
    transform: translateY(20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

/* Header */
.settings-header {
  height: 50px;
  background: var(--bg-secondary);
  border-bottom: 2px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
}

.settings-logo {
  display: flex;
  align-items: center;
  gap: 8px;
}

.logo-icon {
  font-size: 20px;
}

.logo-text {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 14px;
  color: var(--accent-primary);
}

.settings-close-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--accent-primary);
  font-size: 12px;
  font-weight: bold;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}



/* Content */
.settings-content {
  flex: 1;
  display: flex;
  overflow: hidden;
}

/* Navigation */
.settings-nav {
  width: 148px;
  background: var(--bg-primary);
  border-right: 2px solid var(--border-color);
  padding: 16px 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-tab {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 12px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}

.nav-tab.selected {
  background: var(--bg-card);
  color: var(--accent-primary);
  border-left: 3px solid var(--accent-primary);
}

.tab-icon {
  font-size: 16px;
}

.tab-label {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 10px;
  white-space: nowrap;
}

/* 中文标签字更窄, 恢复大字号更清晰; 英文像素字体偏宽, 保持 10px 才装得下 */
.settings-nav.lang-zh .tab-label {
  font-size: 13px;
}

/* Panel */
.settings-panel {
  flex: 1;
  padding: 24px;
  overflow-y: auto;
}

.tab-content {
  animation: fadeIn 0.2s ease;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* Setting Groups */
.setting-group {
  background: var(--bg-card);
  border-radius: 12px;
  border: 2px solid var(--border-color);
  padding: 20px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid var(--border-color);
}

.setting-row:last-child {
  border-bottom: none;
}

.setting-row.disabled {
  opacity: 0.5;
  pointer-events: none;
}

.setting-label {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 13px;
  color: var(--text-primary);
}

/* Toggle Switch (small) */
.toggle-switch.small {
  width: 40px;
  height: 20px;
}

.toggle-switch.small .toggle-knob {
  width: 14px;
  height: 14px;
}

.toggle-switch.small.active .toggle-knob {
  left: 22px;
}

/* Volume Control */
.volume-control {
  display: flex;
  align-items: center;
  gap: 12px;
}

.volume-icon {
  font-size: 16px;
}

.volume-slider {
  width: 120px;
  height: 6px;
  -webkit-appearance: none;
  appearance: none;
  background: var(--toggle-bg);
  border-radius: 3px;
  outline: none;
}

.volume-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  background: var(--accent-primary);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 0 8px var(--shadow-color);
}

.volume-slider::-moz-range-thumb {
  width: 16px;
  height: 16px;
  background: var(--accent-primary);
  border-radius: 50%;
  cursor: pointer;
  border: none;
  box-shadow: 0 0 8px var(--shadow-color);
}

.volume-value {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--text-secondary);
  min-width: 35px;
  text-align: right;
}

/* Test Sound Button */
.test-sound-btn {
  margin-top: 16px;
  padding: 10px 20px;
  background: var(--bg-slot);
  border: 2px solid var(--border-color);
  border-radius: 8px;
  color: var(--accent-primary);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: all 0.2s ease;
}

.test-sound-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-icon {
  font-size: 12px;
}

.btn-text {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
}

/* Theme Options */
.theme-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.theme-option {
  flex: 1;
  padding: 16px;
  background: var(--bg-slot);
  border: 2px solid var(--border-color);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.theme-option.active {
  border-color: var(--accent-primary);
  box-shadow: 0 0 15px var(--shadow-color);
}

.theme-preview {
  width: 80px;
  height: 60px;
  border-radius: 8px;
  overflow: hidden;
  border: 2px solid var(--border-color);
}

.theme-preview.light {
  background: #FFF8E8;
}

.theme-preview.light .preview-header {
  height: 12px;
  background: #FFF3D6;
  border-bottom: 1px solid #E8DCC8;
}

.theme-preview.light .preview-body {
  height: 48px;
  background: #FFFEFB;
}

.theme-preview.dark {
  background: #0a0a0a;
}

.theme-preview.dark .preview-header {
  height: 12px;
  background: #141414;
  border-bottom: 1px solid #333;
}

.theme-preview.dark .preview-body {
  height: 48px;
  background: #1a1a1a;
}

/* 掌机实装预览 (决策55): 注塑塑料 + LCD 磷光绿 + 电源红 */
.theme-preview.handheld {
  background: linear-gradient(160deg, #1c2026 0%, #0f1216 100%);
  border-color: #060708;
  position: relative;
}

.theme-preview.handheld::after {
  content: '';
  position: absolute;
  top: 4px;
  right: 4px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffb08c, #ff4d2e 60%, #a81f00);
  box-shadow: 0 0 5px rgba(255, 77, 46, 0.9);
}

.theme-preview.handheld .preview-header {
  height: 12px;
  background: linear-gradient(180deg, #262b31 0%, #181c20 100%);
  border-bottom: 1px solid #000;
}

.theme-preview.handheld .preview-body {
  height: 48px;
  background:
    repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.22) 0 1px, transparent 1px 3px),
    linear-gradient(180deg, #081108 0%, #0d1c0f 100%);
}

/* 接触印样预览 (决策61): 灯箱暖白 + 斜置胶片条 + 选中格的红墨框 */
.theme-preview.contact {
  background:
    repeating-linear-gradient(0deg, rgba(120, 96, 60, 0.10) 0 1px, transparent 1px 8px),
    repeating-linear-gradient(90deg, rgba(120, 96, 60, 0.10) 0 1px, transparent 1px 8px),
    radial-gradient(ellipse 90% 80% at 50% 30%, #FFFDF4 0%, #F1EBDC 100%);
  border-color: #D8CCB4;
  position: relative;
  overflow: hidden;
}

/* 胶片条: 斜穿预览, 两端出血; 画幅 = 中段暖白, 齿孔 = 上下背光点 */
.theme-preview.contact .preview-body {
  position: absolute;
  left: -14px;
  right: -14px;
  top: 22px;
  height: 30px;
  background-image:
    radial-gradient(circle at 3px 3px, rgba(250, 245, 231, 0.95) 1.2px, transparent 1.6px),
    radial-gradient(circle at 3px 3px, rgba(250, 245, 231, 0.95) 1.2px, transparent 1.6px),
    repeating-linear-gradient(90deg, rgba(250, 245, 231, 0.92) 0 21px, #14110d 21px 25px),
    linear-gradient(180deg, #24201b 0%, #100d0a 100%);
  background-size: 8px 6px, 8px 6px, 100% 15px, 100% 100%;
  background-position: 0 1px, 0 calc(100% - 1px), 0 50%, 0 0;
  background-repeat: repeat-x, repeat-x, repeat-x, no-repeat;
  transform: rotate(-6deg);
  box-shadow: 0 4px 8px rgba(60, 42, 24, 0.28);
}

.theme-preview.contact .preview-header {
  height: 12px;
  background: transparent;
  border-bottom: 1px solid rgba(58, 44, 28, 0.25);
}

/* 选中格: 与主题内一致, 用红墨描边而不是圈 (圈会溢出画幅) */
.theme-preview.contact::after {
  content: '';
  position: absolute;
  width: 21px;
  height: 13px;
  left: 30px;
  top: 29px;
  border: 1.5px solid #d8472b;
  border-radius: 1px;
  box-shadow: inset 0 0 0 1px rgba(248, 244, 231, 0.9);
}

/* 恢复官方样式入口预览: 半官方黑黄对角拼接 */
.theme-preview.restore {
  background: linear-gradient(135deg, #0a0a0a 0%, #0a0a0a 50%, #FFF8E8 50%, #FFF3D6 100%);
  border-color: var(--border-color);
}

.theme-preview.restore .preview-header {
  height: 12px;
  background: transparent;
  border-bottom: 1px dashed #666;
}

.theme-preview.restore .preview-body {
  height: 48px;
  background: transparent;
}

/* 主题分区标签 (官方样式 / 非官方主题) */
.theme-section-label {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--text-muted);
  letter-spacing: 1px;
  margin: 6px 2px 8px;
  user-select: none;
}

/* 官方徽标 */
.official-tag {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 4px;
  color: var(--bg-primary);
  background: var(--accent-primary);
  user-select: none;
}

/* 恢复官方样式卡片: 虚线边框提示"回到官方" */
.theme-option.restore {
  border-style: dashed;
}

.theme-name {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--text-primary);
}

/* Language Options */
.language-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.language-option {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: var(--bg-slot);
  border: 2px solid var(--border-color);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}

/* 当前语言不再单独描边/发光: 高亮只属于键盘光标选中的那一项 (selected),
   「使用中」仅由右侧 in-use 标签表达, 否则两套高亮会同时出现 (2026-12-02) */

.lang-flag {
  font-size: 24px;
}

.lang-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lang-name {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 13px;
  color: var(--text-primary);
}

.lang-native {
  font-family: var(--font-ui);
  font-size: 14px;
  color: var(--text-secondary);
}

.lang-check {
  font-size: 16px;
  color: var(--accent-primary);
  font-weight: bold;
}

/* Plugin List */
.plugin-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.plugin-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: var(--bg-slot);
  border-radius: 8px;
  border: 1px solid var(--border-color);
}

.plugin-icon {
  font-size: 24px;
  display: inline-flex;
  align-items: center;
}

/* v-html 插入的 svg 拿不到 scoped 属性，必须用 :deep() 才能命中 */
.icon-svg {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.plugin-icon :deep(.icon-svg svg) {
  width: 22px;
  height: 22px;
  display: block;
  color: var(--icon-color, var(--accent-primary, #00ff88));
}

.light-mode .plugin-icon :deep(.icon-svg svg) {
  filter: brightness(0.72);
}

.plugin-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.plugin-name {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 13px;
  color: var(--text-primary);
}

.plugin-version {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--text-muted);
}

.plugin-status {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
}

.plugin-status.running {
  color: var(--accent-primary);
}

.plugin-status.idle,
.plugin-status.unloaded {
  color: var(--text-muted);
}

/* ========== 插件页: 拖拽排序 / 移除 / 已移除 (决策46) ========== */
.plugin-item {
  cursor: pointer;
}

.plugin-grip {
  font-size: 14px;
  line-height: 1;
  color: var(--text-muted);
  cursor: grab;
  user-select: none;
  padding: 2px 0;
  transition: color 0.15s ease;
}

.plugin-item:hover .plugin-grip {
  color: var(--accent-primary);
}

.plugin-item:active .plugin-grip {
  cursor: grabbing;
}

.plugin-item.dragging {
  opacity: 0.4;
}

.plugin-item.drop-before {
  border-top: 2px solid var(--accent-primary);
}

.plugin-item.drop-after {
  border-bottom: 2px solid var(--accent-primary);
}

.plugin-remove-btn {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.plugin-remove-btn:hover {
  color: #ff0040;
  border-color: #ff0040;
  box-shadow: 0 0 8px rgba(255, 0, 64, 0.4);
}

/* 已移除区 */
.removed-section {
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px dashed var(--border-color);
}

.removed-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 2px;
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--text-muted);
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  transition: color 0.15s ease;
}

.removed-toggle:hover {
  color: var(--accent-secondary);
}

.removed-arrow {
  font-size: 12px;
}

.removed-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;
}

.removed-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  background: var(--bg-slot);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  opacity: 0.75;
}

.removed-icon {
  font-size: 16px;
  display: inline-flex;
  align-items: center;
}

.removed-icon :deep(.icon-svg svg) {
  width: 16px;
  height: 16px;
  display: block;
  color: var(--accent-primary, #00ff88);
}

.removed-name {
  flex: 1;
  min-width: 0;
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.restore-btn {
  flex-shrink: 0;
  padding: 4px 12px;
  border-radius: 6px;
  border: 1px solid var(--accent-primary);
  background: transparent;
  color: var(--accent-primary);
  cursor: pointer;
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  transition: all 0.15s ease;
}

.restore-btn:hover {
  background: var(--accent-primary);
  color: #0a0a0a;
}

/* About Section */
.about-section {
  padding: 24px 20px;
}

/* 头部: logo + 标题/描述 */
.about-head {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}

.about-logo {
  width: 64px;
  height: 64px;
  object-fit: contain;
  flex-shrink: 0;
  filter: drop-shadow(0 0 2px color-mix(in srgb, var(--shadow-color) 25%, transparent));
}

.about-head-text {
  text-align: left;
  min-width: 0;
}

.about-title {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 20px;
  color: var(--accent-primary);
  margin-bottom: 6px;
  text-shadow: 0 0 2px color-mix(in srgb, var(--accent-primary) 22%, transparent);
}

.about-desc {
  font-family: var(--font-ui);
  font-size: 14px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.about-links {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.about-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 16px;
  background: var(--bg-slot);
  border-radius: 6px;
}

/* 检查更新按钮 (靠最右侧) */
.about-update-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  padding: 5px 12px;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: transparent;
  color: var(--accent-primary);
  font-family: var(--font-ui);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.about-update-btn:hover {
  border-color: var(--accent-primary);
  box-shadow: 0 0 10px var(--shadow-color);
  transform: scale(1.05);
}

.about-update-btn .btn-icon {
  font-size: 12px;
}

/* 关于作者 */
.about-author {
  margin-top: 22px;
  padding-top: 16px;
  border-top: 2px solid var(--border-color);
}

.about-author-title {
  font-family: var(--font-ui);
  font-size: 13px;
  color: var(--text-secondary);
  letter-spacing: 2px;
  margin-bottom: 14px;
  text-align: left;
}

.about-author-body {
  display: flex;
  align-items: center;
  gap: 16px;
}

.author-avatar {
  width: 72px;
  height: 72px;
  object-fit: contain;
  flex-shrink: 0;
  filter: drop-shadow(0 0 10px var(--shadow-color));
}

.author-info {
  text-align: left;
  min-width: 0;
}

.author-name {
  font-family: var(--font-ui);
  font-size: 18px;
  font-weight: 700;
  color: var(--accent-primary);
  text-shadow: 0 0 10px var(--shadow-color);
  margin-bottom: 4px;
}

.author-sign {
  font-family: var(--font-ui);
  font-size: 13px;
  color: var(--text-secondary);
  margin-bottom: 10px;
}

.author-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.author-link {
  padding: 4px 12px;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: transparent;
  color: var(--accent-tertiary, #00d4ff);
  font-family: var(--font-ui);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.author-link:hover {
  border-color: var(--accent-tertiary, #00d4ff);
  box-shadow: 0 0 10px var(--shadow-color);
  transform: scale(1.05);
}

.link-label {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--text-muted);
}

.link-value {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--text-primary);
}

/* 版本行 (唯一带「检查更新」按钮的行): 值靠右, 与按钮组成右侧群组。
   之前只有按钮带 margin-left:auto, 值被挤在「版本」标签旁边, 与下面两行
   右对齐的值不成一条线 (2026-11-26 用户反馈) */
.about-link.detail-item .link-value {
  margin-left: auto;
  text-align: right;
}

.about-link.detail-item .about-update-btn {
  margin-left: 0; /* 间距交给 .about-link 的 gap, 避免与值之间多出 24px */
}

/* Footer */
.settings-footer {
  height: 36px;
  background: var(--bg-secondary);
  border-top: 2px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: center;
}

.footer-hint {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--text-muted);
}

/* Light mode overrides */
.light-mode .settings-view {
  background: var(--bg-secondary);
  border-color: var(--border-color);
}

.light-mode .settings-nav {
  background: var(--bg-primary);
  border-color: var(--border-color);
}

.light-mode .nav-tab.selected {
  background: var(--bg-card);
  border-left-color: var(--accent-primary);
}

.light-mode .theme-preview.light {
  border-color: #E8DCC8;
}

.light-mode .theme-preview.dark {
  border-color: #333;
}

/* Detail item base */
.detail-item {
  border: 2px solid transparent;
  border-radius: 8px;
  transition: all 0.2s ease;
}

/* Detail item selected state */
/* 光晕先后两版都嫌亮: 最终暗/浅统一去掉外发光, 只靠红色描边 + 卡片底色标识选中 (2026-11-26) */
.detail-item.selected {
  background: var(--bg-card);
  border-color: var(--accent-primary);
  box-shadow: none;
  transform: translateY(-2px);
  padding-left: 12px;
  padding-right: 12px;
}

/* 焦点描边统一在 main.css 的 `:focus, :focus-visible { outline: none }` 里处理,
   组件内不再各自声明 (原先这里按类名逐个 outline:none, 漏一个就会冒出系统黄框) */

/* Toggle with status */
.toggle-with-status {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* In Use Tag */
.in-use-tag {
  font-family: 'Press Start 2P', var(--font-ui);
  font-size: 12px;
  color: var(--accent-primary);
  background: var(--bg-slot);
  padding: 3px 8px;
  border-radius: 4px;
  white-space: nowrap;
}

/* Language check (deprecated, replaced by in-use-tag) */
.lang-check {
  display: none;
}
</style>
