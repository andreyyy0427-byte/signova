/**
 * SIGNOVA — High-Speed Hybrid English/ASL -> Ilocano Translator
 *
 * Translation priority (fastest & highest accuracy first):
 *   1. Verified Ilocano Core Corpus (`ilocano_verified_corpus.json`) -> < 1 ms, verified accuracy
 *   2. Kaikki / Wiktionary Open Ilocano Lexicon (`kaikki_ilocano_lexicon.json`) -> < 1 ms, offline
 *   3. Persistent local cache (`localStorage`) -> < 1 ms, instant replay
 *   4. Live open MyMemory API (`en -> ilo`) for unseen How2Sign sentences (clearly tagged as Draft MT)
 *   5. Graceful offline word-by-word fallback when disconnected
 *
 * Phase 2 (FastAPI): replace Tier 4 with local quantized Meta NLLB-200 (`ilo_Latn`)
 * for high-accuracy, fully offline neural sentence translation.
 */

const CACHE_KEY = 'signova_ilo_translation_cache_v2'

class IlocanoTranslator {
  constructor() {
    this.verifiedCorpus = {}
    this.lexicon = {}
    this.cache = this.loadCache()
    this.onlineEnabled = true
  }

  setVerifiedCorpus(entriesMap) {
    this.verifiedCorpus = entriesMap || {}
  }

  setLexicon(enToIloMap) {
    this.lexicon = enToIloMap || {}
  }

  setOnlineEnabled(enabled) {
    this.onlineEnabled = Boolean(enabled)
  }

  loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY)
      return raw ? JSON.parse(raw) : {}
    } catch {
      return {}
    }
  }

  saveCache() {
    try {
      const keys = Object.keys(this.cache)
      if (keys.length > 1500) {
        const trimmed = {}
        keys.slice(keys.length - 1200).forEach((k) => {
          trimmed[k] = this.cache[k]
        })
        this.cache = trimmed
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(this.cache))
    } catch {
      // ignore storage quota errors
    }
  }

  normalizeKey(text) {
    return (text || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
  }

  preserveCapitalization(source, target) {
    if (!target) return ''
    const trimmed = (source || '').trim()
    if (trimmed && trimmed[0] === trimmed[0].toUpperCase() && trimmed[0] !== trimmed[0].toLowerCase()) {
      return target.charAt(0).toUpperCase() + target.slice(1)
    }
    return target
  }

  /**
   * Instant (< 1 ms) synchronous offline lookup prioritizing Verified Corpus -> Kaikki -> Cache.
   */
  lookupOffline(englishText) {
    const key = this.normalizeKey(englishText)
    if (!key) return null

    const stripped = key.replace(/[.!?,;:'"]+$/g, '')

    // Tier 1: Verified Ilocano Corpus (highest accuracy, overrides noisy Wiktionary homonyms)
    const verifiedHit = this.verifiedCorpus[key] || this.verifiedCorpus[stripped]
    if (verifiedHit) {
      return {
        ilocano: verifiedHit.ilocano,
        ipa: verifiedHit.ipa || '',
        tier: 'verified',
        engine: 'Verified Ilocano',
        translationMs: 0,
      }
    }

    // Tier 2: Open-source Kaikki / Wiktionary Ilocano lexicon
    const wikiHit = this.lexicon[key] || this.lexicon[stripped]
    if (wikiHit) {
      return {
        ilocano: this.preserveCapitalization(englishText, wikiHit.ilocano),
        ipa: wikiHit.ipa || '',
        tier: 'wiktionary',
        engine: 'Kaikki Wiktionary',
        translationMs: 0,
      }
    }

    // Tier 3: Previously cached translation
    if (this.cache[key]) {
      return { ...this.cache[key], translationMs: 0 }
    }

    return null
  }

  offlineTokenFallback(englishText) {
    const tokens = (englishText || '').trim().split(/\s+/)
    let matchedCount = 0
    const translated = tokens.map((tok) => {
      const clean = tok.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '')
      const hit = this.verifiedCorpus[clean] || this.lexicon[clean]
      if (hit) {
        matchedCount += 1
        return tok.replace(new RegExp(clean, 'i'), hit.ilocano)
      }
      return tok
    })
    return {
      ilocano: translated.join(' '),
      ipa: '',
      tier: 'draft_mt',
      engine: matchedCount > 0 ? 'Offline Gloss Draft' : 'Unmapped (Offline)',
    }
  }

  /**
   * High-speed translation: returns immediately (< 1 ms) for verified/offline entries,
   * or queries open MyMemory en->ilo for unseen continuous How2Sign sentences.
   */
  async translate(englishText, { presetIlocano = '' } = {}) {
    const t0 = performance.now()
    const raw = (englishText || '').trim()
    if (!raw) {
      return { ilocano: '', ipa: '', tier: 'verified', engine: 'Empty', translationMs: 0 }
    }

    if (presetIlocano && presetIlocano.trim()) {
      return {
        ilocano: presetIlocano.trim(),
        ipa: '',
        tier: 'verified',
        engine: 'Dataset Column',
        translationMs: Math.round(performance.now() - t0),
      }
    }

    const offlineHit = this.lookupOffline(raw)
    if (offlineHit) {
      return {
        ...offlineHit,
        translationMs: Math.max(0, Math.round(performance.now() - t0)),
      }
    }

    const key = this.normalizeKey(raw)
    if (this.onlineEnabled && typeof fetch !== 'undefined') {
      try {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 4500)
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
          raw.slice(0, 450)
        )}&langpair=en|ilo`
        const res = await fetch(url, { signal: controller.signal })
        clearTimeout(timer)

        if (res.ok) {
          const data = await res.json()
          const candidate = (data?.responseData?.translatedText || '').trim()
          if (
            candidate &&
            !candidate.toUpperCase().includes('MYMEMORY WARNING') &&
            !candidate.toUpperCase().includes('INVALID LANGUAGE')
          ) {
            const result = {
              ilocano: candidate,
              ipa: '',
              tier: 'draft_mt',
              engine: 'Draft MT (MyMemory)',
              translationMs: Math.round(performance.now() - t0),
            }
            this.cache[key] = { ...result, translationMs: 0 }
            this.saveCache()
            return result
          }
        }
      } catch {
        // Fall through cleanly to offline fallback
      }
    }

    const fallback = this.offlineTokenFallback(raw)
    return {
      ...fallback,
      translationMs: Math.round(performance.now() - t0),
    }
  }
}

export const ilocanoTranslator = new IlocanoTranslator()
