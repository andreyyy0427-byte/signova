<script setup>
import { computed, ref } from 'vue'
import {
  ChevronDown,
  ChevronUp,
  Monitor,
  Tablet,
  Smartphone,
  Sparkles,
  AlertTriangle,
  Hand,
  Send,
  SlidersHorizontal,
  Shuffle,
  Database,
  Radio,
  Cpu,
} from 'lucide-vue-next'
import { LIVE_SENSOR_GESTURES } from '../services/aslClassifier'
import { ilocanoTranslator } from '../services/ilocanoTranslator'
import { useSignovaStore } from '../stores/signovaStore'

const store = useSignovaStore()

const deckTab = ref('videos') // 'videos' | 'asllex' | 'live' | 'how2sign' | 'wlasl'
const customEnglish = ref('')
const customIlocano = ref('')

const viewports = [
  { id: 'responsive', label: 'Full Laptop', sub: 'Fluid', icon: Monitor },
  { id: 'dsi-1024x600', label: '7" IPS DSI', sub: '1024×600', icon: Tablet },
  { id: 'dsi-800x480', label: '5"/7" DSI', sub: '800×480', icon: Smartphone },
]

// Top high-frequency signs directly from the user's ASL-LEX 2.0 `signdata.csv`
const aslLexQuickSamples = computed(() =>
  store.aslLexEntries
    .filter((e) => Boolean(ilocanoTranslator.lookupOffline(e.english)))
    .slice(0, 16)
)

const how2SignQuickSamples = computed(() =>
  store.how2SignEntries
    .filter((e) => e.english.length >= 6 && e.english.length <= 68)
    .slice(0, 12)
)

const wlaslQuickSamples = computed(() =>
  store.wlaslEntries
    .filter((e) => Boolean(ilocanoTranslator.lookupOffline(e.english)))
    .slice(0, 16)
)

function getOfflineIlo(text) {
  return ilocanoTranslator.lookupOffline(text)?.ilocano || ''
}

function triggerEntry(entry) {
  store.activeTab = 'translate'
  store.triggerDatasetEntry(entry)
}

function triggerLiveGesture(g) {
  store.activeTab = 'translate'
  store.triggerDatasetEntry({
    id: `asllex-live-${g.entryId}`,
    entryId: g.entryId,
    aslGloss: g.gloss.toUpperCase(),
    english: g.english,
    source: 'ASL-LEX 2.0 (signdata.csv)',
    kind: 'word',
  })
}

function submitCustom() {
  if (!customEnglish.value.trim() && !customIlocano.value.trim()) return
  store.activeTab = 'translate'
  store.triggerCustomInput({
    english: customEnglish.value || customIlocano.value,
    ilocanoPreset: customIlocano.value,
  })
  customEnglish.value = ''
  customIlocano.value = ''
}
</script>

<template>
  <aside class="w-full max-w-6xl mx-auto app-surface border rounded-2xl shadow-lg overflow-hidden shrink-0">
    <!-- Top Bar of Laptop Simulation Deck -->
    <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2 app-surface-2 border-b border-theme">
      <div class="flex items-center gap-2">
        <SlidersHorizontal class="w-4 h-4 text-teal-400" />
        <span class="text-xs font-bold uppercase tracking-wider text-primary-theme">
          Laptop Simulation Control Deck
        </span>
        <span class="hidden lg:inline text-[11px] text-muted-theme">
          (Outside RPi4 DSI screen · ASL-LEX 2.0 signdata.csv + How2Sign + WLASL)
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <div class="flex items-center gap-1 p-0.5 rounded-xl app-surface border border-theme">
          <button
            v-for="vp in viewports"
            :key="vp.id"
            type="button"
            @click="store.viewportMode = vp.id"
            class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer"
            :class="
              store.viewportMode === vp.id
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-secondary-theme hover:text-primary-theme'
            "
          >
            <component :is="vp.icon" class="w-3.5 h-3.5" />
            <span>{{ vp.label }}</span>
            <span class="hidden sm:inline opacity-75 font-mono text-[10px]">{{ vp.sub }}</span>
          </button>
        </div>

        <button
          type="button"
          @click="store.triggerRandomVideoAi"
          :disabled="store.videoTemplates.length === 0 || store.isRunningVideoAi"
          class="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-300 transition active:scale-95 cursor-pointer disabled:opacity-40"
        >
          <Cpu class="w-3.5 h-3.5" />
          <span>Random Video AI</span>
        </button>

        <button
          type="button"
          @click="store.triggerRandomFromDataset('asllex')"
          class="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-theme app-surface hover:border-teal-500/50 text-xs font-semibold text-primary-theme transition active:scale-95 cursor-pointer"
        >
          <Shuffle class="w-3.5 h-3.5 text-teal-400" />
          <span>Random ASL-LEX</span>
        </button>

        <button
          type="button"
          @click="store.triggerRandomFromDataset('how2sign')"
          class="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-theme app-surface hover:border-teal-500/50 text-xs font-semibold text-primary-theme transition active:scale-95 cursor-pointer"
        >
          <Shuffle class="w-3.5 h-3.5 text-teal-400" />
          <span>Random How2Sign</span>
        </button>

        <button
          type="button"
          @click="store.toggleAutoDemo(deckTab === 'how2sign' || deckTab === 'wlasl' ? deckTab : 'asllex')"
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer border"
          :class="
            store.isAutoDemo
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-teal-500/15 border-teal-500/40 text-teal-300 hover:bg-teal-500/25'
          "
        >
          <Sparkles class="w-3.5 h-3.5" />
          <span>{{ store.isAutoDemo ? 'Stop Auto-Demo' : 'Auto-Demo' }}</span>
        </button>

        <button
          type="button"
          @click="store.showSimDeck = !store.showSimDeck"
          class="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-theme app-surface text-xs font-semibold text-secondary-theme hover:text-primary-theme cursor-pointer"
        >
          <span>{{ store.showSimDeck ? 'Hide' : 'Expand' }}</span>
          <ChevronDown v-if="store.showSimDeck" class="w-3.5 h-3.5" />
          <ChevronUp v-else class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

    <!-- Collapsible Controls Body -->
    <div v-if="store.showSimDeck" class="p-3 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 overflow-x-auto signova-scroll">
          <button
            type="button"
            @click="deckTab = 'videos'"
            class="px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer border flex items-center gap-1 shrink-0"
            :class="
              deckTab === 'videos'
                ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-300'
                : 'app-surface-2 border-theme text-secondary-theme hover:text-primary-theme'
            "
          >
            <Cpu class="w-3 h-3" />
            <span>Real .webm Video AI ({{ store.videoTemplates.length }})</span>
          </button>

          <button
            type="button"
            @click="deckTab = 'asllex'"
            class="px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer border flex items-center gap-1 shrink-0"
            :class="
              deckTab === 'asllex'
                ? 'bg-teal-600/25 border-teal-500/50 text-teal-300'
                : 'app-surface-2 border-theme text-secondary-theme hover:text-primary-theme'
            "
          >
            <Database class="w-3 h-3" />
            <span>ASL-LEX 2.0 ({{ store.aslLexEntries.length.toLocaleString() }})</span>
          </button>

          <button
            type="button"
            @click="deckTab = 'live'"
            class="px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer border flex items-center gap-1 shrink-0"
            :class="
              deckTab === 'live'
                ? 'bg-teal-600/25 border-teal-500/50 text-teal-300'
                : 'app-surface-2 border-theme text-secondary-theme hover:text-primary-theme'
            "
          >
            <Radio class="w-3 h-3" />
            <span>Live Camera Signs (15)</span>
          </button>

          <button
            type="button"
            @click="deckTab = 'how2sign'"
            class="px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer border flex items-center gap-1 shrink-0"
            :class="
              deckTab === 'how2sign'
                ? 'bg-teal-600/25 border-teal-500/50 text-teal-300'
                : 'app-surface-2 border-theme text-secondary-theme hover:text-primary-theme'
            "
          >
            <Database class="w-3 h-3" />
            <span>How2Sign ({{ store.how2SignEntries.length.toLocaleString() }})</span>
          </button>

          <button
            type="button"
            @click="deckTab = 'wlasl'"
            class="px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer border flex items-center gap-1 shrink-0"
            :class="
              deckTab === 'wlasl'
                ? 'bg-teal-600/25 border-teal-500/50 text-teal-300'
                : 'app-surface-2 border-theme text-secondary-theme hover:text-primary-theme'
            "
          >
            <Database class="w-3 h-3" />
            <span>WLASL-2000 ({{ store.wlaslEntries.length.toLocaleString() }})</span>
          </button>
        </div>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            @click="store.triggerLowConfidenceDemo"
            class="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs font-semibold cursor-pointer active:scale-95"
          >
            <AlertTriangle class="w-3.5 h-3.5" />
            <span>Low Confidence</span>
          </button>

          <button
            type="button"
            @click="store.simulateNoHand"
            class="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-theme app-surface-2 text-secondary-theme hover:text-primary-theme text-xs font-semibold cursor-pointer active:scale-95"
          >
            <Hand class="w-3.5 h-3.5" />
            <span>No Hand</span>
          </button>
        </div>
      </div>

      <!-- Real ASL-LEX .webm Clips Run Silently Through MediaPipe HandLandmarker -->
      <div
        v-if="deckTab === 'videos'"
        class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-1.5 max-h-40 overflow-y-auto signova-scroll pr-1"
      >
        <button
          v-for="tpl in store.videoTemplates"
          :key="tpl.entryId"
          type="button"
          :disabled="store.isRunningVideoAi"
          @click="store.runAslVideoThroughAi(tpl)"
          class="text-left rounded-xl border border-theme app-surface-2 hover:border-emerald-500/60 hover:bg-emerald-500/10 px-2.5 py-2 transition active:scale-95 cursor-pointer disabled:opacity-50"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] font-mono text-emerald-400">
            <span class="font-bold truncate">{{ tpl.aslGloss }}</span>
            <span class="opacity-75 shrink-0">{{ tpl.durationSec }}s</span>
          </div>
          <div class="text-xs font-bold text-primary-theme truncate mt-0.5">
            {{ getOfflineIlo(tpl.english) || tpl.english }}
          </div>
        </button>
      </div>

      <!-- ASL-LEX 2.0 (signdata.csv) High-Frequency Samples -->
      <div
        v-else-if="deckTab === 'asllex'"
        class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-1.5"
      >
        <button
          v-for="entry in aslLexQuickSamples"
          :key="entry.id"
          type="button"
          @click="triggerEntry(entry)"
          class="text-left rounded-xl border border-theme app-surface-2 hover:border-teal-500/60 hover:bg-teal-500/10 px-2.5 py-2 transition active:scale-95 cursor-pointer"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] font-mono text-teal-400">
            <span class="font-bold truncate">{{ entry.aslGloss }}</span>
            <span v-if="entry.phonology?.handshape" class="opacity-75 shrink-0">{{ entry.phonology.handshape }}</span>
          </div>
          <div class="text-xs font-bold text-primary-theme truncate mt-0.5">
            {{ getOfflineIlo(entry.english) || entry.english }}
          </div>
        </button>
      </div>

      <!-- Silent Background Camera Sensor Hand Guide (ASL-LEX Linked) -->
      <div
        v-else-if="deckTab === 'live'"
        class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-5 gap-1.5"
      >
        <button
          v-for="g in LIVE_SENSOR_GESTURES"
          :key="g.entryId"
          type="button"
          @click="triggerLiveGesture(g)"
          class="text-left rounded-xl border border-theme app-surface-2 hover:border-teal-500/60 hover:bg-teal-500/10 px-2.5 py-2 transition active:scale-95 cursor-pointer"
        >
          <div class="flex items-center justify-between gap-1 text-[10px] font-bold text-teal-400">
            <span class="truncate">{{ g.cue }}</span>
            <span class="font-mono opacity-75 shrink-0">{{ g.handshape }}</span>
          </div>
          <div class="text-xs font-bold text-primary-theme truncate mt-0.5">
            {{ getOfflineIlo(g.english) || getOfflineIlo(g.gloss) || g.english }}
          </div>
          <div class="text-[10px] text-muted-theme truncate">{{ g.hint }}</div>
        </button>
      </div>

      <!-- How2Sign Dynamic Samples -->
      <div
        v-else-if="deckTab === 'how2sign'"
        class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1.5"
      >
        <button
          v-for="entry in how2SignQuickSamples"
          :key="entry.id"
          type="button"
          @click="triggerEntry(entry)"
          class="text-left rounded-xl border border-theme app-surface-2 hover:border-teal-500/60 hover:bg-teal-500/10 px-2.5 py-2 transition active:scale-95 cursor-pointer"
        >
          <div class="text-[10px] font-mono text-teal-400">
            How2Sign · {{ entry.videoId }}
          </div>
          <div class="text-xs font-semibold text-primary-theme line-clamp-2 mt-0.5">
            {{ entry.english }}
          </div>
        </button>
      </div>

      <!-- WLASL-2000 Dynamic Samples -->
      <div
        v-else
        class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-1.5"
      >
        <button
          v-for="entry in wlaslQuickSamples"
          :key="entry.id"
          type="button"
          @click="triggerEntry(entry)"
          class="text-left rounded-xl border border-theme app-surface-2 hover:border-teal-500/60 hover:bg-teal-500/10 px-2.5 py-2 transition active:scale-95 cursor-pointer"
        >
          <div class="text-[10px] font-mono font-bold text-teal-400 truncate">
            {{ entry.aslGloss }}
          </div>
          <div class="text-xs font-bold text-primary-theme truncate mt-0.5 capitalize">
            {{ getOfflineIlo(entry.english) || entry.english }}
          </div>
        </button>
      </div>

      <!-- Custom ASL / English -> Dynamic Ilocano Translator Tester -->
      <form
        @submit.prevent="submitCustom"
        class="flex flex-wrap items-center gap-2 pt-2 border-t border-theme"
      >
        <span class="text-[11px] font-semibold text-secondary-theme shrink-0">
          Dynamic ASL → Ilocano Test:
        </span>
        <input
          v-model="customEnglish"
          type="text"
          placeholder="Type any ASL word or English sentence (auto-translates to Ilocano)…"
          class="h-8 flex-[2] min-w-[220px] rounded-lg border border-theme app-surface-2 px-2.5 text-xs text-primary-theme placeholder:text-muted-theme focus:outline-none focus:border-teal-500"
        />
        <input
          v-model="customIlocano"
          type="text"
          placeholder="Optional direct Ilocano override"
          class="h-8 flex-1 min-w-[160px] rounded-lg border border-theme app-surface-2 px-2.5 text-xs text-primary-theme placeholder:text-muted-theme focus:outline-none focus:border-teal-500"
        />
        <button
          type="submit"
          class="h-8 px-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
        >
          <Send class="w-3.5 h-3.5" />
          <span>Translate</span>
        </button>
      </form>
    </div>
  </aside>
</template>
