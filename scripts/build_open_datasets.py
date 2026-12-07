"""
SIGNOVA Open-Source Dataset Compiler
------------------------------------
Compiles downloaded open-source ASL and Ilocano datasets into compact,
runtime-loadable browser assets under `public/datasets/`:

1. ASL-LEX 2.0 (`data/raw/signdata.csv`) -> `public/datasets/asl_lex_signdata.json`
   Full 2,723-sign ASL-LEX database with frequency, lexical class, translations,
   and phonological handshape/location/movement annotations.

2. WLASL v0.3 (`dxli94/WLASL`) -> `public/datasets/wlasl_2000.json`
   Full 2,000-word open-source ASL dictionary (built if raw JSON present).

3. Kaikki.org / English Wiktionary Ilocano (`ilo`) -> `public/datasets/kaikki_ilocano_lexicon.json`
   Open-source English -> Ilocano lexicon with IPA pronunciations.

4. How2Sign (`aipieces/How2Sign`) -> `public/datasets/how2sign_realigned_test.csv`
   Loaded directly in its original open-source TSV/CSV format by the Vue app.
"""

import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
SCRIPTS_DIR = ROOT / "scripts"
OUT_DIR = ROOT / "public" / "datasets"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def clean_entry_label(entry_id: str) -> str:
    label = re.sub(r"_\d+$", "", (entry_id or "").strip())
    label = label.replace("_", " ").strip()
    return re.sub(r"\s+", " ", label)


def parse_float(val: str):
    if not val or val in ("NA", "NaN"):
        return None
    try:
        return round(float(val), 2)
    except ValueError:
        return None


def parse_int(val: str):
    if not val or val in ("NA", "NaN"):
        return None
    try:
        return int(round(float(val)))
    except ValueError:
        return None


def clean_field(val: str) -> str:
    v = (val or "").strip()
    return "" if v in ("NA", "NaN") else v


def build_asl_lex():
    src = RAW_DIR / "signdata.csv"
    if not src.exists():
        print(f"Skipping ASL-LEX: {src} not found")
        return []

    # Index available local ASL-LEX example `.webm` clips by normalized EntryID
    video_dir = OUT_DIR / "asl_examples"
    video_by_exact = {}
    video_by_clean = {}
    if video_dir.exists():
        for vp in video_dir.glob("*.webm"):
            video_by_exact[vp.stem.lower()] = f"/datasets/asl_examples/{vp.name}"
            ck = clean_entry_label(vp.stem).lower()
            if ck not in video_by_clean:
                video_by_clean[ck] = f"/datasets/asl_examples/{vp.name}"

    entries = []
    matched_videos = 0
    with src.open("r", encoding="latin-1", newline="") as fh:
        reader = csv.DictReader(fh)
        for idx, row in enumerate(reader):
            entry_id = clean_field(row.get("EntryID"))
            if not entry_id:
                continue

            cleaned_id = clean_entry_label(entry_id)
            dom = clean_field(row.get("DominantTranslation"))
            if dom and not re.search(r"_\d+$", dom):
                english = dom.replace("_", " ").strip()
            else:
                english = cleaned_id

            # Collect SignBank + non-dominant English synonyms (up to 4)
            synonyms = []
            for raw_col in (row.get("SignBankEnglishTranslations"), row.get("NondominantTranslations")):
                for part in re.split(r"[,;]", clean_field(raw_col)):
                    p = part.strip()
                    if p and p.lower() != english.lower() and p.lower() not in [s.lower() for s in synonyms]:
                        synonyms.append(p)
                    if len(synonyms) >= 4:
                        break

            freq = parse_float(row.get("SignFrequency(M)"))
            iconicity = parse_float(row.get("Iconicity(M)"))
            duration_ms = parse_int(row.get("SignDuration(ms)"))

            phonology = {
                "signType": clean_field(row.get("SignType.2.0")),
                "handshape": clean_field(row.get("Handshape.2.0")),
                "selectedFingers": clean_field(row.get("SelectedFingers.2.0")),
                "flexion": clean_field(row.get("Flexion.2.0")),
                "spread": clean_field(row.get("Spread.2.0")),
                "thumbPosition": clean_field(row.get("ThumbPosition.2.0")),
                "thumbContact": clean_field(row.get("ThumbContact.2.0")),
                "movement": clean_field(row.get("Movement.2.0")),
                "repeated": clean_field(row.get("RepeatedMovement.2.0")),
                "majorLocation": clean_field(row.get("MajorLocation.2.0")),
                "minorLocation": clean_field(row.get("MinorLocation.2.0")),
            }

            video_url = video_by_exact.get(entry_id.lower()) or video_by_clean.get(cleaned_id.lower()) or ""
            if video_url:
                matched_videos += 1

            entries.append(
                {
                    "id": f"asllex-{idx}",
                    "entryId": entry_id,
                    "code": clean_field(row.get("Code")),
                    "aslGloss": cleaned_id.upper(),
                    "english": english,
                    "synonyms": synonyms,
                    "lexicalClass": clean_field(row.get("LexicalClass")) or "Other",
                    "category": clean_field(row.get("CDISemanticCategory"))
                    or clean_field(row.get("SignBankSemanticField")),
                    "frequency": freq,
                    "iconicity": iconicity,
                    "durationMs": duration_ms,
                    "videoFile": video_url,
                    "hasVideo": bool(video_url),
                    "phonology": phonology,
                }
            )

    # Sort highest-frequency everyday signs first
    entries.sort(key=lambda e: (e["frequency"] is not None, e["frequency"] or 0.0), reverse=True)

    out_path = OUT_DIR / "asl_lex_signdata.json"
    payload = {
        "name": "ASL-LEX 2.0 (signdata.csv)",
        "sourceFile": "signdata.csv",
        "license": "ASL-LEX Academic / Research",
        "count": len(entries),
        "videoLinkedCount": matched_videos,
        "entries": entries,
    }
    out_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Built {out_path.name}: {len(entries)} ASL-LEX signs, {matched_videos} linked to .webm videos ({out_path.stat().st_size:,} bytes)")
    return entries


if __name__ == "__main__":
    asl_lex = build_asl_lex()
    probes = [
        "hello", "hi", "thank_you", "I_love_you", "yes", "no", "fine",
        "water", "understand", "wait", "how", "please", "goodbye", "help",
        "book", "work", "want_2", "eat_1", "mother", "father", "bathroom", "you", "me"
    ]
    by_id = {e["entryId"].lower(): e for e in asl_lex}
    print("Matched live-sensor candidate entries in signdata.csv:")
    for p in probes:
        hit = by_id.get(p.lower())
        if hit:
            ph = hit["phonology"]
            print(
                f"  {hit['entryId']:14s} -> english={hit['english']!r:14s} "
                f"hs={ph['handshape']!r:8s} type={ph['signType']} loc={ph['majorLocation']}"
            )
        else:
            print(f"  {p:14s} -> (not exact EntryID)")
