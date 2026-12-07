<script setup>
import { computed } from 'vue'
import {
  Volume2,
  Square,
  Delete,
  Trash2,
  X,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Pause,
  Play,
  Loader2,
  Radio,
} from 'lucide-vue-next'
import { useSignovaStore } from '../stores/signovaStore'

const store = useSignovaStore()

const isCompact = computed(() => store.viewportMode === 'dsi-800x480')
const hasOutput = computed(() => Boolean(store.composedIlocano))

/**
 * Dynamically scales Ilocano typography based on BOTH user textScale setting
 * AND sentence length (so short WLASL words appear massive while long continuous
 * How2Sign sentences wrap comfortably inside an 800×480 IPS DSI display).
 */
const ilocanoFontClass = computed(() => {
  const len = (store.composedIlocano || '').length
  const scale = store.settings.textScale

  if (len > 95) {
    return isCompact.value ? 'text-lg leading-snug' : 'text-2xl lg:text-3xl leading-snug'
  }
  if (len > 45) {
    if (isCompact.value) return scale === 'xl' ? 'text-2xl leading-snug' : 'text-xl leading-snug'
    return scale === 'xl'
      ? 'text-3xl lg:text-4xl leading-snug'
      : 'text-2xl lg:text-3xl leading-snug'
  }

  if (isCompact.value) {
    if (scale === 'xl') return 'text-4xl leading-tight'
    if (scale === 'md') return 'text-2xl leading-snug'
    return 'text-3xl leading-tight'
  }
  if (scale === 'xl') return 'text-5xl lg:text-6xl leading-tight'
  if (scale === 'md') return 'text-3xl lg:text-4xl leading-snug'
  return 'text-4xl lg:text-5xl leading-tight'
})

const confidencePercent = computed(() => {
  if (!store.currentTranslation?.confidence) return null
  return Math.round(store.currentTranslation.confidence * 100)
})

const sensorPillText = computed(() => {
  if (store.isRunningVideoAi) return store.liveGestureCue || 'Analyzing ASL .webm via MediaPipe…'
  if (!store.isDetectionActive) return 'Camera Sensor Paused'
  if (store.isTranslating) return 'Translating to Ilocano…'
  if (store.isSpeaking) return 'Speaking Ilocano'
  if (store.trackerStatus === 'loading') return 'Loading Hand Sensor AI…'
  if (store.handDetected) return store.liveGestureCue || 'Hand Detected · Translating'
  if (store.isAutoDemo) {
    const label =
      store.autoDemoSource === 'asllex'
        ? 'ASL-LEX 2.0'
        : store.autoDemoSource === 'wlasl'
          ? 'WLASL-2000'
          : 'How2Sign'
    return `Auto-Demo · ${label}`
  }
  if (store.webcamActive) return 'Camera Listening Silently · Ready to Sign'
  return 'Ready · Open-Source Dataset Mode'
})

function handleSpeakAction() {
  if (store.isSpeaking) {
    store.stopSpeaking()
  } else {
    store.speakText(store.composedIlocano)
  }
}
</script>

<template>
  <section class="flex flex-col h-full min-h-0 app-surface border rounded-2xl overflow-hidden shadow-sm">
    <!-- Top Compact Sensor & Status Strip (ZERO Video Preview) -->
    <div
      class="flex items-center justify-between gap-2 border-b border-theme app-surface-2 shrink-0"
      :class="isCompact ? 'px-3 py-1.5' : 'px-5 py-2.5'"
    >
      <div class="flex items-center gap-2 min-w-0">
        <span
          class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold shrink-0"
          :class="[
            isCompact ? 'text-[11px]' : 'text-xs',
            !store.isDetectionActive
              ? 'border-slate-500/40 bg-slate-500/15 text-slate-300'
              : store.handDetected || store.isSpeaking
                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                : 'border-teal-500/40 bg-teal-500/10 text-teal-300',
          ]"
        >
          <Loader2 v-if="store.isTranslating || store.trackerStatus === 'loading'" class="w-3.5 h-3.5 animate-spin" />
          <Radio v-else class="w-3.5 h-3.5" :class="store.isDetectionActive ? 'animate-pulse' : ''" />
          <span class="truncate">{{ sensorPillText }}</span>
        </span>

        <span
          v-if="store.currentTranslation?.engine && hasOutput"
          class="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border truncate"
          :class="
            store.currentTranslation.tier === 'verified'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : store.currentTranslation.tier === 'wiktionary'
                ? 'border-teal-500/35 bg-teal-500/10 text-teal-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
          "
        >
          <span>{{ store.currentTranslation.engine }}</span>
          <span class="font-mono opacity-80">
            · {{ store.currentTranslation.translationMs <= 1 ? '<1 ms' : `${store.currentTranslation.translationMs} ms` }}
          </span>
        </span>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <!-- Animated Audio Waveform while Speaking -->
        <div
          v-if="store.isSpeaking"
          class="flex items-center gap-0.5 h-6 px-2.5 rounded-full bg-teal-500/15 border border-teal-500/35"
          aria-label="Speaking Ilocano audio"
        >
          <span
            v-for="i in 5"
            :key="i"
            class="w-1 h-3.5 rounded-full bg-teal-400 wave-bar"
            :style="{ animationDelay: `${i * 0.12}s` }"
          ></span>
        </div>

        <!-- Confidence Pill -->
        <div
          v-if="confidencePercent !== null && hasOutput"
          class="hidden sm:flex items-center gap-1 text-xs font-semibold font-mono tabular-nums px-2 py-1 rounded-lg app-surface border border-theme text-secondary-theme"
        >
          <CheckCircle2 class="w-3.5 h-3.5 text-emerald-400" />
          <span>{{ confidencePercent }}%</span>
        </div>

        <!-- Pause / Resume Background Camera Sensor -->
        <button
          type="button"
          @click="store.toggleDetection"
          class="flex items-center gap-1.5 rounded-xl border font-semibold transition active:scale-95 cursor-pointer"
          :class="[
            isCompact ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-xs',
            store.isDetectionActive
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
              : 'border-teal-500/50 bg-teal-600 text-white hover:bg-teal-500',
          ]"
        >
          <Pause v-if="store.isDetectionActive" class="w-3.5 h-3.5" />
          <Play v-else class="w-3.5 h-3.5" />
          <span>{{ store.isDetectionActive ? 'Pause' : 'Listen' }}</span>
        </button>
      </div>
    </div>

    <!-- Full-Screen Ilocano Translation Display Stage -->
    <div
      class="flex-1 min-h-0 flex flex-col justify-between overflow-y-auto signova-scroll"
      :class="isCompact ? 'px-5 py-3 gap-2' : 'px-6 sm:px-10 py-5 gap-4'"
    >
      <!-- Low-Confidence or Sensor Notice Banner -->
      <div
        v-if="store.statusNotice"
        class="flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 px-3.5 py-2 text-xs shrink-0"
      >
        <AlertTriangle class="w-4 h-4 shrink-0" />
        <span>{{ store.statusNotice }}</span>
      </div>

      <!-- Center Hero Ilocano Translation Output -->
      <div class="flex-1 flex flex-col items-center justify-center text-center min-h-[120px] max-w-4xl mx-auto w-full">
        <!-- Translating Spinner -->
        <div
          v-if="store.isTranslating && !hasOutput"
          class="flex flex-col items-center gap-2 text-secondary-theme"
        >
          <Loader2 class="w-8 h-8 animate-spin text-teal-400" />
          <span class="text-sm font-medium">Translating ASL into Ilocano…</span>
        </div>

        <template v-else-if="hasOutput">
          <span
            class="text-[11px] font-bold uppercase tracking-[0.2em] mb-2 px-2.5 py-0.5 rounded-full"
            style="background: var(--accent-soft); color: var(--accent-text)"
          >
            ILOCANO TRANSLATION
          </span>

          <!-- Primary Ilocano Output -->
          <p
            class="font-bold tracking-tight text-primary-theme break-words transition-all"
            :class="ilocanoFontClass"
          >
            {{ store.composedIlocano }}
          </p>

          <!-- Optional IPA Pronunciation (from Kaikki Wiktionary when available) -->
          <p
            v-if="store.settings.showPhonetics && store.activePhonetic"
            class="mt-2 font-mono text-sm"
            style="color: var(--accent-text)"
          >
            {{ store.activePhonetic }}
          </p>

          <!-- Optional Reference Subtitle (Hidden by default for pure Ilocano-only GUI; toggleable in Settings) -->
          <div
            v-if="store.settings.showEnglishGloss && (store.composedEnglish || store.composedGloss)"
            class="mt-3 pt-2.5 border-t border-theme flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-secondary-theme"
            :class="isCompact ? 'text-xs' : 'text-sm'"
          >
            <span v-if="store.composedEnglish" class="font-medium">
              EN: {{ store.composedEnglish }}
            </span>
            <span
              v-if="store.composedGloss"
              class="font-mono text-[11px] px-2 py-0.5 rounded app-surface-2 border border-theme"
            >
              ASL: {{ store.composedGloss }}
            </span>
          </div>
        </template>

        <!-- Clean Empty Ready State -->
        <div v-else class="flex flex-col items-center justify-center text-center py-4">
          <div
            class="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 border border-theme"
            style="background: var(--accent-soft); color: var(--accent-text)"
          >
            <Sparkles class="w-7 h-7" />
          </div>
          <p class="font-bold text-primary-theme" :class="isCompact ? 'text-lg' : 'text-2xl'">
            Ready to Translate ASL to Ilocano
          </p>
          <p class="text-secondary-theme mt-1.5 max-w-md" :class="isCompact ? 'text-xs' : 'text-sm'">
            Sign in front of the camera or pick any entry from the open-source How2Sign / WLASL dataset to display and speak Ilocano.
          </p>
        </div>
      </div>

      <!-- Subtle Hold-to-Confirm Progress Bar (replaces visual video feedback) -->
      <div
        v-if="store.candidateSign || store.isTranslating"
        class="max-w-xl mx-auto w-full rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 shrink-0"
      >
        <div class="flex items-center justify-between text-xs mb-1">
          <span class="font-semibold text-amber-300 truncate">
            {{
              store.isTranslating
                ? 'Translating into Ilocano…'
                : `Recognizing ASL Sign (${store.liveGestureCue || store.candidateSign?.aslGloss})`
            }}
          </span>
          <span class="font-mono text-amber-200 ml-2">
            {{ store.isTranslating ? '…' : `${Math.round(store.holdProgress * 100)}%` }}
          </span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-amber-950/60 overflow-hidden">
          <div
            class="h-full bg-amber-400 transition-all duration-75 rounded-full"
            :style="{ width: `${store.isTranslating ? 100 : Math.round(store.holdProgress * 100)}%` }"
          ></div>
        </div>
      </div>

      <!-- Sentence Builder Word Chips -->
      <div v-if="store.sentenceTokens.length > 0" class="max-w-3xl mx-auto w-full shrink-0">
        <div class="flex items-center justify-between mb-1">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-theme">
            Ilocano Phrase Buffer ({{ store.sentenceTokens.length }}/8)
          </span>
          <span class="text-[11px] text-muted-theme">Tap word to remove</span>
        </div>
        <div class="flex flex-wrap justify-center gap-1.5">
          <button
            v-for="tok in store.sentenceTokens"
            :key="tok.uid"
            type="button"
            @click="store.removeTokenByUid(tok.uid)"
            class="inline-flex items-center gap-1 rounded-xl border border-theme app-surface-2 hover:border-rose-500/50 px-2.5 py-1 text-xs font-semibold text-primary-theme transition active:scale-95 cursor-pointer"
          >
            <span>{{ tok.ilocano }}</span>
            <X class="w-3 h-3 text-muted-theme" />
          </button>
        </div>
      </div>
    </div>

    <!-- Bottom Touch Action Controls (Oversized for IPS DSI Touchscreen) -->
    <div
      class="app-surface-2 border-t border-theme flex items-center gap-2.5 shrink-0"
      :class="isCompact ? 'p-2.5' : 'p-3.5'"
    >
      <button
        type="button"
        @click="handleSpeakAction"
        :disabled="!hasOutput && !store.isSpeaking"
        class="flex-1 flex items-center justify-center gap-2 rounded-xl font-bold shadow-sm transition active:scale-[0.98] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        :class="isCompact ? 'h-12 text-sm px-4' : 'h-14 text-lg px-6'"
        :style="
          store.isSpeaking
            ? { backgroundColor: '#e11d48', color: '#ffffff' }
            : {
                backgroundColor: 'var(--accent-strong)',
                color: store.settings.theme === 'high-contrast' ? '#000000' : '#ffffff',
              }
        "
      >
        <Square v-if="store.isSpeaking" class="w-5 h-5 fill-current" />
        <Volume2 v-else class="w-5 h-5" />
        <span>
          {{
            store.isSpeaking
              ? 'Stop Speech'
              : store.settings.muted
                ? 'Speak Ilocano (Muted)'
                : 'Speak Ilocano'
          }}
        </span>
      </button>

      <button
        type="button"
        @click="store.removeLastToken"
        :disabled="!hasOutput"
        title="Remove Last Word"
        class="flex items-center justify-center gap-1.5 rounded-xl border border-theme app-surface text-primary-theme font-semibold transition active:scale-95 hover:border-theme-strong cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        :class="isCompact ? 'h-12 px-4 text-xs' : 'h-14 px-5 text-sm'"
      >
        <Delete class="w-4 h-4" />
        <span>Undo</span>
      </button>

      <button
        type="button"
        @click="store.clearOutput"
        :disabled="!hasOutput"
        title="Clear Translation"
        class="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        :class="isCompact ? 'h-12 px-4 text-xs' : 'h-14 px-5 text-sm'"
      >
        <Trash2 class="w-4 h-4" />
        <span>Clear</span>
      </button>
    </div>
  </section>
</template>
