import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { bindAslLexEntries } from '../services/aslClassifier'
import {
  importCustomDatasetFile,
  loadOpenSourceDatasets,
} from '../services/datasetService'
import { ilocanoTranslator } from '../services/ilocanoTranslator'
import { sequenceMatcher } from '../services/sequenceMatcher'
import { speechService } from '../services/speechService'
import { translationService } from '../services/translationService'
import { videoInferenceService } from '../services/videoInferenceService'

const SETTINGS_KEY = 'signova_settings_v3'
const HISTORY_KEY = 'signova_history_v2'

const DEFAULT_SETTINGS = {
  theme: 'dark', // 'dark' | 'light' | 'high-contrast'
  textScale: 'lg', // 'md' | 'lg' | 'xl'
  autoSpeak: true,
  appendToSentence: true,
  showEnglishGloss: false, // Default FALSE: clean Ilocano-only output on the final GUI!
  showPhonetics: true,
  onlineTranslation: true, // Uses MyMemory en->ilo for full How2Sign sentences not in Kaikki
  confidenceThreshold: 0.78,
  holdDurationMs: 350, // Fast real-time confirmation latency
  speechRate: 0.96,
  speechPitch: 1.0,
  speechVolume: 1.0,
  muted: false,
  selectedVoiceURI: '',
}

function loadSaved(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return { ...fallback, ...JSON.parse(raw) }
  } catch {
    return fallback
  }
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export const useSignovaStore = defineStore('signova', () => {
  // Navigation & DSI viewport preview
  const activeTab = ref('translate') // 'translate' | 'dataset' | 'history' | 'settings'
  const viewportMode = ref('responsive') // 'responsive' | 'dsi-1024x600' | 'dsi-800x480'
  const showSimDeck = ref(true)

  // Settings (persisted)
  const settings = ref(loadSaved(SETTINGS_KEY, DEFAULT_SETTINGS))

  // Dynamically loaded open-source datasets (NO hard-coded dictionary arrays)
  const datasetsLoading = ref(true)
  const datasetError = ref(null)
  const aslLexEntries = ref([])
  const aslLexMeta = ref({ name: 'ASL-LEX 2.0 (signdata.csv)', count: 0 })
  const videoTemplates = ref([])
  const isRunningVideoAi = ref(false)
  const how2SignEntries = ref([])
  const wlaslEntries = ref([])
  const customDatasets = ref([]) // [{ id, name, format, entries }]
  const activeDatasetId = ref('asllex') // 'asllex' | 'how2sign' | 'wlasl' | customId
  const wlaslMeta = ref({ name: 'WLASL v0.3', count: 0 })
  const lexiconMeta = ref({ name: 'Kaikki.org Wiktionary (ilo)', mappingCount: 0 })
  const verifiedCount = ref(0)

  // Background camera sensor state (no video displayed in GUI)
  const sensorEnabled = ref(true)
  const webcamActive = ref(false)
  const cameraError = ref(null)
  const trackerStatus = ref('idle') // 'idle' | 'loading' | 'ready' | 'error'
  const trackerDelegate = ref('GPU')
  const trackerError = ref(null)
  const detectedHandsCount = ref(0)
  const liveGestureCue = ref('')

  // Pipeline state
  const isDetectionActive = ref(true)
  const pipelineState = ref('idle') // 'idle' | 'tracking' | 'confirming' | 'translating' | 'translated' | 'speaking' | 'low_confidence' | 'paused'
  const handDetected = ref(false)
  const candidateSign = ref(null)
  const holdProgress = ref(0)
  const statusNotice = ref('')
  const isTranslating = ref(false)

  // Output state
  const currentTranslation = ref(null)
  const sentenceTokens = ref([])

  // Telemetry & simulation
  const fps = ref(0)
  const latencyMs = ref(0)
  const isAutoDemo = ref(false)
  const autoDemoSource = ref('asllex') // 'asllex' | 'how2sign' | 'wlasl'

  // Speech state
  const isSpeaking = ref(false)
  const availableVoices = ref([])

  // History (persisted)
  const history = ref(loadHistory())

  // Total open-source vocabulary loaded
  const totalDatasetCount = computed(() => {
    const customTotal = customDatasets.value.reduce((sum, d) => sum + d.entries.length, 0)
    return aslLexEntries.value.length + how2SignEntries.value.length + wlaslEntries.value.length + customTotal
  })

  // Derived display output
  const composedIlocano = computed(() => {
    if (sentenceTokens.value.length === 0) {
      return currentTranslation.value?.ilocano || ''
    }
    return sentenceTokens.value.map((t) => t.ilocano).join(' ')
  })

  const composedEnglish = computed(() => {
    if (sentenceTokens.value.length === 0) {
      return currentTranslation.value?.english || ''
    }
    return sentenceTokens.value.map((t) => t.english).join(' • ')
  })

  const composedGloss = computed(() => {
    if (sentenceTokens.value.length === 0) {
      return currentTranslation.value?.aslGloss || ''
    }
    return sentenceTokens.value.map((t) => t.aslGloss).join(' + ')
  })

  const activePhonetic = computed(() => {
    if (sentenceTokens.value.length === 0) {
      return currentTranslation.value?.ipa || ''
    }
    return sentenceTokens.value
      .map((t) => t.ipa)
      .filter(Boolean)
      .join(' · ')
  })

  function applyTheme(theme) {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme)
    }
  }

  watch(
    settings,
    (val) => {
      applyTheme(val.theme)
      ilocanoTranslator.setOnlineEnabled(val.onlineTranslation)
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(val))
      } catch {
        // ignore
      }
    },
    { deep: true, immediate: true }
  )

  watch(
    history,
    (val) => {
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(val.slice(0, 150)))
      } catch {
        // ignore
      }
    },
    { deep: true }
  )

  function refreshVoices() {
    availableVoices.value = speechService.getVoices()
  }

  function speakText(text) {
    const target = (text || composedIlocano.value || '').trim()
    if (!target) return

    speechService.speak(target, {
      rate: settings.value.speechRate,
      pitch: settings.value.speechPitch,
      volume: settings.value.speechVolume,
      voiceURI: settings.value.selectedVoiceURI,
      muted: settings.value.muted,
      onStart: () => {
        isSpeaking.value = true
        pipelineState.value = 'speaking'
      },
      onEnd: () => {
        isSpeaking.value = false
        if (pipelineState.value === 'speaking') {
          pipelineState.value = isDetectionActive.value ? 'translated' : 'paused'
        }
      },
      onError: () => {
        isSpeaking.value = false
      },
    })
  }

  function stopSpeaking() {
    speechService.stop()
    isSpeaking.value = false
    if (pipelineState.value === 'speaking') {
      pipelineState.value = isDetectionActive.value ? 'idle' : 'paused'
    }
  }

  function toggleMute() {
    settings.value.muted = !settings.value.muted
    if (settings.value.muted && isSpeaking.value) {
      stopSpeaking()
    }
  }

  function cycleTheme() {
    const order = ['dark', 'light', 'high-contrast']
    const next = order[(order.indexOf(settings.value.theme) + 1) % order.length]
    settings.value.theme = next
  }

  function removeLastToken() {
    if (sentenceTokens.value.length > 0) {
      sentenceTokens.value.pop()
      if (sentenceTokens.value.length === 0) {
        currentTranslation.value = null
      }
    } else {
      currentTranslation.value = null
    }
  }

  function removeTokenByUid(uid) {
    sentenceTokens.value = sentenceTokens.value.filter((t) => t.uid !== uid)
    if (sentenceTokens.value.length === 0) {
      currentTranslation.value = null
    }
  }

  function clearOutput() {
    stopSpeaking()
    sentenceTokens.value = []
    currentTranslation.value = null
    candidateSign.value = null
    holdProgress.value = 0
    statusNotice.value = ''
    if (isDetectionActive.value) {
      pipelineState.value = 'idle'
    }
  }

  function toggleDetection() {
    isDetectionActive.value = !isDetectionActive.value
    if (!isDetectionActive.value) {
      stopAutoDemo()
      translationService.cancelPendingConfirmation()
      pipelineState.value = 'paused'
      handDetected.value = false
      detectedHandsCount.value = 0
      holdProgress.value = 0
      candidateSign.value = null
      liveGestureCue.value = ''
    } else {
      pipelineState.value = 'idle'
    }
  }

  function recordHistory(entry) {
    history.value.unshift({
      uid: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...entry,
    })
    if (history.value.length > 150) {
      history.value = history.value.slice(0, 150)
    }
  }

  function deleteHistoryItem(uid) {
    history.value = history.value.filter((h) => h.uid !== uid)
  }

  function clearHistory() {
    history.value = []
  }

  /**
   * Core translation pipeline: takes any recognized ASL entry (from live
   * background camera, How2Sign, WLASL-2000, or custom dataset), translates
   * dynamically to Ilocano, updates the screen, logs History, and speaks aloud.
   */
  async function applyRecognizedEntry({ entry, confidence, latencyMs: infLatency, timestamp }) {
    holdProgress.value = 1
    candidateSign.value = null

    if (confidence < settings.value.confidenceThreshold) {
      pipelineState.value = 'low_confidence'
      statusNotice.value = `Low confidence (${Math.round(
        confidence * 100
      )}%) below ${Math.round(
        settings.value.confidenceThreshold * 100
      )}% threshold — please repeat sign clearly.`
      return
    }

    statusNotice.value = ''
    isTranslating.value = true
    pipelineState.value = 'translating'

    // Check primary English text first; if offline-unmapped and ASL-LEX synonyms exist, check synonyms offline
    let translated = null
    if (!entry.ilocanoPreset) {
      const directOffline = ilocanoTranslator.lookupOffline(entry.english || entry.aslGloss)
      if (directOffline) {
        translated = directOffline
      } else if (Array.isArray(entry.synonyms)) {
        for (const syn of entry.synonyms) {
          const synHit = ilocanoTranslator.lookupOffline(syn)
          if (synHit) {
            translated = synHit
            break
          }
        }
      }
    }
    if (!translated) {
      translated = await ilocanoTranslator.translate(entry.english || entry.aslGloss, {
        presetIlocano: entry.ilocanoPreset || '',
      })
    }

    isTranslating.value = false

    const record = {
      aslGloss: entry.aslGloss || (entry.english || '').toUpperCase(),
      english: entry.english || entry.aslGloss,
      ilocano: translated.ilocano,
      ipa: translated.ipa || '',
      tier: translated.tier || 'verified',
      engine: translated.engine,
      translationMs: translated.translationMs ?? 0,
      source: entry.source || 'Open-Source Dataset',
      kind: entry.kind || 'word',
      confidence,
      latencyMs: infLatency ?? latencyMs.value,
      timestamp: timestamp || new Date().toISOString(),
    }

    currentTranslation.value = record
    pipelineState.value = 'translated'

    // Full continuous How2Sign sentences display cleanly standalone; single WLASL words can buffer
    if (settings.value.appendToSentence && record.kind === 'word') {
      if (sentenceTokens.value.length >= 8) {
        sentenceTokens.value.shift()
      }
      sentenceTokens.value.push({
        uid: `tok-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        aslGloss: record.aslGloss,
        english: record.english,
        ilocano: record.ilocano,
        ipa: record.ipa,
      })
    } else {
      sentenceTokens.value = []
    }

    recordHistory(record)

    if (settings.value.autoSpeak && record.ilocano) {
      speakText(record.ilocano)
    }
  }

  // Real-time headless background camera state updater
  function updateLiveTrackingState({
    handsCount = 0,
    candidate = null,
    gestureCue = '',
    progress = 0,
    measuredFps = null,
    measuredLatency = null,
  }) {
    if (measuredFps !== null) fps.value = measuredFps
    if (measuredLatency !== null) latencyMs.value = measuredLatency

    detectedHandsCount.value = handsCount
    handDetected.value = handsCount > 0
    liveGestureCue.value = gestureCue

    if (handsCount > 0) {
      if (statusNotice.value.startsWith('No hands detected')) {
        statusNotice.value = ''
      }
      candidateSign.value = candidate
      holdProgress.value = progress
      if (!isSpeaking.value && !isTranslating.value) {
        pipelineState.value = candidate && progress > 0 && progress < 1 ? 'confirming' : 'tracking'
      }
    } else if (!isAutoDemo.value) {
      candidateSign.value = null
      holdProgress.value = 0
      if (
        !isSpeaking.value &&
        !isTranslating.value &&
        pipelineState.value !== 'paused' &&
        pipelineState.value !== 'translated'
      ) {
        pipelineState.value = 'idle'
      }
    }
  }

  function confirmLiveSign({ sign, confidence, latencyMs: infLatency }) {
    applyRecognizedEntry({
      entry: sign,
      confidence,
      latencyMs: infLatency,
      timestamp: new Date().toISOString(),
    })
  }

  // Trigger any open-source dataset entry (How2Sign / WLASL / Custom)
  function triggerDatasetEntry(entry, options = {}) {
    if (!isDetectionActive.value) {
      isDetectionActive.value = true
    }
    statusNotice.value = ''
    if (options.instant) {
      applyRecognizedEntry({
        entry,
        confidence: options.confidenceOverride ?? 0.96,
        latencyMs: latencyMs.value || 42,
        timestamp: new Date().toISOString(),
      })
      return
    }
    translationService.simulateSignDetection(entry, {
      holdDurationMs: options.holdDurationMs ?? Math.min(550, settings.value.holdDurationMs),
      confidenceOverride: options.confidenceOverride ?? null,
    })
  }

  function triggerRandomFromDataset(source = 'asllex') {
    let pool = []
    if (source === 'asllex') {
      pool = aslLexEntries.value.slice(0, 350)
    } else if (source === 'wlasl') {
      pool = wlaslEntries.value
    } else if (source === 'how2sign') {
      pool = how2SignEntries.value.filter((e) => e.english.length <= 110)
    } else {
      const custom = customDatasets.value.find((d) => d.id === source)
      pool = custom ? custom.entries : aslLexEntries.value
    }
    if (!pool.length) return
    const pick = pool[Math.floor(Math.random() * pool.length)]
    activeTab.value = 'translate'
    triggerDatasetEntry(pick)
  }

  function triggerLowConfidenceDemo() {
    const pool = aslLexEntries.value.length
      ? aslLexEntries.value
      : wlaslEntries.value.length
        ? wlaslEntries.value
        : how2SignEntries.value
    if (!pool.length) return
    const sample = pool[Math.floor(Math.random() * Math.min(100, pool.length))]
    const lowConf = Number(Math.max(0.42, settings.value.confidenceThreshold - 0.19).toFixed(2))
    triggerDatasetEntry(sample, { confidenceOverride: lowConf })
  }

  function triggerCustomInput({ english, aslGloss, ilocanoPreset }) {
    const entry = {
      id: `custom-${Date.now()}`,
      aslGloss: (aslGloss || english || 'CUSTOM').toUpperCase(),
      english: (english || '').trim(),
      ilocanoPreset: (ilocanoPreset || '').trim(),
      source: 'Custom Test Input',
      kind: (english || '').trim().includes(' ') ? 'sentence' : 'word',
    }
    triggerDatasetEntry(entry, { instant: true })
  }

  function simulateNoHand() {
    stopAutoDemo()
    translationService.simulateNoHand()
    statusNotice.value = 'No hands detected by sensor. Please sign clearly in front of the camera.'
  }

  function toggleAutoDemo(source) {
    if (source) autoDemoSource.value = source
    if (isAutoDemo.value) {
      stopAutoDemo()
    } else {
      if (!isDetectionActive.value) isDetectionActive.value = true
      isAutoDemo.value = true
      statusNotice.value = ''
      translationService.startAutoDemo(
        () => {
          const pool =
            autoDemoSource.value === 'asllex'
              ? aslLexEntries.value
                  .filter((e) => Boolean(ilocanoTranslator.lookupOffline(e.english)))
                  .slice(0, 120)
              : autoDemoSource.value === 'wlasl'
                ? wlaslEntries.value
                : how2SignEntries.value.filter((e) => e.english.length > 6 && e.english.length <= 85)
          if (!pool.length) return null
          return pool[Math.floor(Math.random() * pool.length)]
        },
        () => Math.min(450, settings.value.holdDurationMs)
      )
    }
  }

  function stopAutoDemo() {
    isAutoDemo.value = false
    translationService.stopAutoDemo()
  }

  /**
   * Feeds a real ASL-LEX `.webm` video clip silently through MediaPipe HandLandmarker
   * + SequenceMatcher (zero signer video displayed on screen), then translates to Ilocano.
   */
  async function runAslVideoThroughAi(entry) {
    if (!entry?.videoFile) return
    stopAutoDemo()
    translationService.cancelPendingConfirmation()
    activeTab.value = 'translate'
    statusNotice.value = ''
    isRunningVideoAi.value = true
    pipelineState.value = 'confirming'
    candidateSign.value = entry
    liveGestureCue.value = `Analyzing .webm via MediaPipe…`
    holdProgress.value = 0.05

    try {
      const res = await videoInferenceService.processVideo(entry.videoFile, entry, {
        onProgress: (pct, frames) => {
          holdProgress.value = pct
          liveGestureCue.value = `MediaPipe Video AI · ${frames} hand frames`
        },
      })
      isRunningVideoAi.value = false
      await applyRecognizedEntry({
        entry: res.entry,
        confidence: res.confidence,
        latencyMs: res.latencyMs,
        timestamp: new Date().toISOString(),
      })
    } catch (err) {
      isRunningVideoAi.value = false
      candidateSign.value = null
      holdProgress.value = 0
      pipelineState.value = 'idle'
      statusNotice.value = err?.message || 'Could not process ASL video clip.'
    }
  }

  function triggerRandomVideoAi() {
    if (!videoTemplates.value.length) return
    const pick = videoTemplates.value[Math.floor(Math.random() * videoTemplates.value.length)]
    runAslVideoThroughAi(pick)
  }

  async function importDataset(file) {
    const imported = await importCustomDatasetFile(file)
    const id = `custom-${Date.now()}`
    customDatasets.value.unshift({
      id,
      name: imported.name,
      format: imported.format,
      entries: imported.entries,
    })
    activeDatasetId.value = id
    return imported
  }

  // Load real open-source datasets dynamically at startup
  async function loadDatasets() {
    datasetsLoading.value = true
    datasetError.value = null
    try {
      const data = await loadOpenSourceDatasets()
      aslLexEntries.value = data.aslLexEntries
      aslLexMeta.value = data.aslLexMeta
      videoTemplates.value = data.videoTemplates || []
      bindAslLexEntries(data.aslLexEntries)
      sequenceMatcher.setTemplates(data.videoTemplates || [])
      how2SignEntries.value = data.how2SignEntries
      wlaslEntries.value = data.wlaslEntries
      wlaslMeta.value = data.wlaslMeta
      lexiconMeta.value = data.lexiconMeta
      verifiedCount.value = data.verifiedCount || 0
      ilocanoTranslator.setVerifiedCorpus(data.verifiedCorpus)
      ilocanoTranslator.setLexicon(data.lexicon)

      // Seed initial display dynamically using the loaded ASL-LEX 2.0 + Verified Ilocano corpus
      if (!currentTranslation.value && aslLexEntries.value.length > 0) {
        const welcomeEntry =
          aslLexEntries.value.find((w) => w.entryId === 'thank_you') ||
          aslLexEntries.value[0]
        const offline = ilocanoTranslator.lookupOffline(welcomeEntry.english)
        if (offline) {
          currentTranslation.value = {
            aslGloss: welcomeEntry.aslGloss,
            english: welcomeEntry.english,
            ilocano: offline.ilocano,
            ipa: offline.ipa,
            tier: offline.tier || 'verified',
            engine: offline.engine,
            translationMs: 0,
            source: welcomeEntry.source,
            kind: 'word',
            confidence: 0.96,
            latencyMs: 24,
            timestamp: new Date().toISOString(),
          }
        }
      }
    } catch (err) {
      datasetError.value = err?.message || 'Failed to load open-source datasets.'
    } finally {
      datasetsLoading.value = false
    }
  }

  let initialized = false
  function initPipeline() {
    if (initialized) return
    initialized = true

    refreshVoices()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices)
    }

    loadDatasets()

    translationService.startTelemetry()
    translationService.subscribe((event) => {
      if (event.type === 'telemetry') {
        const liveRunning =
          sensorEnabled.value &&
          webcamActive.value &&
          trackerStatus.value === 'ready' &&
          isDetectionActive.value
        if (!liveRunning) {
          fps.value = isDetectionActive.value ? event.fps : 0
          latencyMs.value = isDetectionActive.value ? event.latencyMs : 0
        }
        return
      }

      if (!isDetectionActive.value) return

      if (event.type === 'hand_tracking') {
        handDetected.value = true
        candidateSign.value = event.candidateSign
        holdProgress.value = event.holdProgress
        pipelineState.value = 'confirming'
      } else if (event.type === 'hold_progress') {
        holdProgress.value = event.holdProgress
        pipelineState.value = 'confirming'
      } else if (event.type === 'hand_lost') {
        handDetected.value = false
        candidateSign.value = null
        holdProgress.value = 0
        pipelineState.value = 'idle'
      } else if (event.type === 'sign_recognized') {
        applyRecognizedEntry(event)
      }
    })
  }

  return {
    activeTab,
    viewportMode,
    showSimDeck,
    settings,
    datasetsLoading,
    datasetError,
    aslLexEntries,
    aslLexMeta,
    videoTemplates,
    isRunningVideoAi,
    how2SignEntries,
    wlaslEntries,
    customDatasets,
    activeDatasetId,
    wlaslMeta,
    lexiconMeta,
    verifiedCount,
    totalDatasetCount,
    sensorEnabled,
    webcamActive,
    cameraError,
    trackerStatus,
    trackerDelegate,
    trackerError,
    detectedHandsCount,
    liveGestureCue,
    isDetectionActive,
    pipelineState,
    handDetected,
    candidateSign,
    holdProgress,
    statusNotice,
    isTranslating,
    currentTranslation,
    sentenceTokens,
    composedIlocano,
    composedEnglish,
    composedGloss,
    activePhonetic,
    fps,
    latencyMs,
    isAutoDemo,
    autoDemoSource,
    isSpeaking,
    availableVoices,
    history,
    initPipeline,
    loadDatasets,
    importDataset,
    refreshVoices,
    speakText,
    stopSpeaking,
    toggleMute,
    cycleTheme,
    removeLastToken,
    removeTokenByUid,
    clearOutput,
    toggleDetection,
    deleteHistoryItem,
    clearHistory,
    updateLiveTrackingState,
    confirmLiveSign,
    triggerDatasetEntry,
    triggerRandomFromDataset,
    runAslVideoThroughAi,
    triggerRandomVideoAi,
    triggerLowConfidenceDemo,
    triggerCustomInput,
    simulateNoHand,
    toggleAutoDemo,
    stopAutoDemo,
  }
})
