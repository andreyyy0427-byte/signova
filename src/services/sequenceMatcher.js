/**
 * SIGNOVA — Real-Time MediaPipe Landmark Sequence Matcher (86 ASL-LEX .webm Templates)
 *
 * Matches a stream of live 21-keypoint MediaPipe hand landmarks (from either the
 * silent background laptop webcam OR a real ASL-LEX `.webm` video played silently
 * through MediaPipe) against the 86 normalized 12-frame landmark templates extracted
 * from `public/datasets/asl_examples/*.webm`.
 *
 * Supports both left-handed and right-handed signers by evaluating both direct
 * and horizontally mirrored normalized hand coordinates.
 */

const SEQ_LEN = 12

function normalizeHandFrame(landmarks, aspect = 1, mirrorX = false) {
  const wristX = (mirrorX ? 1 - landmarks[0].x : landmarks[0].x) * aspect
  const wristY = landmarks[0].y
  const midX = (mirrorX ? 1 - landmarks[9].x : landmarks[9].x) * aspect
  const midY = landmarks[9].y
  const palm = Math.max(0.04, Math.hypot(midX - wristX, midY - wristY))

  const vec = new Float32Array(42)
  for (let i = 0; i < 21; i++) {
    const px = (mirrorX ? 1 - landmarks[i].x : landmarks[i].x) * aspect
    const py = landmarks[i].y
    vec[i * 2] = (px - wristX) / palm
    vec[i * 2 + 1] = (py - wristY) / palm
  }
  return {
    vec,
    cx: mirrorX ? 1 - landmarks[9].x : landmarks[9].x,
    cy: landmarks[9].y,
  }
}

function resampleFrames(frames, targetLen = SEQ_LEN) {
  const n = frames.length
  if (n < 3) return null
  const out = []
  for (let k = 0; k < targetLen; k++) {
    const pos = (k * (n - 1)) / Math.max(1, targetLen - 1)
    const lo = Math.floor(pos)
    const hi = Math.min(n - 1, Math.ceil(pos))
    const alpha = pos - lo
    const v = new Float32Array(42)
    for (let j = 0; j < 42; j++) {
      v[j] = (1 - alpha) * frames[lo].vec[j] + alpha * frames[hi].vec[j]
    }
    out.push({
      vec: v,
      cx: (1 - alpha) * frames[lo].cx + alpha * frames[hi].cx,
      cy: (1 - alpha) * frames[lo].cy + alpha * frames[hi].cy,
    })
  }
  return out
}

function cosineSim(a, b) {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb)
  return denom > 1e-6 ? dot / denom : 0
}

class SequenceMatcher {
  constructor() {
    this.templates = []
  }

  setTemplates(templates = []) {
    this.templates = templates.map((t) => ({
      ...t,
      seqTyped: (t.seq || []).map((row) => Float32Array.from(row)),
    }))
  }

  getCount() {
    return this.templates.length
  }

  getTemplates() {
    return this.templates
  }

  /**
   * Computes sequence similarity (0..1) between a captured hand landmark sequence
   * and all 86 extracted ASL-LEX `.webm` templates.
   */
  matchSequence(rawFrames, { twoHanded = false, aspect = 16 / 9, minScore = 0.87 } = {}) {
    if (this.templates.length === 0 || !rawFrames || rawFrames.length < 5) {
      return null
    }

    // Evaluate both direct & horizontally mirrored coordinates (supports left/right signers & mirrored webcams)
    const directNorm = resampleFrames(
      rawFrames.map((lm) => normalizeHandFrame(lm, aspect, false)),
      SEQ_LEN
    )
    const mirrorNorm = resampleFrames(
      rawFrames.map((lm) => normalizeHandFrame(lm, aspect, true)),
      SEQ_LEN
    )
    if (!directNorm || !mirrorNorm) return null

    const scoreCandidate = (normSeq, tpl) => {
      if (tpl.seqTyped.length !== SEQ_LEN) return 0
      let poseSum = 0
      for (let i = 0; i < SEQ_LEN; i++) {
        poseSum += cosineSim(normSeq[i].vec, tpl.seqTyped[i])
      }
      const poseScore = poseSum / SEQ_LEN

      // Compare overall trajectory direction (start -> end displacement)
      const dxLive = normSeq[SEQ_LEN - 1].cx - normSeq[0].cx
      const dyLive = normSeq[SEQ_LEN - 1].cy - normSeq[0].cy
      const liveMag = Math.hypot(dxLive, dyLive)

      const tplMotion = tpl.motion || []
      const lastM = tplMotion[tplMotion.length - 1] || [0, 0]
      const tplMag = Math.hypot(lastM[0], lastM[1])

      let motionBonus = 0
      if (liveMag > 0.04 && tplMag > 0.04) {
        const dirSim = (dxLive * lastM[0] + dyLive * lastM[1]) / (liveMag * tplMag)
        motionBonus = dirSim * 0.04
      }

      // Small handedness count alignment bonus/penalty
      const handPenalty = tpl.twoHanded === twoHanded ? 0.025 : -0.055
      return poseScore + motionBonus + handPenalty
    }

    let bestTpl = null
    let bestScore = -1
    let secondScore = -1

    for (const tpl of this.templates) {
      const s1 = scoreCandidate(directNorm, tpl)
      const s2 = scoreCandidate(mirrorNorm, tpl)
      const s = Math.max(s1, s2)
      if (s > bestScore) {
        secondScore = bestScore
        bestScore = s
        bestTpl = tpl
      } else if (s > secondScore) {
        secondScore = s
      }
    }

    if (!bestTpl || bestScore < minScore) {
      return null
    }

    const confidence = Number(Math.min(0.99, Math.max(0.75, bestScore)).toFixed(2))
    return {
      template: bestTpl,
      score: bestScore,
      margin: bestScore - secondScore,
      confidence,
      entry: {
        id: bestTpl.id,
        entryId: bestTpl.entryId,
        aslGloss: bestTpl.aslGloss,
        english: bestTpl.english,
        synonyms: bestTpl.synonyms || [],
        videoFile: bestTpl.videoFile,
        hasVideo: true,
        source: 'ASL-LEX Video Landmarks (86)',
        kind: 'word',
      },
    }
  }
}

export const sequenceMatcher = new SequenceMatcher()
