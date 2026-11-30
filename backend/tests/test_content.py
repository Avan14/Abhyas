"""The item bank is hand-written content, so check it the way the app will read it."""

import json
from calendar import monthrange
from datetime import date
from pathlib import Path

import pytest

from main import check_answer
from reading import split_words

BANK = json.loads((Path(__file__).parents[2] / "content" / "items.json").read_text(encoding="utf-8"))
SENTENCES = [i for i in BANK["reading"] if i["level"] == "sentence"]


def test_ids_are_unique():
    ids = [i["id"] for i in BANK["reading"] + BANK["numeracy"]]
    assert len(ids) == len(set(ids))


def test_demo_items_exist():
    assert any(i.get("ref_text") == "मच्छर के काटने से मलेरिया होता है।" for i in SENTENCES)
    chair = next(i for i in BANK["numeracy"] if i["id"] == "N-W-01")
    assert chair["answer"] == {"type": "amount", "value": 50}


@pytest.mark.parametrize("item", SENTENCES, ids=lambda i: i["id"])
def test_sentence_is_short_has_a_check_and_rare_keyterms_only(item):
    assert len(item["ref_text"]) <= 60
    assert isinstance(item["comprehension"]["answer"], bool)
    words = split_words(item["ref_text"])
    assert all(term in words for term in item.get("keyterms", []))
    assert len(item.get("keyterms", [])) < len(words)


@pytest.mark.parametrize("item", BANK["numeracy"], ids=lambda i: i["id"])
def test_numeracy_choices_hold_exactly_one_correct_answer(item):
    assert len(item["choices"]) == 4
    assert sum(check_answer(item["answer"], c) for c in item["choices"]) == 1
    assert "keyterms" not in item  # biasing towards the answer would inflate scores


def of_level(level):
    return [i for i in BANK["reading"] if i["level"] == level]


def test_every_level_of_the_path_has_content():
    assert {i["level"] for i in BANK["reading"]} == {"letter", "word", "sentence", "story"}


@pytest.mark.parametrize("item", of_level("letter"), ids=lambda i: i["id"])
def test_letter_set_has_five_different_letters(item):
    assert len(set(item["letters"])) == len(item["letters"]) == 5
    assert all(len(letter) == 1 for letter in item["letters"])


@pytest.mark.parametrize("item", of_level("story"), ids=lambda i: i["id"])
def test_story_reads_one_short_sentence_at_a_time_and_has_a_question(item):
    assert len(item["sentences"]) >= 3
    assert all(len(sentence) <= 60 for sentence in item["sentences"])
    choices = item["question"]["choices"]
    assert len({c["text"] for c in choices}) == 3 and all(c["picture"] for c in choices)
    assert 0 <= item["question"]["answer"] < len(choices)


def test_calendar_answers_match_the_real_calendar():
    days = "सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार रविवार".split()
    mondays = sum(date(2023, 5, d).weekday() == 0 for d in range(1, 32))
    expected = {
        "N-CAL-01": days[date(2023, 5, 25).weekday()],
        "N-CAL-02": mondays,
        "N-CAL-03": monthrange(2023, 5)[1],
        "N-CAL-04": days[date(2023, 5, 1).weekday()],
    }
    items = {i["id"]: i for i in BANK["numeracy"] if i["flnat_task"] == "calendar"}
    assert {key: item["answer"]["value"] for key, item in items.items()} == expected
    assert {item["calendar"] for item in items.values()} == {"2023-05"}


def test_clock_answers_match_the_drawn_clock():
    clocks = [i for i in BANK["numeracy"] if i["flnat_task"] == "clock"]
    assert len(clocks) >= 4  # FLNAT asks the learner to read four
    assert all(i["answer"] == {"type": "time", "value": i["clock"]} for i in clocks)
