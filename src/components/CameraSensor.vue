<script setup>
/**
 * SIGNOVA — Headless Background Camera & MediaPipe Hand Sensor
 *
 * Captures frames silently from the laptop webcam (simulating Raspberry Pi
 * Camera Module 3) and runs MediaPipe HandLandmarker in the background without
 * rendering any video preview of the signer in the GUI.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { classifyHandLandmarks } from '../services/aslClassifier'
import { handTrackerService } from '../services/handTrackerService'
import { sequenceMatcher } from '../services/sequenceMatcher'
import { useSignovaStore } from '../stores/signovaStore'

const store = useSignovaStore()
const hiddenVideoEl = ref(null)

let mediaStream = null
let animFrameId = null
let lastVideoTime = -1
let lastDetectTimestamp = 0
let voteBuffer = []
let motionBuffer = [] // rolling dynamic sequence buffer for 86 ASL-LEX video templates
let motionTwoHandCount = 0
let holdingSignId = null
let holdStartMs = 0
let lockedSignId = null
let lastHandSeenMs = 0
let frameTimestamps = []
let smoothedLatencyMs = 0
let lastStoreSyncMs = 0

async function initHandTracker() {
  if (store.trackerStatus === 'ready' || store.trackerStatus === 'loading') return
  store.trackerStatus = 'loading'
  store.trackerError = null
  try {
    await handTrackerService.init()
    store.trackerStatus = 'ready'
    store.trackerDelegate = handTrackerService.delegate
  } catch (err) {
    store.trackerStatus = 'error'
    store.trackerError = err?.message || 'Failed to initialize MediaPipe HandLandmarker.'
  }
}

async function startSensor() {
  stopSensor()
  store.cameraError = null
  initHandTracker()

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    store.cameraError = 'Camera sensor unavailable — use Dataset or Simulation Deck.'
    store.webcamActive = false
    return
  }

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: 'user',
      },
      audio: false,
    })

    if (hiddenVideoEl.value) {
      hiddenVideoEl.value.srcObject = mediaStream
      await hiddenVideoEl.value.play()
    }
    store.webcamActive = true
  } catch (err) {
    store.cameraError =
      err?.name === 'NotAllowedError'
        ? 'Camera permission declined — use How2Sign / WLASL dataset triggers.'
        : 'No camera detected — use How2Sign / WLASL dataset triggers.'
    store.webcamActive = false
  }
}

function stopSensor() {
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop())
    mediaStream = null
  }
  if (hiddenVideoEl.value) {
    hiddenVideoEl.value.srcObject = null
  }
  voteBuffer = []
  holdingSignId = null
  lockedSignId = null
  store.webcamActive = false
}

function tickSensor() {
  const now = performance.now()
  const video = hiddenVideoEl.value

  if (
    store.sensorEnabled &&
    store.webcamActive &&
    store.isDetectionActive &&
    !store.isRunningVideoAi &&
    store.trackerStatus === 'ready' &&
    video &&
    video.readyState >= 2 &&
    video.videoWidth > 0 &&
    video.currentTime !== lastVideoTime
  ) {
    lastVideoTime = video.currentTime
    const detectTs = Math.max(lastDetectTimestamp + 1, Math.round(now))
    lastDetectTimestamp = detectTs

    const t0 = performance.now()
    let result = null
    try {
      result = handTrackerService.detectForVideo(video, detectTs)
    } catch {
      result = null
    }
    const infMs = performance.now() - t0
    smoothedLatencyMs = smoothedLatencyMs === 0 ? infMs : smoothedLatencyMs * 0.8 + infMs * 0.2

    frameTimestamps.push(now)
    while (frameTimestamps.length > 0 && now - frameTimestamps[0] > 1000) {
      frameTimestamps.shift()
    }
    const currentFps = frameTimestamps.length
    const hands = result?.landmarks || []

    if (hands.length > 0) {
      lastHandSeenMs = now
      const aspect = video.videoWidth / Math.max(1, video.videoHeight)

      // Append dominant hand to rolling 16-frame dynamic motion sequence buffer
      let domHand = hands[0]
      if (hands.length >= 2) {
        motionTwoHandCount += 1
        const pLen = (lm) => Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y)
        domHand = pLen(hands[1]) > pLen(hands[0]) ? hands[1] : hands[0]
      }
      motionBuffer.push(domHand)
      if (motionBuffer.length > 16) {
        motionBuffer.shift()
        motionTwoHandCount = Math.max(0, motionTwoHandCount - (hands.length >= 2 ? 0 : 1))
      }

      // 1. Fast core ASL-LEX phonological handshape classifier
      let rawMatch = classifyHandLandmarks(hands, aspect)

      // 2. Fallback dynamic sequence matcher against all 86 real ASL-LEX .webm landmark templates
      if (!rawMatch && motionBuffer.length >= 10 && sequenceMatcher.getCount() > 0) {
        const seqHit = sequenceMatcher.matchSequence(motionBuffer, {
          twoHanded: hands.length >= 2,
          aspect,
          minScore: 0.92,
        })
        if (seqHit && seqHit.margin >= 0.012) {
          rawMatch = {
            sign: seqHit.entry,
            confidence: seqHit.confidence,
            gestureCue: `Video Sequence · ${seqHit.entry.aslGloss}`,
          }
        }
      }

      voteBuffer.push(rawMatch ? { id: rawMatch.sign.id, match: rawMatch } : null)
      if (voteBuffer.length > 4) voteBuffer.shift()

      let bestId = null
      let bestCount = 0
      let bestMatch = null
      const counts = {}
      for (const item of voteBuffer) {
        if (!item) continue
        counts[item.id] = (counts[item.id] || 0) + 1
        if (counts[item.id] >= bestCount) {
          bestCount = counts[item.id]
          bestId = item.id
          bestMatch = item.match
        }
      }

      if (bestId && bestCount >= 3 && bestMatch) {
        const sign = bestMatch.sign

        if (lockedSignId === sign.id) {
          if (now - lastStoreSyncMs > 80) {
            lastStoreSyncMs = now
            store.updateLiveTrackingState({
              handsCount: hands.length,
              candidate: null,
              gestureCue: `${bestMatch.gestureCue} · Confirmed`,
              progress: 1,
              measuredFps: currentFps,
              measuredLatency: Math.round(smoothedLatencyMs),
            })
          }
        } else {
          if (holdingSignId !== sign.id) {
            holdingSignId = sign.id
            holdStartMs = now
            lockedSignId = null
          }

          const holdDuration = Math.max(200, store.settings.holdDurationMs)
          const progress = Math.min(1, (now - holdStartMs) / holdDuration)

          if (progress >= 1) {
            lockedSignId = sign.id
            holdingSignId = null
            store.confirmLiveSign({
              sign,
              confidence: bestMatch.confidence,
              latencyMs: Math.round(smoothedLatencyMs),
            })
            store.updateLiveTrackingState({
              handsCount: hands.length,
              candidate: null,
              gestureCue: `${bestMatch.gestureCue} · Confirmed`,
              progress: 1,
              measuredFps: currentFps,
              measuredLatency: Math.round(smoothedLatencyMs),
            })
          } else if (now - lastStoreSyncMs > 50) {
            lastStoreSyncMs = now
            store.updateLiveTrackingState({
              handsCount: hands.length,
              candidate: sign,
              gestureCue: bestMatch.gestureCue,
              progress,
              measuredFps: currentFps,
              measuredLatency: Math.round(smoothedLatencyMs),
            })
          }
        }
      } else {
        holdingSignId = null
        if (now - lastStoreSyncMs > 90) {
          lastStoreSyncMs = now
          store.updateLiveTrackingState({
            handsCount: hands.length,
            candidate: null,
            gestureCue: 'Hand detected — hold sign steady',
            progress: 0,
            measuredFps: currentFps,
            measuredLatency: Math.round(smoothedLatencyMs),
          })
        }
      }
    } else if (now - lastHandSeenMs > 350) {
      voteBuffer = []
      motionBuffer = []
      motionTwoHandCount = 0
      holdingSignId = null
      lockedSignId = null
      if (now - lastStoreSyncMs > 120) {
        lastStoreSyncMs = now
        store.updateLiveTrackingState({
          handsCount: 0,
          candidate: null,
          gestureCue: '',
          progress: 0,
          measuredFps: currentFps,
          measuredLatency: Math.round(smoothedLatencyMs),
        })
      }
    }
  }

  animFrameId = requestAnimationFrame(tickSensor)
}

watch(
  () => store.sensorEnabled,
  (enabled) => {
    if (enabled) startSensor()
    else stopSensor()
  }
)

onMounted(() => {
  if (store.sensorEnabled) {
    startSensor()
  }
  animFrameId = requestAnimationFrame(tickSensor)
})

onBeforeUnmount(() => {
  stopSensor()
  if (animFrameId) cancelAnimationFrame(animFrameId)
})
</script>

<template>
  <!-- Off-screen hidden video element: keeps browser decoding frames at 30 FPS for MediaPipe without showing any video in the GUI -->
  <video
    ref="hiddenVideoEl"
    autoplay
    playsinline
    muted
    aria-hidden="true"
    tabindex="-1"
    class="fixed -left-[9999px] -top-[9999px] w-1 h-1 opacity-0 pointer-events-none"
  />
</template>
