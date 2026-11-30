from reading import score_reading, split_words

MALARIA = "मच्छर के काटने से मलेरिया होता है।"


def asr(*words, step=0.5, gaps=()):
    """A Sarvam-shaped response: each word lasts 0.4 s; `gaps` adds silence before a word index."""
    out, clock = [], 0.0
    for i, text in enumerate(words):
        clock += dict(gaps).get(i, 0)
        out.append({"text": text, "start": clock, "end": clock + 0.4})
        clock += step
    return {"transcript": " ".join(words), "words": out}


def labels(result):
    return [w["label"] for w in result["words"]]


def test_split_words_keeps_display_spelling_and_drops_punctuation():
    assert split_words("होली रंगों का त्योहार है।") == ["होली", "रंगों", "का", "त्योहार", "है"]
    assert split_words("पढ़ने-लिखने, 1,000 रुपये") == ["पढ़ने", "लिखने", "1,000", "रुपये"]


def test_clean_read_is_all_correct_with_timings():
    r = score_reading(MALARIA, asr(*"मच्छर के काटने से मलेरिया होता है".split()))
    assert r["status"] == "SCORED"
    assert labels(r) == ["CORRECT"] * 7
    assert (r["correct"], r["close"], r["missed"], r["level_pass"]) == (7, 0, 0, True)
    assert r["words"][0] == {"i": 0, "ref": "मच्छर", "label": "CORRECT", "start": 0.0, "end": 0.4}
    assert r["wcpm"] == round(7 / (3.4 / 60))


def test_skipped_word_is_missed_and_slurred_word_is_close():
    r = score_reading(MALARIA, asr(*"मच्छर के काटने मलेरीआ होता है".split()))
    assert labels(r) == ["CORRECT"] * 3 + ["MISSED", "CLOSE", "CORRECT", "CORRECT"]
    assert "start" not in r["words"][3]


def test_spelling_variants_and_extra_words_never_flag_the_learner():
    r = score_reading("पाँच रंग", asr("अ", "पांच", "पांच", "रंग", "जी"))
    assert labels(r) == ["CORRECT", "CORRECT"]


def test_repeated_word_in_the_text_is_not_collapsed():
    assert labels(score_reading("धीरे धीरे चलो", asr("धीरे", "धीरे", "चलो"))) == ["CORRECT"] * 3


def test_number_written_as_digits_matches_the_word():
    r = score_reading("टमाटर बीस रुपये किलो", asr("टमाटर", "20", "रुपये", "किलो"))
    assert labels(r) == ["CORRECT"] * 4


def test_different_number_is_missed_not_close():
    r = score_reading("आज 100 रुपये मिले", asr("आज", "200", "रुपये", "मिले"))
    assert labels(r)[1] == "MISSED"


def test_silence_is_never_scored():
    assert score_reading(MALARIA, {"transcript": "", "words": []}) == {"status": "NO_SPEECH"}
    assert score_reading(MALARIA, asr("है", step=0.1)) == {"status": "NO_SPEECH"}


def test_wrong_passage_is_unsure_not_scored():
    assert score_reading(MALARIA, asr("आज", "बाज़ार", "बंद", "रहेगा")) == {"status": "UNSURE"}


def test_a_single_short_word_can_be_scored():
    r = score_reading("आम", {"transcript": "आम", "words": [{"text": "आम", "start": 0.1, "end": 0.4}]})
    assert labels(r) == ["CORRECT"]
    assert r["wcpm"] is None


def test_without_timestamps_score_mistakes_only():
    r = score_reading(MALARIA, {"transcript": "मच्छर के काटने से मलेरिया होता है"})
    assert r["status"] == "SCORED"
    assert (r["wcpm"], r["long_pauses"], r["level_pass"]) == (None, None, True)


def test_four_missed_words_fail_the_sentence_but_amber_does_not_count():
    r = score_reading(MALARIA, asr("मच्छर", "के", "काटने"))
    assert (r["missed"], r["level_pass"]) == (4, False)


def test_word_by_word_reading_with_long_pauses_fails_the_level():
    r = score_reading(MALARIA, asr(*"मच्छर के काटने से मलेरिया होता है".split(), gaps=[(2, 2), (4, 2)]))
    assert (r["long_pauses"], r["level_pass"]) == (2, False)


def test_a_vowel_sign_difference_on_a_short_word_is_amber_not_missed():
    # seen from saaras:v4: written "न", heard "ना"
    r = score_reading("पिन किसी को न बताएँ", asr("पिन", "किसी", "को", "ना", "बताएं"))
    assert labels(r)[3] == "CLOSE"


def test_a_different_short_word_is_still_missed():
    r = score_reading("पिन किसी को न बताएँ", asr("पिन", "किसी", "को", "मत", "बताएं"))
    assert labels(r)[3] == "MISSED"
