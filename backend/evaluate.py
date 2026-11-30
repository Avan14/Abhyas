"""Measure how often the app tells a reader they were wrong when they were right.

  python evaluate.py label recordings.csv labels.csv [--no-keyterms]
      recordings.csv columns: audio,item_id,word_index,sentence_index,speaker,group
      (audio is a path relative to the CSV; word_index only for word sets, sentence_index only for stories)
  Two raters then fill rater1 and rater2 in labels.csv: 1 = read correctly, 0 = not.
  python evaluate.py report labels.csv
"""

import asyncio
import csv
import mimetypes
import sys
from pathlib import Path

import sarvam
from main import READING, line_of
from reading import CLOSE, CORRECT, MISSED, score_reading, split_words

COLUMNS = ["speaker", "group", "audio", "word_index", "word", "app", "rater1", "rater2"]


def label_rows(item: dict, asr: dict) -> list[dict]:
    result = score_reading(item["ref_text"], asr)
    if result["status"] != "SCORED":
        return [{"word_index": i, "word": w, "app": result["status"]} for i, w in enumerate(split_words(item["ref_text"]))]
    return [{"word_index": w["i"], "word": w["ref"], "app": w["label"]} for w in result["words"]]


def kappa(pairs: list[tuple]) -> float | None:
    """Cohen's kappa for yes/no pairs; None when it is undefined."""
    n = len(pairs)
    if not n:
        return None
    observed = sum(a == b for a, b in pairs) / n
    first, second = (sum(pair[k] for pair in pairs) / n for k in (0, 1))
    expected = first * second + (1 - first) * (1 - second)
    return None if expected == 1 else (observed - expected) / (1 - expected)


def metrics(rows: list[dict]) -> dict:
    rated = [r for r in rows if r["rater1"] in ("0", "1") and r["rater2"] in ("0", "1")]
    scored = [r for r in rated if r["app"] in (CORRECT, CLOSE, MISSED)]
    right = [r for r in scored if r["rater1"] == r["rater2"] == "1"]
    wrong = [r for r in scored if r["rater1"] == r["rater2"] == "0"]

    def share(group, label):
        return sum(r["app"] == label for r in group) / len(group) if group else None

    out = {
        "words": len(scored),
        "unscored_words": len(rated) - len(scored),  # NO_SPEECH or UNSURE: the app asked again
        "false_flag_missed": share(right, MISSED),
        "false_flag_close": share(right, CLOSE),
        "miss_rate": share(wrong, CORRECT),
        "kappa_raters": kappa([(int(r["rater1"]), int(r["rater2"])) for r in rated]),
    }
    for rater in ("rater1", "rater2"):  # amber counts as correct, as in practice mode
        out[f"kappa_app_{rater}"] = kappa([(int(r["app"] != MISSED), int(r[rater])) for r in scored])
    return out


async def label(manifest: Path, out: Path, keyterms: bool) -> None:
    with manifest.open(encoding="utf-8-sig", newline="") as source:
        # "x" never overwrites raters' work; rows are written as they arrive, so a failed call keeps them
        with out.open("x", encoding="utf-8-sig", newline="") as target:
            writer = csv.DictWriter(target, COLUMNS)
            writer.writeheader()
            for clip in csv.DictReader(source):
                at = (int(clip[c]) if clip.get(c) else None for c in ("word_index", "sentence_index"))
                item = line_of(READING[clip["item_id"]], *at)
                if not item:
                    raise SystemExit(f"nothing to read for {clip}")
                path = manifest.parent / clip["audio"]
                mime = (mimetypes.guess_type(path)[0] or "audio/webm").replace("video/", "audio/")
                asr = await sarvam.transcribe(path.read_bytes(), mime, item.get("keyterms") if keyterms else None)
                shared = {key: clip[key] for key in ("speaker", "group", "audio")}
                writer.writerows(shared | row for row in label_rows(item, asr))
                target.flush()
                await asyncio.sleep(1.1)  # stay under 60 requests a minute


def report(path: Path) -> None:
    with path.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    for group in ["all", *sorted({r["group"] for r in rows})]:
        print(f"\n[{group}]")
        for name, value in metrics([r for r in rows if group in ("all", r["group"])]).items():
            print(f"  {name:20} {'n/a' if value is None else round(value, 3)}")


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["label", manifest, out, *flags]:
            asyncio.run(label(Path(manifest), Path(out), "--no-keyterms" not in flags))
        case ["report", path]:
            report(Path(path))
        case _:
            raise SystemExit(__doc__)
