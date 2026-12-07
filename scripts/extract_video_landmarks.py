"""
SIGNOVA — Real MediaPipe Landmark Sequence Extractor (ASL-LEX .webm Videos)
---------------------------------------------------------------------------
Processes all 86 `.webm` sign video clips in `public/datasets/asl_examples/`
using MediaPipe `HandLandmarker` (`public/mediapipe/hand_landmarker.task`)
and OpenCV (`cv2`), extracting compact, wrist-and-palm-normalized dynamic
hand-landmark templates into:

  1. `public/datasets/asl_lex_video_landmarks.json` (used live by the browser
     real-time sequence matcher for dynamic sign recognition)
  2. `data/landmarks/asl_lex_86_sequences.npz` (ready-to-train NumPy sequences
     for Phase 2 TFLite / PyTorch 1D-CNN+BiGRU training on Raspberry Pi 4B)
"""

import json
import re
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = ROOT / "public" / "datasets" / "asl_examples"
MODEL_PATH = ROOT / "public" / "mediapipe" / "hand_landmarker.task"
ASL_LEX_JSON = ROOT / "public" / "datasets" / "asl_lex_signdata.json"
OUT_JSON = ROOT / "public" / "datasets" / "asl_lex_video_landmarks.json"
OUT_NPZ_DIR = ROOT / "data" / "landmarks"
OUT_NPZ_DIR.mkdir(parents=True, exist_ok=True)

SEQ_LEN = 12  # 12 uniformly resampled keyframes per sign (fast real-time DTW/cosine matching)


def normalize_hand(landmarks, aspect=1.0):
    """
    Converts 21 MediaPipe hand landmarks into a translation- and scale-invariant
    63-dim vector relative to wrist (0) and palm length dist(0, 9), plus
    hand centroid (cx, cy) so trajectory/motion is preserved.
    """
    pts = np.array([[lm.x * aspect, lm.y, lm.z * aspect] for lm in landmarks], dtype=np.float32)
    wrist = pts[0].copy()
    palm = float(np.linalg.norm(pts[9, :2] - wrist[:2]))
    scale = max(palm, 0.04)
    rel = (pts - wrist) / scale
    # Keep 2D (x, y) normalized joints = 42 dims (more consistent across webcam depth differences)
    vec = np.round(rel[:, :2].flatten(), 4)
    cx = round(float(landmarks[9].x), 4)
    cy = round(float(landmarks[9].y), 4)
    return vec, (cx, cy)


def resample_sequence(frames_list, target_len=SEQ_LEN):
    """Uniformly resamples active signing frames to exactly `target_len` keyframes."""
    n = len(frames_list)
    if n == 0:
        return None
    idxs = np.linspace(0, n - 1, target_len)
    sampled = []
    for idx in idxs:
        lo = int(np.floor(idx))
        hi = min(n - 1, int(np.ceil(idx)))
        alpha = float(idx - lo)
        v = (1.0 - alpha) * frames_list[lo]["vec"] + alpha * frames_list[hi]["vec"]
        cx = (1.0 - alpha) * frames_list[lo]["c"][0] + alpha * frames_list[hi]["c"][0]
        cy = (1.0 - alpha) * frames_list[lo]["c"][1] + alpha * frames_list[hi]["c"][1]
        sampled.append({"vec": v, "c": (cx, cy)})

    # Compute relative trajectory delta (motion vector across the sign)
    start_c = sampled[0]["c"]
    motion = []
    pose_seq = []
    for s in sampled:
        pose_seq.append([round(float(x), 3) for x in s["vec"]])
        motion.append([round(float(s["c"][0] - start_c[0]), 3), round(float(s["c"][1] - start_c[1]), 3)])
    return pose_seq, motion


def clean_stem(stem: str) -> str:
    return re.sub(r"_\d+$", "", stem).replace("_", " ").strip().lower()


def main():
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Missing model: {MODEL_PATH}")

    asl_lex = json.loads(ASL_LEX_JSON.read_text(encoding="utf-8"))["entries"]
    lex_by_entry = {e["entryId"].lower(): e for e in asl_lex}
    lex_by_clean = {}
    for e in asl_lex:
        k = clean_stem(e["entryId"])
        if k not in lex_by_clean:
            lex_by_clean[k] = e

    base_options = mp_python.BaseOptions(model_asset_path=str(MODEL_PATH))
    options = mp_vision.HandLandmarkerOptions(
        base_options=base_options,
        running_mode=mp_vision.RunningMode.IMAGE,
        num_hands=2,
        min_hand_detection_confidence=0.45,
        min_hand_presence_confidence=0.45,
    )

    videos = sorted(VIDEO_DIR.glob("*.webm"))
    print(f"Extracting MediaPipe hand landmark sequences from {len(videos)} ASL-LEX .webm videos...")

    templates = []
    npz_X = []
    npz_labels = []

    with mp_vision.HandLandmarker.create_from_options(options) as detector:
        for vid_idx, vid_path in enumerate(videos, start=1):
            stem = vid_path.stem
            lex_entry = lex_by_entry.get(stem.lower()) or lex_by_clean.get(clean_stem(stem))

            cap = cv2.VideoCapture(str(vid_path))
            fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            # Sample every 2nd frame for fast, clean extraction
            step = 2 if total_frames > 36 else 1

            active_frames = []
            two_hand_frames = 0
            frame_i = 0

            while True:
                ok, bgr = cap.read()
                if not ok:
                    break
                if frame_i % step != 0:
                    frame_i += 1
                    continue

                h, w = bgr.shape[:2]
                aspect = w / max(1, h)
                rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
                mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                res = detector.detect(mp_img)

                if res.hand_landmarks:
                    if len(res.hand_landmarks) >= 2:
                        two_hand_frames += 1
                    # Pick dominant hand (right hand if labeled, otherwise largest palm)
                    best_hand = res.hand_landmarks[0]
                    if len(res.hand_landmarks) >= 2:
                        # Prefer higher-visibility / dominant signing hand (usually signer's right)
                        best_hand = max(
                            res.hand_landmarks,
                            key=lambda lms: float(
                                np.linalg.norm([lms[9].x - lms[0].x, lms[9].y - lms[0].y])
                            ),
                        )
                    vec, centroid = normalize_hand(best_hand, aspect)
                    active_frames.append({"vec": vec, "c": centroid})

                frame_i += 1

            cap.release()

            if len(active_frames) < 3:
                print(f"  [WARN] {vid_path.name}: only {len(active_frames)} hand frames detected")
                continue

            # Trim quiet first/last 10% transition frames (hands rising/lowering)
            trim = max(0, int(len(active_frames) * 0.1))
            core = active_frames[trim : len(active_frames) - trim] if len(active_frames) > 8 else active_frames

            pose_seq, motion = resample_sequence(core, SEQ_LEN)
            two_handed = two_hand_frames >= max(2, len(active_frames) * 0.35)

            english = lex_entry["english"] if lex_entry else clean_stem(stem)
            entry_id = lex_entry["entryId"] if lex_entry else stem.lower()
            asl_gloss = lex_entry["aslGloss"] if lex_entry else clean_stem(stem).upper()

            templates.append(
                {
                    "id": lex_entry["id"] if lex_entry else f"aslvid-{vid_idx}",
                    "entryId": entry_id,
                    "aslGloss": asl_gloss,
                    "english": english,
                    "synonyms": lex_entry.get("synonyms", []) if lex_entry else [],
                    "videoFile": f"/datasets/asl_examples/{vid_path.name}",
                    "twoHanded": bool(two_handed),
                    "activeFrames": len(active_frames),
                    "durationSec": round(total_frames / max(1.0, fps), 2),
                    "handshape": (lex_entry.get("phonology") or {}).get("handshape", "") if lex_entry else "",
                    "seq": pose_seq,
                    "motion": motion,
                }
            )
            npz_X.append(np.array(pose_seq, dtype=np.float32))
            npz_labels.append(entry_id)

            if vid_idx % 20 == 0 or vid_idx == len(videos):
                print(f"  Processed {vid_idx}/{len(videos)} videos ({len(templates)} extracted)")

    payload = {
        "name": "ASL-LEX 86 Real Video Landmark Sequences",
        "seqLen": SEQ_LEN,
        "featureDim": 42,
        "count": len(templates),
        "templates": templates,
    }
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    np.savez_compressed(
        OUT_NPZ_DIR / "asl_lex_86_sequences.npz",
        X=np.array(npz_X, dtype=np.float32),
        labels=np.array(npz_labels),
    )
    print(f"Saved {OUT_JSON.name}: {len(templates)} templates ({OUT_JSON.stat().st_size:,} bytes)")
    print(f"Saved data/landmarks/asl_lex_86_sequences.npz: shape={np.array(npz_X).shape}")


if __name__ == "__main__":
    main()
