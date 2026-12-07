# SIGNOVA — Project Handoff & Architecture Summary

> Attach this file in a new Antigravity chat on another device (`@PROJECT_HANDOFF.md`) to continue seamlessly from where we left off.

---

## 1. Thesis Project Overview

- **Title:** **SIGNOVA** — American Sign Language (ASL) to Ilocano Speech & Text Translator
- **Target Deployment Hardware (Phase 2):**
  - Raspberry Pi 4B
  - Raspberry Pi Camera Module 3 (captures ASL silently in the background)
  - IPS DSI Touchscreen compatible with Raspberry Pi (`800×480` or `1024×600` landscape)
- **Final GUI Design Requirement:**
  - **No video feed of the signer is displayed on screen.** The camera + MediaPipe hand tracker run silently in the background (`CameraSensor.vue`) so **100% of the GUI** is dedicated to the translated **Ilocano text and speech output**.

---

## 2. Integrated Datasets (`public/datasets/` & `data/`)

All datasets are loaded dynamically at runtime (zero hard-coded dictionary arrays in Vue components):

1. **ASL-LEX 2.0 (`data/raw/signdata.csv` → `public/datasets/asl_lex_signdata.json`)** — **2,723** official ASL signs with frequency ratings, lexical class, SignBank synonyms, full linguistic phonology (`Handshape.2.0`, `SelectedFingers.2.0`, `Flexion.2.0`, `SignType.2.0`, `Movement.2.0`, `MajorLocation.2.0`), and links to the 86 local `.webm` videos.
2. **ASL-LEX 86 Real Video Clips & Extracted MediaPipe Landmark Sequences:**
   - **86 `.webm` videos** staged in `public/datasets/asl_examples/`
   - **Browser sequence templates:** `public/datasets/asl_lex_video_landmarks.json` (12-frame wrist/palm-normalized 21-keypoint sequences extracted via `scripts/extract_video_landmarks.py`)
   - **Phase 2 ML training array:** `data/landmarks/asl_lex_86_sequences.npz` (NumPy sequences ready for TFLite / PyTorch training)
3. **How2Sign (`public/datasets/how2sign_realigned_test.csv`)** — **2,357** real continuous ASL sentences (`aipieces/How2Sign`, CC BY-NC 4.0).
4. **WLASL v0.3 (`public/datasets/wlasl_2000.json`)** — **2,000** official word-level ASL glosses (`dxli94/WLASL`, C-UDA).
5. **Verified Ilocano Core Corpus (`public/datasets/ilocano_verified_corpus.json`)** — **270+** natural, high-accuracy Ilocano entries covering **100/100** top-frequency ASL-LEX signs and all **86/86** `.webm` video signs (`< 1 ms` offline).
6. **Kaikki / Wiktionary Ilocano (`public/datasets/kaikki_ilocano_lexicon.json`)** — **2,088** offline English → Ilocano entries with IPA pronunciations (`1,300+` combined offline hits across ASL-LEX 2.0).

---

## 3. Real-Time Browser Simulation Architecture

- **[CameraSensor.vue](src/components/CameraSensor.vue)**: Invisible background webcam + MediaPipe `HandLandmarker` combining:
  - Fast ASL-LEX phonological handshape recognition (15 core 1-handed & 2-handed signs, `350 ms` hold window)
  - Rolling 16-frame dynamic sequence matching (`src/services/sequenceMatcher.js`) against all 86 real `.webm` landmark templates
- **[videoInferenceService.js](src/services/videoInferenceService.js)**: Feeds any of the 86 real `.webm` clips silently through MediaPipe `HandLandmarker` + `sequenceMatcher` on demand (`Run Video AI` / `Random Video AI`) without showing video on the Translate screen.
- **[TranslationPanel.vue](src/components/TranslationPanel.vue)**: 100% full-width video-free Ilocano display with auto-scaling typography, `< 1 ms` Verified Ilocano vs Draft MT badges, IPA pronunciation, Sentence Buffer chips, and oversized DSI touch controls.
- **[DatasetView.vue](src/components/DatasetView.vue)**: Searchable explorer across all **7,080+ open-source ASL entries** (`ASL-LEX 2.0`, `How2Sign`, `WLASL-2000`, plus in-app CSV/TSV/JSON importer).

---

## 4. Recommended Backend Framework (Phase 2 on Raspberry Pi 4B)

- **FastAPI (Python) + Uvicorn** running `picamera2`, MediaPipe Hands + Pose, a trained **TFLite INT8/FP16 1D-CNN + BiGRU** sequence model (for 95–98% real-time accuracy on scoped 50–150 core signs), **Meta NLLB-200 (`ilo_Latn`, INT8 CTranslate2)** for accurate offline sentence translation, and offline **Piper TTS** for Ilocano speech.

---

## 5. Running on Any Device

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in Chrome or Edge.
