"""Spoken Hindi answers to values. When unsure these refuse to guess, so the learner is re-asked."""

import re

from hindi import MULTIPLIERS, lexicon, number, tokens

AMBIGUOUS = "AMBIGUOUS"

_HALVES = lexicon({"डेढ़": 1.5, "ढाई": 2.5, "आधा": 0.5})
_PREFIX = lexicon({"सवा": 0.25, "साढ़े": 0.5, "पौने": -0.25})
_RUPEES = set(lexicon({"रुपये|रुपए|रुपया|रूपये|रूपए|रु|₹|rs|rupees|rupee": 0}))
_PAISE = set(lexicon({"पैसे|पैसा|paise": 0}))
_CORRECTION = set(lexicon({"नहीं|नही|sorry": 0}))
_AND = set(lexicon({"और|and": 0}))
_OCLOCK = set(lexicon({"बजे|बजा": 0}))
_TO = set(lexicon({"बजने": 0}))
_WEEKDAYS = {
    word: day
    for day, words in {
        "सोमवार": "सोमवार|सोम",
        "मंगलवार": "मंगलवार|मंगल",
        "बुधवार": "बुधवार|बुध",
        "गुरुवार": "गुरुवार|गुरूवार|गुरु|बृहस्पतिवार|वीरवार",
        "शुक्रवार": "शुक्रवार|शुक्र",
        "शनिवार": "शनिवार|शनि",
        "रविवार": "रविवार|रवि|इतवार",
    }.items()
    for word in lexicon({words: 0})
}


def _spoken(text: str) -> list[str]:
    """Tokens after the speaker's last self-correction ("पचास, नहीं, साठ")."""
    toks = tokens(text)
    for i in range(len(toks) - 1, -1, -1):
        if toks[i] in _CORRECTION:
            toks = toks[i + 1 :]
            break
    return [t for i, t in enumerate(toks) if i == 0 or t != toks[i - 1]]


def parse_amount(text: str) -> float | str | None:
    """A number or rupee amount; None if nothing numeric, AMBIGUOUS if more than one reading."""
    total, pending, prefix, floor = 0.0, None, 0.0, float("inf")
    seen = ended = rupees = paise = False
    for t in _spoken(text):
        value = _HALVES.get(t, None if t in MULTIPLIERS else number(t))
        if value is not None or t in _PREFIX or t in MULTIPLIERS:
            if ended or paise:
                return AMBIGUOUS
            seen = True
        if t in _PREFIX:
            prefix = _PREFIX[t]
        elif value is not None:
            if pending is not None or value + prefix >= floor:
                return AMBIGUOUS  # "दो तीन" is an estimate, never a sum
            pending, prefix = value + prefix, 0.0
        elif t in MULTIPLIERS:
            size = MULTIPLIERS[t]
            if size >= floor:
                return AMBIGUOUS
            base = pending if pending is not None else 1 + prefix  # "सवा सौ" = 1.25 × 100
            total, pending, prefix, floor = total + base * size, None, 0.0, size
        elif t in _RUPEES:
            if prefix:  # "सवा रुपया"
                pending, prefix, seen = 1 + prefix, 0.0, True
            if seen:
                total, pending, rupees, floor = total + (pending or 0), None, True, float("inf")
        elif t in _PAISE:
            if pending is not None:
                total, pending, paise = total + pending / 100, None, True
        elif seen and t not in _AND:
            ended = True
    if prefix or (rupees and pending is not None):
        return AMBIGUOUS
    if not seen:
        return None
    total += pending or 0
    return int(total) if total.is_integer() else total


def parse_time(text: str) -> str | None:
    """"H:MM", or None when not understood."""
    toks = _spoken(text)
    clock = [t for t in toks if re.fullmatch(r"\d{1,2}:\d{2}", t)]
    if clock:
        return clock[-1] if len(clock) == 1 else None
    if _TO & set(toks):  # shortcut: "बजने में" (minutes to) is not parsed; add when an item needs it
        return None
    prefix, values = 0.0, []
    for t in toks:
        if t in _PREFIX:
            prefix = _PREFIX[t]
        elif t in _HALVES:
            values.append(_HALVES[t])
        elif (n := number(t)) is not None:
            values.append(n + prefix)
            prefix = 0.0
    if len(values) == 1:
        hour, minute = int(values[0]), round(values[0] % 1 * 60)
        hour = hour or 12  # "पौने एक" is 12:45
    elif len(values) == 2 and all(v == int(v) for v in values) and not _OCLOCK & set(toks):
        hour, minute = int(values[0]), int(values[1])
    else:
        return None
    return f"{hour}:{minute:02d}" if 1 <= hour <= 12 and 0 <= minute < 60 else None


def parse_weekday(text: str) -> str | None:
    days = {_WEEKDAYS[t] for t in _spoken(text) if t in _WEEKDAYS}
    return days.pop() if len(days) == 1 else None
