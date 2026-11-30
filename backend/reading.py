"""Align what was heard to what was written and label each written word.

Leans hard toward never calling a correct word wrong: extra words are ignored, and silence or a
wrong passage is never scored.
"""

import math
import re

from hindi import number, tokens

CORRECT, CLOSE, MISSED = "CORRECT", "CLOSE", "MISSED"
T_OK, T_CLOSE = 0.80, 0.55  # tune on the evaluation set
LONG_PAUSE_S = 1.5
_VOWEL_SIGNS = re.compile("[ा-ौॢॣ]")
_WORD = re.compile(r"[^\s।॥.,!?;:\"'()\[\]\-–—…‘’“”/]+(?:[.,:]\d+)*")


def split_words(text: str) -> list[str]:
    return _WORD.findall(text)


def _keys(text: str) -> list[str]:
    return [t for t in tokens(text) if t != "₹"]


def edit_distance(a, b) -> int:
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        diagonal, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            diagonal, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, diagonal + (x != y))
    return row[-1]


def similarity(a: str, b: str) -> float:
    if a == b:
        return 1.0
    x, y = number(a), number(b)
    if x is not None and y is not None:
        # shortcut: one written word per heard word, so "500" does not match "पांच सौ"
        return float(x == y)
    score = 1 - edit_distance(a, b) / max(len(a), len(b))
    # Same consonants is a matra slip, accent or ASR spelling, even in a two-letter word such as न/ना.
    if _VOWEL_SIGNS.sub("", a) == _VOWEL_SIGNS.sub("", b):
        return max(score, T_CLOSE)
    return score


def align(ref: list[str], hyp: list[str]) -> dict[int, int]:
    """Weighted Levenshtein over words; returns {ref index: hyp index} for paired words."""
    cost = [[1 - similarity(r, h) for h in hyp] for r in ref]
    d = [[float(i + j) if not i or not j else 0.0 for j in range(len(hyp) + 1)] for i in range(len(ref) + 1)]
    for i in range(1, len(ref) + 1):
        for j in range(1, len(hyp) + 1):
            d[i][j] = min(d[i - 1][j - 1] + cost[i - 1][j - 1], d[i - 1][j] + 1, d[i][j - 1] + 1)
    pairs, i, j = {}, len(ref), len(hyp)
    while i and j:
        if math.isclose(d[i][j], d[i - 1][j - 1] + cost[i - 1][j - 1]):
            pairs[i - 1] = j - 1
            i, j = i - 1, j - 1
        elif math.isclose(d[i][j], d[i - 1][j] + 1):
            i -= 1
        else:
            j -= 1
    return pairs


def score_reading(ref_text: str, asr: dict) -> dict:
    ref = split_words(ref_text)
    heard = asr.get("words") or []
    if heard:
        hyp = [(key, w) for w in heard for key in _keys(w["text"])]
    else:
        hyp = [(key, {}) for key in _keys(asr.get("transcript") or "")]
    timed = [w for w in heard if w.get("start") is not None and w.get("end") is not None]
    min_speech = 0.6 if len(ref) > 1 else 0.15  # one short word, such as आम, is quick
    if not hyp or (timed and sum(w["end"] - w["start"] for w in timed) < min_speech):
        return {"status": "NO_SPEECH"}

    keys = ["".join(_keys(w)) for w in ref]
    pairs = align(keys, [key for key, _ in hyp])
    words = []
    for i, text in enumerate(ref):
        score = similarity(keys[i], hyp[pairs[i]][0]) if i in pairs else 0.0
        label = CORRECT if score >= T_OK else CLOSE if score >= T_CLOSE else MISSED
        word = {"i": i, "ref": text, "label": label}
        if label != MISSED:
            times = hyp[pairs[i]][1]
            if times.get("start") is not None and times.get("end") is not None:
                word |= {"start": times["start"], "end": times["end"]}
        words.append(word)

    counts = {label: sum(w["label"] == label for w in words) for label in (CORRECT, CLOSE, MISSED)}
    if (len(ref) - counts[MISSED]) / len(ref) < 0.3:
        return {"status": "UNSURE"}

    spans = [w for w in words if "start" in w]
    duration = spans[-1]["end"] - spans[0]["start"] if len(spans) > 1 else 0
    pauses = None
    if len(timed) > 1:
        pauses = sum(b["start"] - a["end"] > LONG_PAUSE_S for a, b in zip(timed, timed[1:]))
    sentences = len([s for s in re.split(r"[।.?!]", ref_text) if s.strip()])
    # ASER: at most 3 mistakes, read as sentences. Amber is never a mistake in practice.
    passed = counts[MISSED] <= (3 if len(ref) > 1 else 0) and (pauses is None or pauses <= sentences)
    return {
        "status": "SCORED",
        "words": words,
        "correct": counts[CORRECT],
        "close": counts[CLOSE],
        "missed": counts[MISSED],
        "wcpm": round(counts[CORRECT] / (duration / 60)) if duration > 0 else None,
        "long_pauses": pauses,
        "level_pass": passed,
    }
