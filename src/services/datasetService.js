/**
 * SIGNOVA — Dynamic Open-Source ASL & Ilocano Dataset Loader
 *
 * Loads real open-source datasets dynamically at runtime from `/datasets/`:
 *   1. ASL-LEX 2.0 (`asl_lex_signdata.json` compiled from user's `signdata.csv`) — 2,723 signs + phonology
 *   2. How2Sign (`how2sign_realigned_test.csv`) — 2,357 continuous ASL sentences
 *   3. WLASL v0.3 (`wlasl_2000.json`) — 2,000 word-level ASL glosses
 *   4. Verified Ilocano Core Corpus (`ilocano_verified_corpus.json`) — < 1 ms native Ilocano
 *   5. Kaikki / Wiktionary Ilocano (`kaikki_ilocano_lexicon.json`) — 2,088 offline En->Ilo entries
 *
 * Also natively imports raw ASL-LEX CSVs (`signdata.csv`), How2Sign TSV/CSVs,
 * WLASL JSONs, or custom CSV/JSON files directly in the browser.
 */

function parseDelimitedLine(line, delimiter) {
  if (delimiter === '\t') {
    return line.split('\t').map((cell) => cell.trim())
  }
  const out = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  out.push(current.trim())
  return out
}

function cleanAslLexId(entryId) {
  return (entryId || '')
    .trim()
    .replace(/_\d+$/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanNa(val) {
  const s = (val || '').trim()
  return s === 'NA' || s === 'NaN' ? '' : s
}

/**
 * Parses raw ASL-LEX 2.0 `signdata.csv` directly in the browser.
 */
export function parseAslLexCsv(rawText, datasetName = 'ASL-LEX 2.0') {
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length < 2) return []

  const delimiter = lines[0].includes('\t') ? '\t' : ','
  const headers = parseDelimitedLine(lines[0], delimiter)
  const col = (name) => headers.findIndex((h) => h.toLowerCase() === name.toLowerCase())

  const iEntry = col('EntryID')
  const iCode = col('Code')
  const iDom = col('DominantTranslation')
  const iSb = col('SignBankEnglishTranslations')
  const iLex = col('LexicalClass')
  const iCat = col('CDISemanticCategory')
  const iFreq = col('SignFrequency(M)')
  const iHand = col('Handshape.2.0')
  const iType = col('SignType.2.0')
  const iMov = col('Movement.2.0')
  const iLoc = col('MajorLocation.2.0')
  const iFingers = col('SelectedFingers.2.0')
  const iFlex = col('Flexion.2.0')

  const entries = []
  for (let i = 1; i < lines.length; i++) {
    const cols = parseDelimitedLine(lines[i], delimiter)
    const entryId = iEntry !== -1 ? cleanNa(cols[iEntry]) : ''
    if (!entryId) continue

    const cleaned = cleanAslLexId(entryId)
    const dom = iDom !== -1 ? cleanNa(cols[iDom]) : ''
    const english = dom && !/_\d+$/.test(dom) ? dom.replace(/_/g, ' ') : cleaned
    const sbRaw = iSb !== -1 ? cleanNa(cols[iSb]) : ''
    const synonyms = sbRaw
      ? sbRaw
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter((s) => s && s.toLowerCase() !== english.toLowerCase())
          .slice(0, 4)
      : []

    const freqVal = iFreq !== -1 ? Number(cols[iFreq]) : NaN

    entries.push({
      id: `asllex-imp-${i}`,
      entryId,
      code: iCode !== -1 ? cleanNa(cols[iCode]) : '',
      aslGloss: cleaned.toUpperCase(),
      english,
      synonyms,
      lexicalClass: (iLex !== -1 && cleanNa(cols[iLex])) || 'Other',
      category: iCat !== -1 ? cleanNa(cols[iCat]) : '',
      frequency: Number.isFinite(freqVal) ? Number(freqVal.toFixed(2)) : null,
      phonology: {
        signType: iType !== -1 ? cleanNa(cols[iType]) : '',
        handshape: iHand !== -1 ? cleanNa(cols[iHand]) : '',
        selectedFingers: iFingers !== -1 ? cleanNa(cols[iFingers]) : '',
        flexion: iFlex !== -1 ? cleanNa(cols[iFlex]) : '',
        movement: iMov !== -1 ? cleanNa(cols[iMov]) : '',
        majorLocation: iLoc !== -1 ? cleanNa(cols[iLoc]) : '',
      },
      source: datasetName,
      kind: 'word',
    })
  }

  entries.sort((a, b) => (b.frequency ?? 0) - (a.frequency ?? 0))
  return entries
}

/**
 * Parses How2Sign TSV/CSV (or generic CSV/TSV with SENTENCE / english / gloss columns).
 */
export function parseHow2SignText(rawText, datasetName = 'How2Sign') {
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length < 2) return []

  const headerLine = lines[0]
  const delimiter = headerLine.includes('\t') ? '\t' : ','
  const headers = parseDelimitedLine(headerLine, delimiter).map((h) => h.toUpperCase())

  // Detect ASL-LEX `signdata.csv` format automatically
  if (headers.includes('ENTRYID') && headers.includes('HANDSHAPE.2.0')) {
    return parseAslLexCsv(rawText, datasetName)
  }

  const idxSentence = headers.findIndex((h) =>
    ['SENTENCE', 'TEXT', 'ENGLISH', 'TRANSLATION', 'TRANSCRIPT'].includes(h)
  )
  const idxGloss = headers.findIndex((h) => ['GLOSS', 'ASL_GLOSS', 'SIGN'].includes(h))
  const idxIlocano = headers.findIndex((h) => ['ILOCANO', 'ILO', 'ILOKANO'].includes(h))
  const idxSentenceId = headers.findIndex((h) => ['SENTENCE_ID', 'ID'].includes(h))
  const idxVideoId = headers.findIndex((h) => ['VIDEO_ID', 'VIDEO_NAME'].includes(h))
  const idxStart = headers.findIndex((h) => h.startsWith('START'))
  const idxEnd = headers.findIndex((h) => h.startsWith('END'))

  const targetIdx = idxSentence !== -1 ? idxSentence : idxGloss !== -1 ? idxGloss : headers.length - 1
  const entries = []

  for (let i = 1; i < lines.length; i++) {
    const cols = parseDelimitedLine(lines[i], delimiter)
    const english = (cols[targetIdx] || '').trim()
    if (!english) continue

    const rawGloss = idxGloss !== -1 && cols[idxGloss] ? cols[idxGloss] : english
    const startSec = idxStart !== -1 ? Number(cols[idxStart]) : null
    const endSec = idxEnd !== -1 ? Number(cols[idxEnd]) : null
    const durationSec =
      Number.isFinite(startSec) && Number.isFinite(endSec) && endSec > startSec
        ? Number((endSec - startSec).toFixed(1))
        : null

    entries.push({
      id: (idxSentenceId !== -1 && cols[idxSentenceId]) || `h2s-${i}`,
      videoId: idxVideoId !== -1 ? cols[idxVideoId] || '' : '',
      aslGloss: rawGloss.toUpperCase().slice(0, 90),
      english,
      ilocanoPreset: idxIlocano !== -1 ? cols[idxIlocano] || '' : '',
      durationSec,
      source: datasetName,
      kind: 'sentence',
    })
  }

  return entries
}

export function parseAslLexPayload(payload, datasetName = 'ASL-LEX 2.0') {
  const list = Array.isArray(payload) ? payload : payload?.entries || []
  return list.map((item, idx) => ({
    ...item,
    id: item.id || `asllex-${idx}`,
    source: datasetName,
    kind: 'word',
  }))
}

export function parseWlaslPayload(payload, datasetName = 'WLASL-2000') {
  const list = Array.isArray(payload) ? payload : payload?.entries || []
  return list
    .map((item, idx) => {
      const gloss = (item.gloss || item.word || item.english || '').trim()
      if (!gloss) return null
      const instancesCount = Array.isArray(item.instances)
        ? item.instances.length
        : Number(item.instances || 0)
      return {
        id: item.id || `wlasl-${idx}`,
        aslGloss: gloss.toUpperCase(),
        english: gloss,
        ilocanoPreset: item.ilocano || '',
        instances: instancesCount,
        signers: item.signers || 0,
        source: datasetName,
        kind: 'word',
      }
    })
    .filter(Boolean)
}

export async function loadOpenSourceDatasets() {
  const [aslLexRes, videoTplRes, how2SignRes, wlaslRes, kaikkiRes, verifiedRes] =
    await Promise.allSettled([
      fetch('/datasets/asl_lex_signdata.json'),
      fetch('/datasets/asl_lex_video_landmarks.json'),
      fetch('/datasets/how2sign_realigned_test.csv'),
      fetch('/datasets/wlasl_2000.json'),
      fetch('/datasets/kaikki_ilocano_lexicon.json'),
      fetch('/datasets/ilocano_verified_corpus.json'),
    ])

  let aslLexEntries = []
  let aslLexMeta = { name: 'ASL-LEX 2.0 (signdata.csv)', count: 0 }
  let videoTemplates = []
  let how2SignEntries = []
  let wlaslEntries = []
  let wlaslMeta = { name: 'WLASL v0.3', count: 0 }
  let lexicon = {}
  let lexiconMeta = { name: 'Kaikki.org Wiktionary (ilo)', mappingCount: 0 }
  let verifiedCorpus = {}
  let verifiedCount = 0

  if (aslLexRes.status === 'fulfilled' && aslLexRes.value.ok) {
    const json = await aslLexRes.value.json()
    aslLexEntries = parseAslLexPayload(json, 'ASL-LEX 2.0')
    aslLexMeta = {
      name: json.name || 'ASL-LEX 2.0 (signdata.csv)',
      sourceFile: json.sourceFile || 'signdata.csv',
      license: json.license || 'ASL-LEX Academic',
      count: aslLexEntries.length,
      videoLinkedCount: json.videoLinkedCount || 0,
    }
  }

  if (videoTplRes.status === 'fulfilled' && videoTplRes.value.ok) {
    const json = await videoTplRes.value.json()
    videoTemplates = json.templates || []
  }

  if (how2SignRes.status === 'fulfilled' && how2SignRes.value.ok) {
    const csvText = await how2SignRes.value.text()
    how2SignEntries = parseHow2SignText(csvText, 'How2Sign')
  }

  if (wlaslRes.status === 'fulfilled' && wlaslRes.value.ok) {
    const json = await wlaslRes.value.json()
    wlaslEntries = parseWlaslPayload(json, 'WLASL-2000')
    wlaslMeta = {
      name: json.name || 'WLASL v0.3',
      license: json.license || 'C-UDA',
      sourceUrl: json.sourceUrl || 'https://github.com/dxli94/WLASL',
      count: wlaslEntries.length,
    }
  }

  if (kaikkiRes.status === 'fulfilled' && kaikkiRes.value.ok) {
    const json = await kaikkiRes.value.json()
    lexicon = json.enToIlo || {}
    lexiconMeta = {
      name: json.name || 'Kaikki.org Wiktionary Ilocano',
      license: json.license || 'CC BY-SA 4.0',
      sourceUrl: json.sourceUrl || 'https://kaikki.org/dictionary/Ilocano/',
      mappingCount: json.mappingCount || Object.keys(lexicon).length,
    }
  }

  if (verifiedRes.status === 'fulfilled' && verifiedRes.value.ok) {
    const json = await verifiedRes.value.json()
    verifiedCorpus = json.entries || {}
    verifiedCount = Object.keys(verifiedCorpus).length
  }

  return {
    aslLexEntries,
    aslLexMeta,
    videoTemplates,
    how2SignEntries,
    wlaslEntries,
    wlaslMeta,
    lexicon,
    lexiconMeta,
    verifiedCorpus,
    verifiedCount,
  }
}

export async function importCustomDatasetFile(file) {
  const text = await file.text()
  const lowerName = file.name.toLowerCase()
  const label = file.name.replace(/\.(csv|tsv|json)$/i, '')

  if (lowerName.endsWith('.json')) {
    const parsed = JSON.parse(text)
    const sample = Array.isArray(parsed) ? parsed[0] : parsed?.entries?.[0]
    const entries = sample?.phonology
      ? parseAslLexPayload(parsed, label)
      : parseWlaslPayload(parsed, label)
    return { name: label, format: 'JSON', entries }
  }

  const entries = parseHow2SignText(text, label)
  return { name: label, format: lowerName.endsWith('.tsv') ? 'TSV' : 'CSV', entries }
}
