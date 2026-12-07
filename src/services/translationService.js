/**
 * SIGNOVA — Translation Pipeline Service Abstraction (Simulation Adapter)
 *
 * Streams simulated ASL recognition events sourced dynamically from loaded
 * open-source datasets (How2Sign / WLASL-2000 / custom imported files).
 *
 * Phase 2 (Raspberry Pi 4B + FastAPI): swap this adapter for a WebSocket client
 * listening to `ws://<rpi-ip>:8000/ws/translate` without modifying any Vue UI.
 */

export class SimulationTranslationService {
  constructor() {
    this.listeners = new Set()
    this.activeConfirmTimer = null
    this.confirmInterval = null
    this.autoDemoTimer = null
    this.telemetryTimer = null
    this.isAutoDemoRunning = false
    this.baseLatencyMs = 42
  }

  subscribe(callback) {
    this.listeners.add(callback)
    return () => this.listeners.delete(callback)
  }

  emit(event) {
    this.listeners.forEach((cb) => cb(event))
  }

  setSimulatedLatency(ms) {
    this.baseLatencyMs = ms
  }

  startTelemetry() {
    this.stopTelemetry()
    this.telemetryTimer = setInterval(() => {
      const jitterFps = Math.round(28 + Math.random() * 3)
      const jitterLatency = Math.max(
        15,
        Math.round(this.baseLatencyMs + (Math.random() * 12 - 6))
      )
      this.emit({
        type: 'telemetry',
        fps: jitterFps,
        latencyMs: jitterLatency,
      })
    }, 1000)
  }

  stopTelemetry() {
    if (this.telemetryTimer) {
      clearInterval(this.telemetryTimer)
      this.telemetryTimer = null
    }
  }

  cancelPendingConfirmation() {
    if (this.confirmInterval) {
      clearInterval(this.confirmInterval)
      this.confirmInterval = null
    }
    if (this.activeConfirmTimer) {
      clearTimeout(this.activeConfirmTimer)
      this.activeConfirmTimer = null
    }
  }

  simulateSignDetection(entry, { holdDurationMs = 650, confidenceOverride = null } = {}) {
    this.cancelPendingConfirmation()

    const confidence =
      confidenceOverride !== null
        ? confidenceOverride
        : Number((0.9 + Math.random() * 0.08).toFixed(2))

    const startTime = Date.now()
    const totalMs = Math.max(200, holdDurationMs)

    this.emit({
      type: 'hand_tracking',
      handDetected: true,
      candidateSign: entry,
      confidence,
      holdProgress: 0,
    })

    this.confirmInterval = setInterval(() => {
      const elapsed = Date.now() - startTime
      const progress = Math.min(1, elapsed / totalMs)
      this.emit({
        type: 'hold_progress',
        holdProgress: progress,
        candidateSign: entry,
        confidence,
      })
    }, 45)

    this.activeConfirmTimer = setTimeout(() => {
      this.cancelPendingConfirmation()
      this.emit({
        type: 'sign_recognized',
        entry,
        confidence,
        latencyMs: Math.round(this.baseLatencyMs + Math.random() * 12),
        timestamp: new Date().toISOString(),
      })
    }, totalMs)
  }

  simulateNoHand() {
    this.cancelPendingConfirmation()
    this.emit({
      type: 'hand_lost',
      handDetected: false,
    })
  }

  startAutoDemo(pickNextEntry, getHoldDuration) {
    this.stopAutoDemo()
    this.isAutoDemoRunning = true

    const runNext = () => {
      if (!this.isAutoDemoRunning) return
      const entry = typeof pickNextEntry === 'function' ? pickNextEntry() : null
      if (!entry) {
        this.stopAutoDemo()
        return
      }
      const holdMs = typeof getHoldDuration === 'function' ? getHoldDuration() : 650
      this.simulateSignDetection(entry, { holdDurationMs: holdMs })
      this.autoDemoTimer = setTimeout(runNext, holdMs + 4200)
    }

    runNext()
  }

  stopAutoDemo() {
    this.isAutoDemoRunning = false
    if (this.autoDemoTimer) {
      clearTimeout(this.autoDemoTimer)
      this.autoDemoTimer = null
    }
    this.cancelPendingConfirmation()
  }
}

export const translationService = new SimulationTranslationService()
