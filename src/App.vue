<script setup>
import { computed, onMounted } from 'vue'
import TopBar from './components/TopBar.vue'
import CameraSensor from './components/CameraSensor.vue'
import TranslationPanel from './components/TranslationPanel.vue'
import DatasetView from './components/DatasetView.vue'
import HistoryView from './components/HistoryView.vue'
import SettingsView from './components/SettingsView.vue'
import SimulationDeck from './components/SimulationDeck.vue'
import { useSignovaStore } from './stores/signovaStore'

const store = useSignovaStore()

const isDsiFrame = computed(() => store.viewportMode !== 'responsive')

const dsiFrameStyle = computed(() => {
  if (store.viewportMode === 'dsi-1024x600') {
    return { width: '1024px', height: '600px' }
  }
  if (store.viewportMode === 'dsi-800x480') {
    return { width: '800px', height: '480px' }
  }
  return {}
})

const dsiLabel = computed(() => {
  if (store.viewportMode === 'dsi-1024x600') return '7" IPS DSI Touchscreen Preview · 1024 × 600 px'
  if (store.viewportMode === 'dsi-800x480') return '5"/7" IPS DSI Touchscreen Preview · 800 × 480 px'
  return ''
})

onMounted(() => {
  store.initPipeline()
})
</script>

<template>
  <div class="min-h-screen w-full flex flex-col justify-between gap-3 p-2.5 sm:p-4 overflow-x-auto">
    <!-- Silent Headless Camera + MediaPipe Hand Sensor (Zero Video Rendered on Screen) -->
    <CameraSensor />

    <!-- Primary SIGNOVA Touchscreen App Frame -->
    <div class="flex flex-col items-center justify-center flex-1 min-h-0 w-full">
      <div
        :class="
          isDsiFrame
            ? 'rounded-[28px] p-3.5 bg-slate-900 border-2 border-slate-700 shadow-2xl flex flex-col items-center shrink-0'
            : 'w-full max-w-6xl flex-1 min-h-[460px] flex flex-col'
        "
      >
        <div
          v-if="isDsiFrame"
          class="w-full flex items-center justify-between px-2 pb-2 text-[11px] font-mono text-slate-400 select-none"
        >
          <span class="flex items-center gap-1.5">
            <span class="w-2 h-2 rounded-full bg-teal-400"></span>
            {{ dsiLabel }}
          </span>
          <span>Raspberry Pi 4B Target Viewport (Ilocano Output Only)</span>
        </div>

        <!-- Actual SIGNOVA GUI Container (100% Dedicated to Translated Ilocano Output — No Video Feed) -->
        <main
          class="flex flex-col overflow-hidden rounded-2xl border border-theme-strong shadow-xl"
          :class="isDsiFrame ? 'shrink-0' : 'w-full flex-1 min-h-[460px] lg:h-[520px]'"
          :style="[dsiFrameStyle, { backgroundColor: 'var(--bg-app)' }]"
        >
          <TopBar />

          <div
            class="flex-1 min-h-0 overflow-hidden"
            :class="store.viewportMode === 'dsi-800x480' ? 'p-2' : 'p-3'"
          >
            <TranslationPanel v-if="store.activeTab === 'translate'" />
            <DatasetView v-else-if="store.activeTab === 'dataset'" />
            <HistoryView v-else-if="store.activeTab === 'history'" />
            <SettingsView v-else-if="store.activeTab === 'settings'" />
          </div>
        </main>
      </div>
    </div>

    <!-- Laptop-Only Simulation Control Deck (kept outside the DSI frame) -->
    <SimulationDeck />
  </div>
</template>
