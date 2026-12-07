/**
 * SIGNOVA — Simulated Speech Output Service (Laptop Web Speech API)
 *
 * Uses the browser's built-in SpeechSynthesis API during laptop simulation.
 * When deploying to Raspberry Pi 4B with FastAPI, this adapter can be swapped
 * for an HTTP/WebSocket audio stream from Piper TTS / VITS / pre-recorded
 * Ilocano speech synthesis without changing any Vue UI components.
 */

class SpeechService {
  constructor() {
    this.isSupported = typeof window !== 'undefined' && 'speechSynthesis' in window
    this.voices = []
    this.fallbackTimer = null

    if (this.isSupported) {
      this.loadVoices()
      window.speechSynthesis.onvoiceschanged = () => {
        this.loadVoices()
      }
    }
  }

  loadVoices() {
    if (!this.isSupported) return []
    const raw = window.speechSynthesis.getVoices() || []
    // Prioritize Filipino/Tagalog/Indonesian/Spanish/English voices (phonetically closer to Ilocano syllables)
    this.voices = [...raw].sort((a, b) => {
      const score = (v) => {
        const lang = (v.lang || '').toLowerCase()
        if (lang.includes('ilo')) return 0
        if (lang.includes('fil') || lang.includes('tl')) return 1
        if (lang.includes('id') || lang.includes('ms')) return 2
        if (lang.includes('es')) return 3
        if (lang.includes('en-ph')) return 4
        if (lang.includes('en')) return 5
        return 6
      }
      return score(a) - score(b)
    })
    return this.voices
  }

  getVoices() {
    if (this.voices.length === 0) {
      this.loadVoices()
    }
    return this.voices
  }

  stop() {
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer)
      this.fallbackTimer = null
    }
    if (this.isSupported) {
      window.speechSynthesis.cancel()
    }
  }

  /**
   * Speaks Ilocano text using Web Speech API (or falls back to timed visual simulation
   * if the OS browser has no TTS voices configured).
   */
  speak(text, options = {}) {
    const {
      rate = 0.92,
      pitch = 1.0,
      volume = 1.0,
      voiceURI = '',
      muted = false,
      onStart = () => {},
      onEnd = () => {},
      onError = () => {},
    } = options

    const cleaned = (text || '').trim()
    if (!cleaned) {
      onEnd()
      return
    }

    this.stop()

    // If muted or browser TTS unavailable, run timed visual speech playback so GUI feedback still works
    if (muted || !this.isSupported || this.getVoices().length === 0) {
      onStart()
      const durationMs = Math.max(900, Math.min(3500, cleaned.length * 75))
      this.fallbackTimer = setTimeout(() => {
        this.fallbackTimer = null
        onEnd()
      }, durationMs)
      return
    }

    try {
      const utterance = new SpeechSynthesisUtterance(cleaned)
      utterance.rate = rate
      utterance.pitch = pitch
      utterance.volume = volume

      const voices = this.getVoices()
      const chosen =
        voices.find((v) => v.voiceURI === voiceURI) ||
        voices.find((v) => /^(fil|tl|id|es)/i.test(v.lang)) ||
        voices[0]

      if (chosen) {
        utterance.voice = chosen
        utterance.lang = chosen.lang
      } else {
        utterance.lang = 'fil-PH'
      }

      utterance.onstart = () => onStart()
      utterance.onend = () => onEnd()
      utterance.onerror = (err) => {
        onError(err)
        onEnd()
      }

      window.speechSynthesis.speak(utterance)
    } catch (err) {
      onError(err)
      onEnd()
    }
  }
}

export const speechService = new SpeechService()
