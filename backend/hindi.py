"""Hindi text normalisation and the number lexicon, shared by the aligner and the parsers."""

import re
import unicodedata

_NUKTA, _CHANDRABINDU, _ANUSVARA = "़", "ँ", "ं"
_DEV_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
_PUNCT = re.compile(r"[।॥,!?;\"'()\[\]\-–—…‘’“”/]")
# "." and ":" survive only between digits (10.5, 3:30)
_STRAY_DOT_COLON = re.compile(r"(?<!\d)[.:]|[.:](?!\d)")
_DIGIT_EDGE = re.compile(r"(?<=\d)(?=[^\d.:\s])|(?<=[^\d.:\s])(?=\d)")


def tokens(text: str) -> list[str]:
    t = unicodedata.normalize("NFC", text)
    t = t.replace(_NUKTA, "").replace(_CHANDRABINDU, _ANUSVARA)  # ज़→ज, पाँच→पांच
    t = re.sub("[‌‍]", "", t).translate(_DEV_DIGITS).lower()
    t = re.sub(r"(?<=\d),(?=\d)", "", t).replace("₹", " ₹ ")
    t = _PUNCT.sub(" ", _STRAY_DOT_COLON.sub(" ", t))
    return _DIGIT_EDGE.sub(" ", t).split()


def lexicon(entries: dict[str, float]) -> dict[str, float]:
    """Normalise "a|b" variant keys the same way spoken text is normalised."""
    return {tokens(w)[0]: value for words, value in entries.items() for w in words.split("|")}


# Index in this list is the value; "|" separates spelling variants.
_HINDI_0_99 = """
शून्य एक दो तीन चार पाँच छह|छः|छे|छै सात आठ नौ
दस ग्यारह बारह तेरह चौदह पंद्रह|पन्द्रह सोलह सत्रह|सतरह अठारह|अट्ठारह उन्नीस
बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस|अठाईस उनतीस|उन्तीस|उनत्तीस
तीस इकतीस|इकत्तीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस|उन्तालीस
चालीस इकतालीस बयालीस तैंतालीस चवालीस|चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास
पचास इक्यावन बावन तिरपन|तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन|अठावन उनसठ
साठ इकसठ बासठ तिरसठ|तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ|सरसठ अड़सठ उनहत्तर
सत्तर|सतर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर|पिचहत्तर छिहत्तर सतहत्तर|सतत्तर अठहत्तर उनासी|उन्यासी
अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी|अठासी नवासी
नब्बे इक्यानवे|इक्यानबे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे
""".split()

_ENGLISH = (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen "
    "fourteen fifteen sixteen seventeen eighteen nineteen twenty"
).split()

NUMBERS = lexicon(
    {words: n for n, words in enumerate(_HINDI_0_99)}
    | {word: n for n, word in enumerate(_ENGLISH)}
    | dict(zip("thirty forty fifty sixty seventy eighty ninety".split(), range(30, 100, 10)))
)
MULTIPLIERS = lexicon(
    {"सौ|hundred": 100, "हज़ार|thousand": 1000, "लाख|lakh": 100_000, "करोड़|crore": 10_000_000}
)


def number(token: str) -> float | None:
    """Value of one token that is a number on its own, else None."""
    if re.fullmatch(r"\d+(\.\d+)?", token):
        return float(token)
    return NUMBERS.get(token, MULTIPLIERS.get(token))
