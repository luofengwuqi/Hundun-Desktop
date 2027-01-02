<template>
  <!-- 单一 .console 容器，始终存在 -->
  <div class="console" :class="{ 'light-mode': !isDarkMode, 'crt-on': crtOn, 'crt-off': crtOff }">

    <!-- ===== 母程序视图 ===== -->
    <div class="parent-view">
      <!-- 装饰螺丝 -->
      <div class="deco-screw screw-tl"></div>
      <div class="deco-screw screw-tr"></div>
      <div class="deco-screw screw-bl"></div>
      <div class="deco-screw screw-br"></div>

      <!-- 头部 -->
      <header class="header">
        <div class="toggle-container">
          <span class="toggle-label">{{ t('settings.dark') }}</span>
          <div 
            class="toggle-switch" 
            :class="{ active: !isDarkMode, disabled: isMirror }"
            @click="toggleTheme"
          >
            <div class="toggle-knob"></div>
          </div>
          <span class="toggle-label">{{ t('settings.light') }}</span>
          <div class="status-dot"></div>
        </div>
        <!-- 右上角按钮组 -->
        <div class="header-buttons">
          <button class="header-pin-btn" @click="togglePin" :class="{ pinned: isPinned }" :title="isPinned ? '取消置顶' : '窗口置顶'">
            📌
          </button>
          <button class="header-min-btn" @click="minimizeApp" :title="t('app.minimize')"></button>
          <button class="header-close-btn" @click="quitApp" :title="t('app.exit')">
            ✕
          </button>
        </div>
      </header>

      <!-- 主内容 -->
      <main class="content">
        <!-- 卡带信息栏 -->
        <div class="cartridge-info">
          <span v-if="selectedRow === 0 && selectedIndex >= 0 && shelfPlugins[selectedIndex]" class="cartridge-info-name">
            {{ shelfPlugins[selectedIndex].name }}
          </span>
          <span v-else-if="selectedRow === 1" class="cartridge-info-name">
            {{ bottomRowNames[selectedCol] }}
          </span>
          <span v-else class="cartridge-info-empty">{{ t('app.selectHint') }}</span>
        </div>

        <!-- 卡带货架 (水平滚动) -->
        <div class="cartridge-shelf" ref="shelfRef" @wheel="handleWheel">
          <div class="cartridge-row">
            <div 
              v-for="(plugin, idx) in shelfPlugins" 
              :key="plugin.id"
              class="cartridge"
              :class="{ 
                selected: selectedRow === 0 && idx === selectedIndex,
                dragging: dragPlugin && dragPlugin.id === plugin.id
              }"
              :style="{ '--cartridge-color': plugin.color, '--icon-color': plugin.iconColor || plugin.color }"
              :draggable="selectedRow === 0 && idx === selectedIndex"
              @dragstart="handleDragStart($event, plugin)"
              @dragend="handleDragEnd"
              @click="handleCartridgeClick(idx)"
            >
              <div class="cartridge-icon"><span v-if="plugin.iconSvg" class="icon-svg" v-html="plugin.iconSvg"></span><template v-else>{{ plugin.icon }}</template></div>
              <div class="cartridge-title">{{ plugin.name }}</div>
              <div class="cartridge-id">#{{ String(idx + 1).padStart(3, '0') }}</div>
              <div v-if="foreignIds.includes(plugin.id)" class="cartridge-running">{{ t('cartridge.running') }}</div>
              <div v-else-if="foreignParkedIds.includes(plugin.id)" class="cartridge-running cartridge-parked">{{ t('cartridge.parked') }}</div>
            </div>
          </div>
        </div>

        <!-- 底部行：按钮 + 插槽 -->
        <div class="slot-row">
          <div class="slot-buttons">
            <button 
              class="slot-btn" 
              :class="{ selected: selectedRow === 1 && selectedCol === 0 }"
              :disabled="isMirror"
              :title="isMirror ? t('mirror.notice') : ''"
              @click="handleBtnAddClick"
            >
              <span class="slot-btn-icon">+</span>
            </button>
            <button 
              class="slot-btn" 
              :class="{ selected: selectedRow === 1 && selectedCol === 1 }"
              :disabled="isMirror"
              :title="isMirror ? t('mirror.notice') : ''"
              @click="handleBtnSettingsClick"
            >
              <span class="slot-btn-icon">⚙</span>
            </button>
            <button 
              class="slot-btn mirror-btn" 
              :class="{ selected: selectedRow === 1 && selectedCol === 2, active: mirrorActive }"
              :disabled="isMirror"
              :title="isMirror ? t('mirror.notice') : t('bottom.mirror')"
              @click="handleBtnMirrorClick"
            >
              <!-- 双镜对开: 左右两块对称方形镜面, 线性描边同 fast-cmd 刷新按钮 -->
              <svg class="slot-btn-icon mirror-btn-icon" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2"
                   stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="4" y="6.5" width="6" height="11" rx="1.5" fill="currentColor" fill-opacity="0.16" />
                <rect x="14" y="6.5" width="6" height="11" rx="1.5" fill="currentColor" fill-opacity="0.16" />
              </svg>
            </button>
            <button 
              class="slot-btn repo-btn-icon" 
              :class="{ selected: selectedRow === 1 && selectedCol === 3 }"
              :disabled="isMirror"
              :title="isMirror ? t('mirror.notice') : t('bottom.repo')"
              @click="handleBtnRepoClick"
            >
              <!-- 仓库/抽屉: 方箱 + 中间推送箭头 -->
              <svg class="slot-btn-icon" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2"
                   stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 9h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" fill="currentColor" fill-opacity="0.16" />
                <path d="M4 9l2-4h12l2 4" />
                <path d="M12 16V11" />
                <path d="M9.5 13.5L12 11l2.5 2.5" />
              </svg>
            </button>
          </div>

          <!-- 镜像程序提示: 按钮群右侧 -->
          <span v-if="isMirror" class="mirror-notice">{{ t('mirror.notice') }}</span>

          <div 
            class="cartridge-slot" 
            ref="slotRef"
            :class="{ 
              selected: selectedRow === 1 && selectedCol === 4,
              'drag-over': isDragOver
            }"
            @dragover.prevent="handleDragOver"
            @dragleave="handleDragLeave"
            @drop="handleDrop"
            @click="handleSlotClick"
          >
            <div v-if="slotPlugin" class="slot-cartridge" :style="{ '--cartridge-color': slotPlugin.color, '--icon-color': slotPlugin.iconColor || slotPlugin.color }">
              <div class="slot-cartridge-icon"><span v-if="slotPlugin.iconSvg" class="icon-svg" v-html="slotPlugin.iconSvg"></span><template v-else>{{ slotPlugin.icon }}</template></div>
              <div class="slot-cartridge-name">{{ slotPlugin.name }}</div>
            </div>
            <span v-else class="slot-empty">{{ t('cartridge.slotEmpty') }}</span>
          </div>
        </div>
      </main>

      <!-- 底部 -->
      <footer class="footer">
        <span class="footer-info">HUNDUN DESKTOP</span>
      </footer>
    </div>

    <!-- ===== 加载蒙版 (在 .console 内部，绝对定位覆盖全部内容) ===== -->
    <LoadingMask :phase="maskPhase" :childMode="false" />

    <!-- 弹窗 -->
    <Modal
      v-if="modalVisible"
      :icon="modalIcon"
      :icon-svg="modalIconSvg"
      :icon-color="modalIconColor"
      :title="modalTitle"
      :message="modalMessage"
      :buttons="modalButtons"
      :size="modalSize"
      :title-size="modalTitleSize"
      @close="handleModalClose"
    />

    <!-- 设置页面 -->
    <Settings 
      v-if="settingsVisible"
      @close="closeSettings"
    />

    <!-- 仓库页 (决策67: 用户数据 git 远端同步) -->
    <SyncView
      v-if="repoVisible"
      @close="closeRepo"
    />

    <!-- 帮助页 (可复用: 盖在设置页/仓库页之上) -->
    <HelpView
      v-if="helpTopicId"
      :topic-id="helpTopicId"
      @close="closeHelp"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, provide, defineAsyncComponent } from 'vue'
import { useThemeStore } from './stores/theme'
import { usePluginStore } from './stores/plugin'
import { useI18nStore } from './stores/i18n'
import { playSound } from './utils/audio'
import Modal from './components/Modal.vue'
import LoadingMask from './components/LoadingMask.vue'
import { HELP_PROVIDE_KEY } from './composables/useHelp.js'

const themeStore = useThemeStore()
const pluginStore = usePluginStore()
const i18nStore = useI18nStore()
const loadSettingsView = () => import('./components/Settings.vue')
const Settings = defineAsyncComponent(loadSettingsView)
const SyncView = defineAsyncComponent(() => import('./components/SyncView.vue'))
const HelpView = defineAsyncComponent(() => import('./components/HelpView.vue'))

// i18n
const t = (key, params = {}) => i18nStore.t(key, params)

// ========== 过渡状态 ==========
// 子程序现在是独立 BrowserWindow，不再需要 Vue 组件切换
// 过渡动画由主进程协调，母程序只负责卡带UI和按钮事件
const maskPhase = ref('hidden')
const isTransitioning = ref(false)
// 母程序 CRT 开机动画 (决策80 补充): 子程序返回时界面从一条亮线展开
const crtOn = ref(false)
// 母程序 CRT 关机动画 (决策80 补充): 进入子程序时界面收束成一条亮线再消失
const crtOff = ref(false)
const CRT_OFF_MS = 200
// 退出流程已启动 (头部 ✕ / Esc 共用), 防止连按重复发 window-close
const isQuitting = ref(false)
// 蒙版动画计时器 (进入: 拉下后启动子程序; 退出: 动画结束复位)
let maskTimer = null
const MASK_EXIT_MS = 300
const clearMaskTimer = () => {
  if (maskTimer) {
    clearTimeout(maskTimer)
    maskTimer = null
  }
}

// ========== 母程序状态 ==========
const isDarkMode = computed(() => themeStore.isDarkMode)
const allPlugins = computed(() => pluginStore.plugins)
const shelfPlugins = ref([])
const slotPlugin = ref(null)
const selectedIndex = ref(-1)
const selectedRow = ref(0)
const selectedCol = ref(0)
const dragPlugin = ref(null)
const isDragOver = ref(false)
const bottomRowNames = computed(() => [
  t('bottom.add'),
  t('bottom.settings'),
  t('bottom.mirror'),
  t('bottom.repo'),
  t('bottom.slot')
])

// ========== 镜像模式状态 (决策45) ==========
// 本窗口角色: 'main' 完整权限 | 'mirror' 镜像受限 (仅允许运行子程序)
const windowRole = ref((window.nodeInfo && window.nodeInfo.windowRole) || 'main')
const isMirror = computed(() => windowRole.value === 'mirror')
// 镜像窗口是否已开 (镜像按钮高亮)
const mirrorActive = ref(false)
// 在**其他窗口**运行中的插件 (卡带徽章 + 冲突拦截)
const foreignIds = ref([])
const foreignParkedIds = ref([])

watch(() => slotPlugin.value?.id, (pluginId, previousId) => {
  if (previousId && previousId !== pluginId) window.electronAPI?.releaseParkedSlot(previousId)
})

// 弹窗状态
const modalVisible = ref(false)
const modalIcon = ref('')
const modalIconSvg = ref('')
const modalIconColor = ref('')
const modalTitle = ref('')
const modalMessage = ref('')
const modalButtons = ref([])
const modalSize = ref('normal')
const modalTitleSize = ref('normal')

// 设置页面状态
const settingsVisible = ref(false)
const repoVisible = ref(false)

// 帮助页 (可复用主机): 任意子组件 useHelp().openHelp('topic-id') 即可打开。
// 这里只管"当前打开哪篇"，正文在 help/topics.js，渲染在 HelpView.vue。
const helpTopicId = ref('')
const openHelp = (topicId) => {
  helpTopicId.value = topicId
  playSound('setting')
}
const closeHelp = () => { helpTopicId.value = '' }
provide(HELP_PROVIDE_KEY, openHelp)

// DOM 引用
const shelfRef = ref(null)
const slotRef = ref(null)

// ========== 工具函数 ==========
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

// HTML 转义（插件名/错误信息会经 v-html 渲染，防止外部内容注入）
const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

// 卡带图标优先用 manifest 的 iconSvg（图片），缺失时才回退 emoji 字符。
// 弹窗正文走 v-html，图标以行内样式内联，尺寸/颜色不依赖 scoped 样式。
const safeIconColor = (plugin) => {
  const c = plugin && (plugin.iconColor || plugin.color)
  return typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : 'currentColor'
}

// 给内联 SVG 补上尺寸（原字符串无 width/height，缺省会按 300x150 撑开）
const svgSized = (svg, px) => String(svg || '').replace(/<svg\b/, `<svg width="${px}" height="${px}"`)

// 返回「图标 + 名字」的 HTML 片段；名字由调用方先转义
const pluginIconHtml = (plugin, px = 18) => {
  if (!plugin) return ''
  if (plugin.iconSvg) {
    const color = safeIconColor(plugin)
    return `<span style="display:inline-block;color:${color};vertical-align:-3px;margin-right:6px;line-height:0;">${svgSized(plugin.iconSvg, px)}</span>`
  }
  return escapeHtml(plugin.icon || '')
}

// ========== 初始化 / 同步卡带货架 ==========
// 依据插件 store 重建货架（排除插槽中正在使用的卡带），
// 用于初始化以及本地安装新插件后的同步刷新
const syncShelfWithStore = () => {
  const slotId = slotPlugin.value ? slotPlugin.value.id : null
  shelfPlugins.value = allPlugins.value.filter(p => p.id !== slotId)

  const len = shelfPlugins.value.length
  if (len === 0) {
    selectedIndex.value = -1
  } else if (selectedIndex.value >= len) {
    selectedIndex.value = len - 1
  } else if (selectedIndex.value < 0) {
    selectedIndex.value = 0
  }
  updateRowSelection()
}

// 决策46: 插件列表变化 (排序/移除/恢复/安装, 含其他窗口广播的变更) → 货架同步;
// 插槽中的卡带若已从 store 消失 → 清幽灵卡带
watch(
  () => pluginStore.plugins.map(p => p.id).join('|'),
  () => {
    const ids = new Set(pluginStore.plugins.map(p => p.id))
    if (slotPlugin.value && !ids.has(slotPlugin.value.id)) {
      console.log('[App] Slot plugin removed from store, clearing slot:', slotPlugin.value.id)
      slotPlugin.value = null
    }
    syncShelfWithStore()
  }
)

// ========== 主题切换 ==========
const toggleTheme = () => {
  // 镜像程序禁止修改配置 (变灰按钮 + 提示)
  if (isMirror.value) {
    showMirrorNotice()
    return
  }
  playSound('change')
  themeStore.toggleTheme()
}

// ========== 退出程序 ==========
const quitApp = () => {
  if (isQuitting.value) return
  isQuitting.value = true
  playSound('exit')
  // 与进入子程序 / 子程序退出同一套视觉语言:
  //   0~200ms   CRT 关机收束成一条过曝亮线 (动画播完)
  //   200ms     隐藏窗口 (进程继续跑, 退出音效在后台播完)
  //   1000ms    音效播完, 通知主进程关窗销毁进程
  crtOff.value = true
  setTimeout(() => {
    try {
      const { ipcRenderer } = require('electron')
      ipcRenderer.send('window-hide')
    } catch (e) {
      if (window.electronAPI && window.electronAPI.windowHide) window.electronAPI.windowHide()
    }
  }, CRT_OFF_MS + 10)
  setTimeout(() => {
    try {
      const { ipcRenderer } = require('electron')
      ipcRenderer.send('window-close')
    } catch (e) {
      if (window.electronAPI && window.electronAPI.windowClose) {
        window.electronAPI.windowClose()
      }
    }
  }, 1000)
}

// ========== 最小化窗口 ==========
const minimizeApp = () => {
  playSound('click')
  try {
    const { ipcRenderer } = require('electron')
    ipcRenderer.send('window-minimize')
  } catch (e) {
    if (window.electronAPI && window.electronAPI.windowMinimize) {
      window.electronAPI.windowMinimize()
    }
  }
}

// ========== 窗口置顶 ==========
const isPinned = ref(false)
const togglePin = () => {
  isPinned.value = !isPinned.value
  playSound('click')
  try {
    const { ipcRenderer } = require('electron')
    ipcRenderer.send('window-pin', isPinned.value)
  } catch (e) {
    if (window.electronAPI && window.electronAPI.windowPin) {
      window.electronAPI.windowPin(isPinned.value)
    }
  }
}

// ========== 卡带点击 ==========
const handleCartridgeClick = (idx) => {
  playSound('click')
  if (selectedRow.value === 0 && selectedIndex.value === idx) {
    insertSelectedToSlot()
  } else {
    selectedRow.value = 0
    selectedIndex.value = idx
    updateRowSelection()
  }
}

// ========== 更新行选择状态 ==========
const updateRowSelection = () => {
  if (shelfRef.value) {
    const cartridges = shelfRef.value.querySelectorAll('.cartridge')
    if (selectedRow.value === 0 && selectedIndex.value >= 0 && cartridges[selectedIndex.value]) {
      cartridges[selectedIndex.value].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
    }
  }
}

// ========== 插入卡带到插槽 ==========
const insertSelectedToSlot = () => {
  if (selectedIndex.value < 0 || selectedIndex.value >= shelfPlugins.value.length) return
  
  const plugin = shelfPlugins.value[selectedIndex.value]

  // 镜像互斥 (决策45): 目标在另一窗口运行 → 拦截, 不动插槽
  if (foreignIds.value.includes(plugin.id)) {
    playSound('error')
    showModal(
      '⚠️',
      t('cartridge.running'),
      t('cartridge.busyOtherMsg', { name: `${pluginIconHtml(plugin)}${escapeHtml(plugin.name)}` }),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }]
    )
    return
  }
  
  if (slotPlugin.value && slotPlugin.value.id === plugin.id) {
    showModal(
      '⚠️',
      t('cartridge.alreadyRunning'),
      t('cartridge.alreadyRunningMsg', { name: `${pluginIconHtml(plugin)}${escapeHtml(plugin.name)}` }),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }]
    )
    return
  }
  
  if (slotPlugin.value) {
    const currentPlugin = slotPlugin.value
    const newPlugin = plugin
    
    showModal(
      '🔌',
      t('cartridge.switchTitle'),
      t('cartridge.switchMsg', { 
        current: `${pluginIconHtml(currentPlugin)}${escapeHtml(currentPlugin.name)}`,
        target: `${pluginIconHtml(newPlugin)}${escapeHtml(newPlugin.name)}`
      }),
      [
        { text: t('cartridge.cancel'), class: 'secondary', action: closeModal },
        { text: t('cartridge.switchBtn'), class: 'danger', action: () => {
          shelfPlugins.value.push(currentPlugin)
          sortShelfPlugins()
          shelfPlugins.value = shelfPlugins.value.filter(p => p.id !== newPlugin.id)
          slotPlugin.value = newPlugin
          selectedIndex.value = 0
          selectedRow.value = 0
          updateRowSelection()
          closeModal()
          playSound('bengbeng')
          setTimeout(() => launchApp(newPlugin), 300)
        }}
      ]
    )
    return
  }
  
  shelfPlugins.value = shelfPlugins.value.filter(p => p.id !== plugin.id)
  slotPlugin.value = plugin
  selectedIndex.value = 0
  selectedRow.value = 0
  updateRowSelection()
  playSound('bengbeng')
  setTimeout(() => launchApp(plugin), 300)
}

// ========== 排序卡带 ==========
const sortShelfPlugins = () => {
  shelfPlugins.value.sort((a, b) => {
    const aIdx = allPlugins.value.findIndex(p => p.id === a.id)
    const bIdx = allPlugins.value.findIndex(p => p.id === b.id)
    return aIdx - bIdx
  })
}

// 启动失败回滚: 卡带放回货架、清空插槽 (避免插槽残留假"运行中" — 覆盖镜像互斥/平台拦截等失败路径)
const rollbackSlot = (plugin) => {
  if (!slotPlugin.value || slotPlugin.value.id !== plugin.id) return
  slotPlugin.value = null
  shelfPlugins.value.push(plugin)
  sortShelfPlugins()
  if (selectedIndex.value < 0 && shelfPlugins.value.length > 0) {
    selectedIndex.value = 0
  }
}

// ========== 启动子程序（BrowserWindow + 过渡动画） ==========
const launchApp = async (plugin) => {
  // 防止动画重入
  if (isTransitioning.value) return
  isTransitioning.value = true
  
  try {
    playSound('OK')

    // 母程序关机期间准备隐藏的子窗口，收束结束后才交接画面。
    crtOff.value = true

    // 通过主进程启动子程序 BrowserWindow
    // 主进程负责: 隐藏母窗口 → 子窗口以淡入 + CRT 开机方式出现
    try {
      const { ipcRenderer } = require('electron')
      const result = await ipcRenderer.invoke('plugin-manager:launch', plugin.id, {
        pluginId: plugin.id,
        handoffDelay: CRT_OFF_MS,
        theme: themeStore.isDarkMode ? 'dark' : 'light'
      })
      if (!result || !result.success) {
        console.error('Plugin launch failed:', result?.error)
        rollbackSlot(plugin)
        playSound('error')
        crtOff.value = false
        showModal('❌', t('error.launchFailed'), result?.error || t('error.unknownError'), [
          { text: t('cartridge.ok'), class: 'primary', action: closeModal }
        ])
      }
    } catch (e) {
      console.error('Failed to launch plugin window:', e)
      rollbackSlot(plugin)
      playSound('error')
      crtOff.value = false
      showModal('❌', t('error.launchFailed'), e.message, [
        { text: t('cartridge.ok'), class: 'primary', action: closeModal }
      ])
    }
    // 成功路径: 母窗口已被主进程 hide, crt-off 留着 (下次回到母程序时由 crt-on 接管)
  } finally {
    isTransitioning.value = false
  }
}

// ========== 返回母程序（过渡动画） ==========
// 注意：现在子程序是独立 BrowserWindow，返回母程序由子程序窗口触发
// 母程序通过 IPC 接收 'plugin:returnToParent' 事件来处理动画
const returnToParent = async () => {
  // 防止动画重入
  if (isTransitioning.value) return
  isTransitioning.value = true
  
  try {
    playSound('exit')

    // 通知主进程关闭子程序窗口（主进程会协调过渡动画）
    try {
      const { ipcRenderer } = require('electron')
      await ipcRenderer.invoke('plugin-manager:returnToParent')
    } catch (e) {
      console.error('Failed to return to parent:', e)
    }

    // 恢复选中状态
    selectedIndex.value = 0
    selectedRow.value = 0
    updateRowSelection()
  } finally {
    isTransitioning.value = false
  }
}

// ========== 拔出当前卡带 ==========
const ejectCurrentPlugin = async () => {
  if (!slotPlugin.value) return
  
  const plugin = slotPlugin.value
  slotPlugin.value = null
  shelfPlugins.value.push(plugin)
  sortShelfPlugins()
  selectedIndex.value = 0
  selectedRow.value = 0
  updateRowSelection()
  closeModal()
  
  // 插件现在是独立 BrowserWindow，只需要播放音效
  playSound('exit')
}

// ========== 底部按钮点击 ==========
const handleBtnAddClick = () => {
  playSound('click')
  if (selectedRow.value === 1 && selectedCol.value === 0) {
    if (isMirror.value) { showMirrorNotice(); return }
    handleAddApp()
  } else {
    selectedRow.value = 1
    selectedCol.value = 0
  }
}

const handleBtnSettingsClick = () => {
  playSound('click')
  if (selectedRow.value === 1 && selectedCol.value === 1) {
    if (isMirror.value) { showMirrorNotice(); return }
    handleSettings()
  } else {
    selectedRow.value = 1
    selectedCol.value = 1
  }
}

// ========== 镜像按钮 (决策45) ==========
const handleBtnMirrorClick = () => {
  playSound('click')
  if (selectedRow.value === 1 && selectedCol.value === 2) {
    if (isMirror.value) { showMirrorNotice(); return }
    openMirror()
  } else {
    selectedRow.value = 1
    selectedCol.value = 2
  }
}

// 打开镜像窗口; 已存在则由主进程聚焦 (全局至多一个镜像)
const openMirror = async () => {
  try {
    const { ipcRenderer } = require('electron')
    const r = await ipcRenderer.invoke('mirror:open')
    if (r && r.success) {
      playSound(r.status === 'exists' ? 'click' : 'OK')
    } else {
      playSound('error')
      showModal('❌', t('bottom.mirror'), escapeHtml(r && r.error ? r.error : t('error.unknownError')), [
        { text: t('cartridge.ok'), class: 'primary', action: closeModal }
      ])
    }
  } catch (e) {
    console.error('[App] mirror:open failed:', e)
    playSound('error')
  }
}

// 镜像受限提示 (禁用入口的统一反馈)
const showMirrorNotice = () => {
  playSound('error')
  showModal(
    '🪞',
    t('mirror.title'),
    t('mirror.notice'),
    [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }]
  )
}

const handleSlotClick = () => {
  playSound('click')
  if (selectedRow.value === 1 && selectedCol.value === 4) {
    if (!slotPlugin.value) {
      showModal(
        '🎮',
        t('bottom.slot'),
        t('cartridge.slotEmpty'),
        [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }]
      )
    } else {
      showModal(
        slotPlugin.value.icon,
        slotPlugin.value.name,
        `<span style="color: var(--accent-primary);">${t('cartridge.slotRunning')}</span>`,
        [
          { text: t('cartridge.continue'), class: 'primary', action: continueToChild },
          { text: t('cartridge.eject'), class: 'danger', action: ejectCurrentPlugin },
          { text: t('cartridge.cancel'), class: 'secondary', action: closeModal }
        ],
        'large',
        'normal',
        slotPlugin.value.iconSvg,
        safeIconColor(slotPlugin.value)
      )
    }
  } else {
    selectedRow.value = 1
    selectedCol.value = 4
  }
}

// ========== 添加插件 (ADD 按钮) ==========
// 弹窗样式与"弹出并切换卡带"一致：左右两侧布局，
// 左侧标题区不可被选中，右侧按钮支持上下键/鼠标选中后执行
const COMMUNITY_URL = 'https://gitee.com/luofengwuqi' // 饺饨lab官网未完成，先跳转仓库

const handleAddApp = () => {
  showModal(
    '📦',
    t('addApp.title'),
    '', // 移除标题下方的说明小字
    [
      { text: t('addApp.installZip'), class: 'primary', action: handleInstallZip },
      { text: t('addApp.community'), class: 'secondary', action: handleCommunity }
    ],
    'large',
    'large' // 标题字号加大
  )
}

// 静默关闭弹窗（用于流程中切换到下一个弹窗，避免叠加 exit 音效）
const closeModalSilent = () => {
  modalVisible.value = false
}

const showResultModal = (icon, title, message) => {
  showModal(icon, title, message, [
    { text: t('cartridge.ok'), class: 'primary', action: closeModal }
  ])
}

// 本地安装 (.zip)：文件资源管理器选包 → 主进程审核插件架构 → 同步母程序各页面
const handleInstallZip = async () => {
  try {
    playSound('click')

    const { ipcRenderer } = require('electron')
    const zipPath = await ipcRenderer.invoke('plugin-install:pick')

    // 用户取消选择：保持 ADD 菜单打开，可继续操作
    if (!zipPath) return

    closeModalSilent()

    const result = await ipcRenderer.invoke('plugin-install:install', zipPath)

    if (result && result.success) {
      // 同步：重新扫描磁盘插件 → 卡带货架 / 设置页插件列表 / 信息栏
      // 决策46: 重装同 id 时先解除"已移除名单"隐藏, 完成后通知其他母窗口刷新
      if (result.plugin && result.plugin.id) {
        pluginStore.clearRemovedId(result.plugin.id)
      }
      await pluginStore.refreshFromDisk()
      syncShelfWithStore()
      pluginStore.notifyChanged()
      playSound('OK')

      const p = result.plugin || {}
      showResultModal(
        '✅',
        t('addApp.successTitle'),
        t('addApp.successMsg', {
          name: escapeHtml(p.name || p.id || ''),
          version: escapeHtml(p.version || '')
        })
      )
    } else {
      playSound('error')
      showResultModal(
        '❌',
        t('addApp.failTitle'),
        escapeHtml(result && result.error ? result.error : t('error.unknownError'))
      )
    }
  } catch (error) {
    console.error('[App] Local plugin install failed:', error)
    closeModalSilent()
    playSound('error')
    showResultModal('❌', t('addApp.failTitle'), escapeHtml(error.message || t('error.unknownError')))
  }
}

// 逛逛社区：调用系统默认浏览器打开
const handleCommunity = async () => {
  try {
    const { ipcRenderer } = require('electron')
    const opened = await ipcRenderer.invoke('app:openExternal', COMMUNITY_URL)

    if (opened) {
      playSound('OK')
      closeModal()
    } else {
      closeModalSilent()
      playSound('error')
      showResultModal('🌐', t('addApp.communityFailTitle'), t('addApp.communityFailMsg'))
    }
  } catch (error) {
    console.error('[App] Open community failed:', error)
    closeModalSilent()
    playSound('error')
    showResultModal('🌐', t('addApp.communityFailTitle'), t('addApp.communityFailMsg'))
  }
}

const handleSettings = () => {
  settingsVisible.value = true
  playSound('setting')
}

const closeSettings = () => {
  settingsVisible.value = false
}

// ========== 仓库页 (决策67) ==========
const handleBtnRepoClick = () => {
  playSound('click')
  if (selectedRow.value === 1 && selectedCol.value === 3) {
    if (isMirror.value) { showMirrorNotice(); return }
    openRepo()
  } else {
    selectedRow.value = 1
    selectedCol.value = 3
  }
}

const openRepo = () => {
  if (isMirror.value) { showMirrorNotice(); return }
  repoVisible.value = true
  playSound('setting')
}

const closeRepo = () => {
  repoVisible.value = false
}

// ========== 拖拽系统 ==========
const handleDragStart = (e, plugin) => {
  dragPlugin.value = plugin
  e.dataTransfer.effectAllowed = 'move'
  playSound('click')
}

const handleDragEnd = () => {
  dragPlugin.value = null
}

const handleDragOver = (e) => {
  e.preventDefault()
  // 外部文件在 Linux 下 effectAllowed 常为 'copy'; 写死 'move' 会让 Chromium
  // 取消放置(drop 不派发)。仅当拖拽源允许 move 时才声明 move。
  const ea = e.dataTransfer?.effectAllowed || 'all'
  const canMove = ea === 'all' || ea === 'uninitialized' || String(ea).includes('move')
  e.dataTransfer.dropEffect = canMove ? 'move' : 'copy'
  isDragOver.value = true
}

const handleDragLeave = () => {
  isDragOver.value = false
}

const handleDrop = () => {
  isDragOver.value = false
  if (!dragPlugin.value) return
  
  const plugin = dragPlugin.value

  // 镜像互斥 (决策45): 拖拽目标在另一窗口运行 → 拦截
  if (foreignIds.value.includes(plugin.id)) {
    playSound('error')
    showModal(
      '⚠️',
      t('cartridge.running'),
      t('cartridge.busyOtherMsg', { name: `${pluginIconHtml(plugin)}${escapeHtml(plugin.name)}` }),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }]
    )
    dragPlugin.value = null
    return
  }
  
  if (slotPlugin.value && slotPlugin.value.id === plugin.id) {
    showModal(
      '⚠️',
      t('cartridge.alreadyRunning'),
      t('cartridge.alreadyRunningMsg', { name: `${pluginIconHtml(plugin)}${escapeHtml(plugin.name)}` }),
      [{ text: t('cartridge.ok'), class: 'primary', action: closeModal }]
    )
    dragPlugin.value = null
    return
  }
  
  if (slotPlugin.value) {
    shelfPlugins.value.push(slotPlugin.value)
    sortShelfPlugins()
  }
  
  shelfPlugins.value = shelfPlugins.value.filter(p => p.id !== plugin.id)
  slotPlugin.value = plugin
  selectedIndex.value = 0
  selectedRow.value = 0
  updateRowSelection()
  playSound('bengbeng')
  setTimeout(() => launchApp(plugin), 300)
  dragPlugin.value = null
}

// ========== 鼠标滚轮水平滚动 ==========
const handleWheel = (e) => {
  e.preventDefault()
  if (shelfRef.value) {
    shelfRef.value.scrollLeft += e.deltaY * 2
  }
}

// ========== 弹窗系统 ==========
const showModal = (icon, title, message, buttons, size = 'normal', titleSize = 'normal', iconSvg = '', iconColor = '') => {
  modalIcon.value = icon
  modalIconSvg.value = iconSvg
  modalIconColor.value = iconColor
  modalTitle.value = title
  modalMessage.value = message
  modalButtons.value = buttons
  modalSize.value = size
  modalTitleSize.value = titleSize
  modalVisible.value = true
}

const closeModal = () => {
  playSound('exit')
  modalVisible.value = false
}

// ========== 继续使用（启动插件 BrowserWindow） ==========
const continueToChild = async () => {
  closeModal()
  
  // 防止动画重入
  if (isTransitioning.value) return
  
  // 如果有运行中的插件，启动其 BrowserWindow
  if (slotPlugin.value) {
    isTransitioning.value = true
    
    try {
      playSound('OK')
      
      const plugin = slotPlugin.value

      // 过渡 (决策80): 母程序先 CRT 关机, 再交给子程序 CRT 开机
      crtOff.value = true

      // 通过主进程启动插件 BrowserWindow
      try {
        const { ipcRenderer } = require('electron')
        const result = await ipcRenderer.invoke('plugin-manager:launch', plugin.id, {
          pluginId: plugin.id,
          pluginPath: plugin.pluginPath || `plugins/${plugin.id}`,
          handoffDelay: CRT_OFF_MS,
          theme: themeStore.isDarkMode ? 'dark' : 'light'
        })
        if (!result || !result.success) {
          console.error('Failed to relaunch plugin window:', result?.error)
          playSound('error')
          crtOff.value = false
          showModal('❌', t('error.launchFailed'), result?.error || t('error.unknownError'), [
            { text: t('cartridge.ok'), class: 'primary', action: closeModal }
          ])
        }
      } catch (e) {
        console.error('Failed to launch plugin window:', e)
        playSound('error')
        crtOff.value = false
        showModal('❌', t('error.launchFailed'), e.message, [
          { text: t('cartridge.ok'), class: 'primary', action: closeModal }
        ])
      }
    } finally {
      isTransitioning.value = false
    }
  }
}

const handleModalClose = () => {
  closeModal()
}

// ========== 键盘导航 ==========
const handleKeydown = (e) => {
  // 帮助页盖在最上层: ESC 先关它，其余键一律吞掉，不透传到底层页面
  if (helpTopicId.value) {
    if (e.key === 'Escape') { e.preventDefault(); closeHelp() }
    return
  }

  // 设置/仓库页面打开时，不处理其他键盘事件
  if (settingsVisible.value) {
    return
  }

  if (repoVisible.value) {
    if (e.key === 'Escape') closeRepo()
    return
  }
  
  if (modalVisible.value) {
    if (e.key === 'Escape') closeModal()
    return
  }

  // 注意：子程序现在是独立 BrowserWindow，母程序始终处理键盘导航
  
  let key = e.key
  if (key === 'a' || key === 'A') key = 'ArrowLeft'
  if (key === 'd' || key === 'D') key = 'ArrowRight'
  if (key === 'w' || key === 'W') key = 'ArrowUp'
  if (key === 's' || key === 'S') key = 'ArrowDown'
  if (key === ' ') key = 'Enter'
  
  switch (key) {
    case 'ArrowUp':
      e.preventDefault()
      selectedRow.value = 0
      selectedCol.value = 0
      updateRowSelection()
      playSound('click')
      break
      
    case 'ArrowDown':
      e.preventDefault()
      selectedRow.value = 1
      updateRowSelection()
      playSound('click')
      break
      
    case 'ArrowRight':
      e.preventDefault()
      if (selectedRow.value === 0) {
        if (shelfPlugins.value.length > 0) {
          selectedIndex.value = (selectedIndex.value + 1) % shelfPlugins.value.length
          updateRowSelection()
        }
      } else {
        selectedCol.value = Math.min(selectedCol.value + 1, 4)
      }
      playSound('click')
      break
      
    case 'ArrowLeft':
      e.preventDefault()
      if (selectedRow.value === 0) {
        if (shelfPlugins.value.length > 0) {
          selectedIndex.value = selectedIndex.value <= 0 ? shelfPlugins.value.length - 1 : selectedIndex.value - 1
          updateRowSelection()
        }
      } else {
        selectedCol.value = Math.max(selectedCol.value - 1, 0)
      }
      playSound('click')
      break
      
    case 'Enter':
      e.preventDefault()
      if (selectedRow.value === 0) {
        if (selectedIndex.value >= 0 && selectedIndex.value < shelfPlugins.value.length) {
          insertSelectedToSlot()
        }
      } else {
        switch (selectedCol.value) {
          case 0:
            if (isMirror.value) showMirrorNotice()
            else handleAddApp()
            break
          case 1:
            if (isMirror.value) showMirrorNotice()
            else handleSettings()
            break
          case 2:
            if (isMirror.value) showMirrorNotice()
            else openMirror()
            break
          case 3:
            if (isMirror.value) showMirrorNotice()
            else openRepo()
            break
          case 4: handleSlotClick(); break
        }
      }
      break
      
    case 'Escape':
      // 母程序中按Esc：关闭子程序并退出
      if (slotPlugin.value) {
        // 先拔出卡带
        slotPlugin.value = null
      }
      quitApp()
      break
  }
}

// ========== 生命周期 ==========
// 插件音效经主进程转发到本窗口, 统一交给 audio.js 播放 (同一份音量/静音设置)
let unsubscribePlaySound = null
let unsubscribeMirrorState = null
let unsubscribeRoleChange = null
let unsubscribePluginState = null
let unsubscribePluginReclaimed = null
let unsubscribeConfigChanged = null
let unsubscribeTransitionExit = null
let unsubscribeTransitionDone = null

// 收回插槽里的卡带 (该应用已不属于本会话)
const releaseSlot = (pluginId) => {
  if (!slotPlugin.value || slotPlugin.value.id !== pluginId) return
  console.log('[App] Releasing slot:', pluginId)
  slotPlugin.value = null
  syncShelfWithStore()
  requestAnimationFrame(() => {
    requestIdleCallback(() => loadSettingsView().catch(() => {}))
  })
  if (selectedIndex.value < 0 && shelfPlugins.value.length > 0) selectedIndex.value = 0
  updateRowSelection()
}

// 写入"在别处运行"的列表, 并自愈插槽 (决策65 修订):
// 插槽里的卡带一旦出现在 foreign 列表里, 说明它已被另一个窗口接手 ——
// 实例已不在本会话, 插槽必须收回, 否则界面上会出现「两边都装着同一个应用」。
const applyForeignState = (state) => {
  const list = state?.running ?? []
  foreignIds.value = list
  foreignParkedIds.value = state?.parked ?? []
  if (slotPlugin.value && list.includes(slotPlugin.value.id)) {
    releaseSlot(slotPlugin.value.id)
  }
}

const refreshForeignState = async () => {
  try {
    if (window.electronAPI?.getForeignPluginState) {
      applyForeignState(await window.electronAPI.getForeignPluginState())
    }
  } catch (e) {
    console.warn('[App] Failed to load foreign plugins:', e)
  }
}

onMounted(async () => {
  // 确保过渡状态被重置（防止上次异常退出残留）
  isTransitioning.value = false
  maskPhase.value = 'hidden'

  // 先初始化插件 store（确保默认插件已加载）
  await pluginStore.init()
  
  // 然后同步到卡带货架
  syncShelfWithStore()
  
  document.addEventListener('keydown', handleKeydown)

  // 接管插件转发过来的音效 (单一播放器: audio.js, 与母程序音量设置一致)
  try {
    if (window.electronAPI && window.electronAPI.onPlaySound) {
      unsubscribePlaySound = window.electronAPI.onPlaySound((name) => playSound(name))
    }
  } catch (e) {
    console.warn('[App] Failed to register play-sound handler:', e)
  }

  // 监听主题请求（插件窗口请求当前主题状态）
  try {
    const { ipcRenderer } = require('electron')
    ipcRenderer.on('theme:get-request', () => {
      // 决策55: 子程序只继承官方基底 (馄饨黑→dark / 馄饨黄→light),
      // 非官方母程序主题不下发, 子程序主题由插件自行开发管理
      ipcRenderer.send('theme:get-response', themeStore.isDarkMode ? 'dark' : 'light')
    })
  } catch (e) {
    console.warn('[App] Failed to register theme handler:', e)
  }

  // ========== 镜像模式状态 (决策45) ==========
  try {
    const { ipcRenderer } = require('electron')
    // ipcRenderer.on 不返回退订函数 → 自行包装
    const onIpc = (channel, cb) => {
      ipcRenderer.on(channel, cb)
      return () => ipcRenderer.removeListener(channel, cb)
    }
    // 镜像开合 (镜像按钮高亮)
    const initMirror = async () => {
      const s = await ipcRenderer.invoke('mirror:state')
      mirrorActive.value = !!(s && s.open)
    }
    initMirror()
    unsubscribeMirrorState = onIpc('mirror:state-changed', (e, s) => {
      mirrorActive.value = !!(s && s.open)
    })
    // 本窗口角色变更 (镜像升格 → 恢复完整权限)
    unsubscribeRoleChange = onIpc('window-role-changed', (e, role) => {
      windowRole.value = role
      console.log('[App] window role changed:', role)
    })
  } catch (e) {
    console.warn('[App] Failed to register mirror handlers:', e)
  }

  // ========== 母↔子过渡 (决策80) ==========
  // 子程序退出时主进程先 show 母窗口再发 transition:exit → 蒙版向上滑出露出母程序;
  // transition:done → 复位 hidden (主进程在动画结束后发)
  try {
    const { ipcRenderer } = require('electron')
    const onIpc = (channel, cb) => {
      ipcRenderer.on(channel, cb)
      return () => ipcRenderer.removeListener(channel, cb)
    }
    unsubscribeTransitionExit = onIpc('transition:exit', () => {
      clearMaskTimer()
      // 母窗口重新显示: 关掉进入时留下的关机态, 播放开机动画
      crtOff.value = false
      maskPhase.value = 'hidden'
      crtOn.value = true
      maskTimer = setTimeout(() => {
        maskTimer = null
        maskPhase.value = 'hidden'
        crtOn.value = false
      }, MASK_EXIT_MS)
    })
    unsubscribeTransitionDone = onIpc('transition:done', () => {
      clearMaskTimer()
      maskPhase.value = 'hidden'
    })
  } catch (e) {
    console.warn('[App] Failed to register transition handlers:', e)
  }

  // 其他会话的卡带状态 (徽章 + 运行冲突拦截)
  try {
    if (window.electronAPI && window.electronAPI.onPluginStateChanged) {
      unsubscribePluginState = window.electronAPI.onPluginStateChanged(applyForeignState)
    }
  } catch (e) {
    console.warn('[App] Failed to register plugin-state handler:', e)
  }
  await refreshForeignState()

  // 本窗口的插件实例被别的窗口接手 → 收回插槽卡带 (决策65)
  // 否则会出现「两边插槽都装着同一个应用」的假象
  try {
    if (window.electronAPI && window.electronAPI.onPluginReclaimed) {
      unsubscribePluginReclaimed = window.electronAPI.onPluginReclaimed((data) => {
        const id = data && data.pluginId
        if (!id) return
        console.log('[App] Plugin instance reclaimed by another window:', id)
        releaseSlot(id)
      })
    }
  } catch (e) {
    console.warn('[App] Failed to register plugin-reclaimed handler:', e)
  }

  // 其他母窗口的插件配置变更 (排序/移除/恢复/安装) → 本窗口刷新 (决策46)
  try {
    if (window.electronAPI && window.electronAPI.onPluginsConfigChanged) {
      unsubscribeConfigChanged = window.electronAPI.onPluginsConfigChanged(async () => {
        console.log('[App] plugins config changed from another window, refreshing')
        await pluginStore.refreshFromDisk()
        syncShelfWithStore()
      })
    }
  } catch (e) {
    console.warn('[App] Failed to register plugins-config handler:', e)
  }
  
  if (shelfPlugins.value.length > 0) {
    selectedIndex.value = 0
    selectedRow.value = 0
    updateRowSelection()
  }
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
  const safeUnsub = (fn) => { try { if (fn) fn() } catch (e) { /* ignore */ } }
  safeUnsub(unsubscribePlaySound)
  unsubscribePlaySound = null
  safeUnsub(unsubscribeMirrorState)
  unsubscribeMirrorState = null
  safeUnsub(unsubscribeRoleChange)
  unsubscribeRoleChange = null
  safeUnsub(unsubscribePluginState)
  unsubscribePluginState = null
  safeUnsub(unsubscribePluginReclaimed)
  unsubscribePluginReclaimed = null
  safeUnsub(unsubscribeConfigChanged)
  unsubscribeConfigChanged = null
  safeUnsub(unsubscribeTransitionExit)
  unsubscribeTransitionExit = null
  safeUnsub(unsubscribeTransitionDone)
  unsubscribeTransitionDone = null
  clearMaskTimer()
})
</script>

<style>
/* 样式已移至 main.css */
</style>
