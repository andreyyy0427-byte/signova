/**
 * SIGNOVA — Real-Time MediaPipe Handshape Classifier (ASL-LEX 2.0 Phonology Linked)
 *
 * Maps live 21-keypoint MediaPipe hand landmarks (1-handed & 2-handed) directly
 * to ASL-LEX 2.0 (`signdata.csv`) handshapes and sign types. Every matched entry
 * resolves dynamically against the loaded `asl_lex_signdata.json` dataset and
 * Verified Ilocano corpus (< 1 ms offline translation).
 */

export const LIVE_SENSOR_GESTURES = [
  { entryId: 'hello', gloss: 'hello', english: 'Hello', handshape: '5 / closed_b', signType: 'OneHanded', cue: 'Open Palm (5)', hint: 'All 5 fingers spread open' },
  { entryId: 'thank_you', gloss: 'thank you', english: 'Thank you', handshape: 'open_b', signType: 'OneHanded', cue: 'Flat Hand (B)', hint: '4 fingers together, thumb tucked' },
  { entryId: 'I_love_you', gloss: 'i love you', english: 'I love you', handshape: 'ily', signType: 'OneHanded', cue: 'I-Love-You (ILY)', hint: 'Thumb + Index + Pinky up' },
  { entryId: 'yes', gloss: 'yes', english: 'Yes', handshape: 's', signType: 'OneHanded', cue: 'Closed Fist (S)', hint: 'All fingers curled into fist' },
  { entryId: 'no', gloss: 'no', english: 'No', handshape: 'a (down)', signType: 'OneHanded', cue: 'Thumbs Down', hint: 'Thumb clearly pointing down' },
  { entryId: 'fine', gloss: 'fine', english: 'I am fine', handshape: 'a (up)', signType: 'OneHanded', cue: 'Thumbs Up', hint: 'Thumb clearly pointing up' },
  { entryId: 'water', gloss: 'water', english: 'Water', handshape: 'w', signType: 'OneHanded', cue: '3 Fingers (W)', hint: 'Index + Middle + Ring up' },
  { entryId: 'understand', gloss: 'understand', english: 'I understand', handshape: 'f', signType: 'OneHanded', cue: 'OK Sign (F)', hint: 'Thumb & Index circle, 3 up' },
  { entryId: 'you', gloss: 'you', english: 'You', handshape: '1', signType: 'OneHanded', cue: 'Index Up (1)', hint: 'Only Index finger up' },
  { entryId: 'how', gloss: 'how', english: 'How are you?', handshape: 'v', signType: 'OneHanded', cue: 'V / Peace (2)', hint: 'Index + Middle spread in V' },
  { entryId: 'please', gloss: 'please', english: 'Please', handshape: 'l', signType: 'OneHanded', cue: 'L-Shape', hint: 'Thumb + Index wide at 90°' },
  { entryId: 'oh_I_see', gloss: 'oh i see', english: 'Oh I see', handshape: 'y', signType: 'OneHanded', cue: 'Y-Shape (Y)', hint: 'Thumb + Pinky extended out' },
  { entryId: 'book', gloss: 'book', english: 'Book', handshape: 'open_b', signType: 'Symmetrical', cue: '2 Flat Hands', hint: 'Both flat palms (ASL-LEX book)' },
  { entryId: 'work', gloss: 'work', english: 'Work', handshape: 's', signType: 'Asymmetrical', cue: '2 Closed Fists', hint: 'Both fists together (ASL-LEX work)' },
  { entryId: 'help', gloss: 'help', english: 'Please help me', handshape: '5 / a', signType: 'TwoHanded', cue: '2 Open Hands', hint: 'Both open hands up in frame' },
]

const gestureByEntryId = Object.fromEntries(LIVE_SENSOR_GESTURES.map((g) => [g.entryId, g]))

// Live lookup map populated when ASL-LEX `signdata.csv` finishes loading
let aslLexIndex = {}

export function bindAslLexEntries(entries = []) {
  const next = {}
  for (const item of entries) {
    if (item.entryId) {
      next[item.entryId.toLowerCase()] = item
    }
  }
  aslLexIndex = next
}

function makeSignEntry(entryKey) {
  const g = gestureByEntryId[entryKey]
  const realLex = aslLexIndex[entryKey.toLowerCase()]
  return {
    id: realLex?.id || `asllex-live-${entryKey}`,
    entryId: realLex?.entryId || entryKey,
    aslGloss: realLex?.aslGloss || g.gloss.toUpperCase(),
    english: g.english || realLex?.english || g.gloss,
    synonyms: realLex?.synonyms || [],
    phonology: realLex?.phonology || { handshape: g.handshape, signType: g.signType },
    source: realLex ? 'ASL-LEX 2.0 (Live Sensor)' : 'Live Sensor',
    kind: 'word',
  }
}

function dist(a, b, aspect = 1) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y)
}

function angleDeg(a, b, c, aspect = 1) {
  const v1x = (a.x - b.x) * aspect
  const v1y = a.y - b.y
  const v2x = (c.x - b.x) * aspect
  const v2y = c.y - b.y
  const dot = v1x * v2x + v1y * v2y
  const mag1 = Math.hypot(v1x, v1y)
  const mag2 = Math.hypot(v2x, v2y)
  if (mag1 < 1e-6 || mag2 < 1e-6) return 0
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)))
  return (Math.acos(cos) * 180) / Math.PI
}

function vectorAngleDeg(a1, a2, b1, b2, aspect = 1) {
  const v1x = (a2.x - a1.x) * aspect
  const v1y = a2.y - a1.y
  const v2x = (b2.x - b1.x) * aspect
  const v2y = b2.y - b1.y
  const mag1 = Math.hypot(v1x, v1y)
  const mag2 = Math.hypot(v2x, v2y)
  if (mag1 < 1e-6 || mag2 < 1e-6) return 0
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)))
  return (Math.acos(cos) * 180) / Math.PI
}

function isHandInValidZone(lm, palmSize) {
  const wrist = lm[0]
  const midMcp = lm[9]
  if (palmSize < 0.08) return false
  if (wrist.x < 0.03 || wrist.x > 0.97 || wrist.y < 0.03 || wrist.y > 0.98) return false
  if (midMcp.x < 0.03 || midMcp.x > 0.97 || midMcp.y < 0.03 || midMcp.y > 0.97) return false
  return true
}

function analyzeSingleHand(lm, aspect) {
  const wrist = lm[0]
  const palmSize = Math.max(0.04, dist(wrist, lm[9], aspect))

  const evalFinger = (mcpIdx, pipIdx, tipIdx) => {
    const pipAngle = angleDeg(lm[mcpIdx], lm[pipIdx], lm[tipIdx], aspect)
    const tipToWrist = dist(lm[tipIdx], wrist, aspect)
    const pipToWrist = Math.max(0.01, dist(lm[pipIdx], wrist, aspect))
    const ratio = tipToWrist / pipToWrist
    const tipToMcp = dist(lm[tipIdx], lm[mcpIdx], aspect) / palmSize

    const extended = pipAngle > 142 && ratio > 1.18 && tipToMcp > 0.56
    const curled = pipAngle < 118 || ratio < 1.04
    return { extended, curled }
  }

  const index = evalFinger(5, 6, 8)
  const middle = evalFinger(9, 10, 12)
  const ring = evalFinger(13, 14, 16)
  const pinky = evalFinger(17, 18, 20)

  const thumbAngle = angleDeg(lm[2], lm[3], lm[4], aspect)
  const thumbOutRatio =
    dist(lm[4], lm[17], aspect) / Math.max(0.01, dist(lm[2], lm[17], aspect))
  const thumbToIndexMcp = dist(lm[4], lm[5], aspect) / palmSize
  const thumbToIndexPip = dist(lm[4], lm[6], aspect) / palmSize
  const thumbToMiddleMcp = dist(lm[4], lm[9], aspect) / palmSize

  const thumbExtended = thumbOutRatio > 1.2 && thumbToIndexMcp > 0.42 && thumbAngle > 135
  const thumbTuckedAcrossPalm = thumbToMiddleMcp < 0.46 || !thumbExtended

  const thumbUp =
    thumbAngle > 138 &&
    thumbToIndexPip > 0.52 &&
    lm[4].y < lm[2].y - palmSize * 0.34 &&
    lm[4].y < lm[5].y - palmSize * 0.28
  const thumbDown =
    thumbAngle > 138 &&
    thumbToIndexPip > 0.52 &&
    lm[4].y > lm[2].y + palmSize * 0.34 &&
    lm[4].y > lm[17].y + palmSize * 0.22

  const thumbIndexPinch = dist(lm[4], lm[8], aspect) / palmSize
  const thumbIndexAngle = vectorAngleDeg(lm[2], lm[4], lm[5], lm[8], aspect)
  const indexMiddleSpread = dist(lm[8], lm[12], aspect) / palmSize
  const middleRingSpread = dist(lm[12], lm[16], aspect) / palmSize

  const allFourExtended = index.extended && middle.extended && ring.extended && pinky.extended
  const allFourCurled = index.curled && middle.curled && ring.curled && pinky.curled
  const spreadScore = (indexMiddleSpread + middleRingSpread) / 2
  const isFlatB = allFourExtended && thumbTuckedAcrossPalm && spreadScore < 0.29
  const isFistS = allFourCurled && !thumbUp && !thumbDown

  return {
    palmSize,
    valid: isHandInValidZone(lm, palmSize),
    index,
    middle,
    ring,
    pinky,
    thumbExtended,
    thumbTuckedAcrossPalm,
    thumbUp,
    thumbDown,
    thumbIndexPinch,
    thumbIndexAngle,
    indexMiddleSpread,
    middleRingSpread,
    allFourExtended,
    allFourCurled,
    spreadScore,
    isFlatB,
    isFistS,
  }
}

export function classifyHandLandmarks(handsLandmarks, aspect = 16 / 9) {
  if (!handsLandmarks || handsLandmarks.length === 0) return null

  const f = analyzeSingleHand(handsLandmarks[0], aspect)
  if (!f.valid) return null

  // Two-handed ASL-LEX 2.0 phonological matches (`book`, `work`, `help`)
  if (handsLandmarks.length >= 2) {
    const f2 = analyzeSingleHand(handsLandmarks[1], aspect)
    if (f2.valid) {
      const wristDist = dist(handsLandmarks[0][0], handsLandmarks[1][0], aspect)
      const avgPalm = (f.palmSize + f2.palmSize) / 2
      if (wristDist < avgPalm * 5.0) {
        if (f.isFlatB && f2.isFlatB) {
          return { sign: makeSignEntry('book'), confidence: 0.96, gestureCue: '2 Flat Hands · book (open_b)' }
        }
        if (f.isFistS && f2.isFistS) {
          return { sign: makeSignEntry('work'), confidence: 0.96, gestureCue: '2 Fists · work (s)' }
        }
        return { sign: makeSignEntry('help'), confidence: 0.96, gestureCue: '2 Hands · help' }
      }
    }
  }

  // 1. OK Sign (F) -> understand
  if (f.thumbIndexPinch < 0.34 && f.middle.extended && f.ring.extended && f.pinky.extended) {
    return { sign: makeSignEntry('understand'), confidence: 0.96, gestureCue: 'OK Sign (f)' }
  }

  // 2. I-Love-You (ily) -> I_love_you
  if (f.thumbExtended && f.index.extended && f.middle.curled && f.ring.curled && f.pinky.extended) {
    return { sign: makeSignEntry('I_love_you'), confidence: 0.98, gestureCue: 'I-Love-You (ily)' }
  }

  // 3. Y-Shape (y) -> oh_I_see
  if (f.thumbExtended && f.index.curled && f.middle.curled && f.ring.curled && f.pinky.extended) {
    return { sign: makeSignEntry('oh_I_see'), confidence: 0.95, gestureCue: 'Y-Shape (y)' }
  }

  // 4. All 4 main fingers extended -> Flat Hand (open_b -> thank_you) vs Open Palm (5 -> hello)
  if (f.allFourExtended) {
    if (f.isFlatB) {
      return { sign: makeSignEntry('thank_you'), confidence: 0.95, gestureCue: 'Flat Hand (open_b)' }
    }
    if (f.thumbExtended || f.spreadScore >= 0.26) {
      return { sign: makeSignEntry('hello'), confidence: 0.97, gestureCue: 'Open Palm (5)' }
    }
    return null
  }

  // 5. Three fingers "W" (w) -> water
  if (f.index.extended && f.middle.extended && f.ring.extended && f.pinky.curled) {
    return { sign: makeSignEntry('water'), confidence: 0.96, gestureCue: '3 Fingers (w)' }
  }

  // 6. Peace / V -> how
  if (
    f.index.extended &&
    f.middle.extended &&
    f.ring.curled &&
    f.pinky.curled &&
    f.indexMiddleSpread > 0.25
  ) {
    return { sign: makeSignEntry('how'), confidence: 0.95, gestureCue: 'V / Peace (v)' }
  }

  // 7. L-Shape -> please
  if (
    f.thumbExtended &&
    f.index.extended &&
    f.middle.curled &&
    f.ring.curled &&
    f.pinky.curled &&
    f.thumbIndexPinch > 0.72 &&
    f.thumbIndexAngle >= 52 &&
    f.thumbIndexAngle <= 130
  ) {
    return { sign: makeSignEntry('please'), confidence: 0.95, gestureCue: 'L-Shape (l)' }
  }

  // 8. Index Finger Up (1) -> you
  if (!f.thumbExtended && f.index.extended && f.middle.curled && f.ring.curled && f.pinky.curled) {
    return { sign: makeSignEntry('you'), confidence: 0.95, gestureCue: 'Index Up (1)' }
  }

  // 9. All 4 main fingers curled -> Thumbs Up (fine), Thumbs Down (no), or Fist (s -> yes)
  if (f.allFourCurled) {
    if (f.thumbUp) {
      return { sign: makeSignEntry('fine'), confidence: 0.96, gestureCue: 'Thumbs Up (a)' }
    }
    if (f.thumbDown) {
      return { sign: makeSignEntry('no'), confidence: 0.95, gestureCue: 'Thumbs Down' }
    }
    return { sign: makeSignEntry('yes'), confidence: 0.95, gestureCue: 'Closed Fist (s)' }
  }

  return null
}
