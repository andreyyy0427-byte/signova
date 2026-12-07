# SIGNOVA — ASL to Ilocano Speech & Text Translator GUI (Simulation)

A touch-first, **video-free Vue 3 + Tailwind CSS v4 + Pinia** graphical user interface for the **SIGNOVA** thesis project: translating **American Sign Language (ASL)** into **Ilocano speech and text** on a Raspberry Pi 4B, Raspberry Pi Camera Module 3, and IPS DSI Touchscreen.

> **Current Phase: Laptop Simulation Only**
> The camera and MediaPipe hand sensor run silently in the background with **no video preview of the signer** on screen — 100% of the GUI is dedicated to the translated Ilocano text and speech output.

---

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in Chrome or Edge.

---

## Open-Source Datasets Loaded Dynamically (`public/datasets/`)

- **How2Sign (`how2sign_realigned_test.csv`)**: **2,357** real continuous ASL sentences (`aipieces/How2Sign`, CC BY-NC 4.0)
- **WLASL v0.3 (`wlasl_2000.json`)**: **2,000** official word-level ASL glosses (`dxli94/WLASL`, C-UDA)
- **Kaikki / Wiktionary Ilocano (`kaikki_ilocano_lexicon.json`)**: **2,088** offline English → Ilocano entries with IPA pronunciations (`kaikki.org`, CC BY-SA 4.0)
- **Dynamic Full-Sentence Translator**: Hybrid offline Kaikki lexicon + live open MyMemory (`en → ilo`) API with `localStorage` caching and offline token fallback
- **In-App CSV/TSV/JSON Importer**: Load larger How2Sign splits (e.g., `how2sign_realigned_train.csv`), raw `WLASL_v0.3.json`, or custom ASL datasets right inside the **ASL Dataset** tab

---

## Key GUI Features

- **Pure Ilocano Translation Display (Zero Signer Video)**: Full-width, auto-scaling Ilocano typography, optional IPA pronunciation, optional English/ASL reference subtitle (off by default), animated audio waveform, and oversized touchscreen buttons (`Speak Ilocano / Stop`, `Undo`, `Clear`).
- **Silent Background Hand Sensor**: Uses `@mediapipe/tasks-vision` locally (`public/mediapipe/`) on an invisible off-screen video element so the GUI stays distraction-free while still responding to live signs.
- **IPS DSI Touchscreen Viewport Previews**: Preview `Full Laptop`, `7" IPS DSI (1024×600)`, and `5"/7" DSI (800×480)` frames from the Laptop Simulation Control Deck.
- **Accessibility & History Logging**: Dark Anti-Glare, Light Daylight, and High-Contrast themes + timestamped History with speech replay and CSV/JSON export.
