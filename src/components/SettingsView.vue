<script setup>
import { computed } from 'vue'
import {
  Volume2,
  Sliders,
  Eye,
  Database,
  RefreshCw,
} from 'lucide-vue-next'
import { useSignovaStore } from '../stores/signovaStore'

const store = useSignovaStore()
const isCompact = computed(() => store.viewportMode === 'dsi-800x480')

const themes = [
  { id: 'dark', label: 'Dark (Anti-Glare)' },
  { id: 'light', label: 'Light (Daylight)' },
  { id: 'high-contrast', label: 'High Contrast' },
]

const textScales = [
  { id: 'md', label: 'Normal' },
  { id: 'lg', label: 'Large' },
  { id: 'xl', label: 'Extra Large' },
]

function testSpeechVoice() {
  store.speakText('Naimbag a bigat! Agyamanak.')
}
</script>

<template>
  <section class="h-full min-h-0 app-surface border rounded-2xl overflow-hidden shadow-sm flex flex-col">
    <div
      class="flex-1 min-h-0 overflow-y-auto signova-scroll grid gap-3 content-start"
      :class="isCompact ? 'p-2.5 grid-cols-1' : 'p-4 grid-cols-1 lg:grid-cols-2'"
    >
      <!-- Recognition & Background Sensor Settings -->
      <div class="rounded-xl border border-theme app-surface-2 p-4 space-y-4">
        <div class="flex items-center gap-2 border-b border-theme pb-2.5">
          <Sliders class="w-4 h-4 text-teal-400" />
          <h3 class="font-bold text-sm text-primary-theme">Background Camera Sensor &amp; Pipeline</h3>
        </div>

        <label class="flex items-center justify-between gap-3 cursor-pointer">
          <div>
            <p class="text-xs font-semibold text-primary-theme">Background Camera Hand Sensor</p>
            <p class="text-[11px] text-muted-theme">
              Captures ASL silently without showing video on screen ({{ store.webcamActive ? 'Active' : 'Off' }}).
            </p>
          </div>
          <input
            v-model="store.sensorEnabled"
            type="checkbox"
            class="w-5 h-5 accent-teal-500 rounded cursor-pointer"
          />
        </label>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <label class="font-semibold text-primary-theme">Confidence Threshold</label>
            <span class="font-mono font-bold text-teal-400">
              {{ Math.round(store.settings.confidenceThreshold * 100) }}%
            </span>
          </div>
          <input
            v-model.number="store.settings.confidenceThreshold"
            type="range"
            min="0.5"
            max="0.95"
            step="0.01"
            class="w-full accent-teal-500 cursor-pointer"
          />
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <label class="font-semibold text-primary-theme">Sign Hold-to-Confirm Duration</label>
            <span class="font-mono font-bold text-teal-400">
              {{ store.settings.holdDurationMs }} ms
            </span>
          </div>
          <input
            v-model.number="store.settings.holdDurationMs"
            type="range"
            min="200"
            max="1200"
            step="50"
            class="w-full accent-teal-500 cursor-pointer"
          />
        </div>

        <div class="space-y-2.5 pt-1">
          <label class="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p class="text-xs font-semibold text-primary-theme">Word Sentence Buffer (WLASL)</p>
              <p class="text-[11px] text-muted-theme">
                Combine consecutive single signs into a phrase; full How2Sign sentences display standalone.
              </p>
            </div>
            <input
              v-model="store.settings.appendToSentence"
              type="checkbox"
              class="w-5 h-5 accent-teal-500 rounded cursor-pointer"
            />
          </label>

          <label class="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p class="text-xs font-semibold text-primary-theme">Auto-Speak Translated Ilocano</p>
              <p class="text-[11px] text-muted-theme">
                Automatically speak Ilocano output as soon as translation finishes.
              </p>
            </div>
            <input
              v-model="store.settings.autoSpeak"
              type="checkbox"
              class="w-5 h-5 accent-teal-500 rounded cursor-pointer"
            />
          </label>

          <label class="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p class="text-xs font-semibold text-primary-theme">Live Full-Sentence En → Ilo Translation</p>
              <p class="text-[11px] text-muted-theme">
                Uses open MyMemory API (cached locally) for full How2Sign sentences not in Kaikki Wiktionary.
              </p>
            </div>
            <input
              v-model="store.settings.onlineTranslation"
              type="checkbox"
              class="w-5 h-5 accent-teal-500 rounded cursor-pointer"
            />
          </label>
        </div>
      </div>

      <!-- Speech Synthesis -->
      <div class="rounded-xl border border-theme app-surface-2 p-4 space-y-4">
        <div class="flex items-center justify-between border-b border-theme pb-2.5">
          <div class="flex items-center gap-2">
            <Volume2 class="w-4 h-4 text-teal-400" />
            <h3 class="font-bold text-sm text-primary-theme">Ilocano Speech Output (Simulated TTS)</h3>
          </div>
          <button
            type="button"
            @click="store.refreshVoices"
            title="Reload Browser Voices"
            class="p-1.5 rounded-lg border border-theme app-surface text-secondary-theme hover:text-primary-theme cursor-pointer"
          >
            <RefreshCw class="w-3.5 h-3.5" />
          </button>
        </div>

        <div class="space-y-1.5">
          <label class="block text-xs font-semibold text-primary-theme">
            Browser TTS Voice (Laptop Simulation)
          </label>
          <select
            v-model="store.settings.selectedVoiceURI"
            class="w-full h-10 rounded-xl border border-theme app-surface px-3 text-xs text-primary-theme focus:outline-none focus:border-teal-500"
          >
            <option value="">Auto-Select Best Available Voice</option>
            <option
              v-for="v in store.availableVoices"
              :key="v.voiceURI"
              :value="v.voiceURI"
            >
              {{ v.name }} ({{ v.lang }})
            </option>
          </select>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <label class="font-semibold text-primary-theme">Speech Speed</label>
            <span class="font-mono font-bold text-teal-400">{{ store.settings.speechRate.toFixed(2) }}×</span>
          </div>
          <input
            v-model.number="store.settings.speechRate"
            type="range"
            min="0.6"
            max="1.4"
            step="0.05"
            class="w-full accent-teal-500 cursor-pointer"
          />
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <label class="font-semibold text-primary-theme">Output Volume</label>
            <span class="font-mono font-bold text-teal-400">
              {{ Math.round(store.settings.speechVolume * 100) }}%
            </span>
          </div>
          <input
            v-model.number="store.settings.speechVolume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            class="w-full accent-teal-500 cursor-pointer"
          />
        </div>

        <button
          type="button"
          @click="testSpeechVoice"
          class="w-full h-10 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
          style="background: var(--accent-soft); color: var(--accent-text)"
        >
          <Volume2 class="w-4 h-4" />
          <span>Test Speech ("Naimbag a bigat! Agyamanak.")</span>
        </button>
      </div>

      <!-- Touchscreen Display & Pure Ilocano Options -->
      <div class="rounded-xl border border-theme app-surface-2 p-4 space-y-4">
        <div class="flex items-center gap-2 border-b border-theme pb-2.5">
          <Eye class="w-4 h-4 text-teal-400" />
          <h3 class="font-bold text-sm text-primary-theme">IPS DSI Display &amp; Accessibility</h3>
        </div>

        <div class="space-y-1.5">
          <p class="text-xs font-semibold text-primary-theme">Color Theme</p>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="t in themes"
              :key="t.id"
              type="button"
              @click="store.settings.theme = t.id"
              class="h-10 rounded-xl border text-xs font-semibold transition cursor-pointer active:scale-95"
              :class="
                store.settings.theme === t.id
                  ? 'border-transparent text-white'
                  : 'app-surface border-theme text-secondary-theme'
              "
              :style="
                store.settings.theme === t.id
                  ? {
                      backgroundColor: 'var(--accent-strong)',
                      color: store.settings.theme === 'high-contrast' ? '#000' : '#fff',
                    }
                  : {}
              "
            >
              {{ t.label }}
            </button>
          </div>
        </div>

        <div class="space-y-1.5">
          <p class="text-xs font-semibold text-primary-theme">Ilocano Output Font Size</p>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="s in textScales"
              :key="s.id"
              type="button"
              @click="store.settings.textScale = s.id"
              class="h-10 rounded-xl border text-xs font-semibold transition cursor-pointer active:scale-95"
              :class="
                store.settings.textScale === s.id
                  ? 'border-transparent text-white'
                  : 'app-surface border-theme text-secondary-theme'
              "
              :style="
                store.settings.textScale === s.id
                  ? {
                      backgroundColor: 'var(--accent-strong)',
                      color: store.settings.theme === 'high-contrast' ? '#000' : '#fff',
                    }
                  : {}
              "
            >
              {{ s.label }}
            </button>
          </div>
        </div>

        <div class="space-y-2.5 pt-1">
          <label class="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p class="text-xs font-semibold text-primary-theme">Show English / ASL Gloss Subtitle</p>
              <p class="text-[11px] text-muted-theme">
                Leave OFF for pure Ilocano-only output on the final screen.
              </p>
            </div>
            <input
              v-model="store.settings.showEnglishGloss"
              type="checkbox"
              class="w-5 h-5 accent-teal-500 rounded cursor-pointer"
            />
          </label>
          <label class="flex items-center justify-between gap-3 cursor-pointer">
            <span class="text-xs font-semibold text-primary-theme">Show IPA Pronunciation (Kaikki)</span>
            <input
              v-model="store.settings.showPhonetics"
              type="checkbox"
              class="w-5 h-5 accent-teal-500 rounded cursor-pointer"
            />
          </label>
        </div>
      </div>

      <!-- Loaded Open-Source Datasets & Phase 2 Architecture -->
      <div class="rounded-xl border border-theme app-surface-2 p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-theme pb-2.5">
          <div class="flex items-center gap-2">
            <Database class="w-4 h-4 text-teal-400" />
            <h3 class="font-bold text-sm text-primary-theme">Open-Source Datasets Loaded</h3>
          </div>
          <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
            Dynamic · Zero Hard-Coding
          </span>
        </div>

        <div class="rounded-xl app-surface border border-theme p-3 font-mono text-[11px] space-y-1.5 text-secondary-theme">
          <div>
            ASL-LEX 2.0 (signdata.csv):
            <span class="text-emerald-400">{{ store.aslLexEntries.length.toLocaleString() }} signs + phonology</span>
          </div>
          <div>
            ASL-LEX Real Video AI (.webm):
            <span class="text-emerald-400">{{ store.videoTemplates.length }} clips · 12-frame MediaPipe landmarks</span>
          </div>
          <div>
            Verified Ilocano Core:
            <span class="text-emerald-400">{{ store.verifiedCount.toLocaleString() }} verified phrases (&lt;1 ms)</span>
          </div>
          <div>
            How2Sign (CC BY-NC 4.0):
            <span class="text-teal-400">{{ store.how2SignEntries.length.toLocaleString() }} ASL sentences</span>
          </div>
          <div>
            WLASL v0.3 (C-UDA):
            <span class="text-teal-400">{{ store.wlaslEntries.length.toLocaleString() }} ASL word glosses</span>
          </div>
          <div>
            Kaikki Wiktionary (ilo):
            <span class="text-teal-400">{{ store.lexiconMeta.mappingCount.toLocaleString() }} En→Ilo offline entries</span>
          </div>
          <div class="pt-1.5 border-t border-theme text-[10px] text-muted-theme">
            Phase 2 RPi4 Target: FastAPI + TFLite 1D-CNN/BiGRU (95–98% scoped vocab) + NLLB-200 INT8 (ilo_Latn)
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
