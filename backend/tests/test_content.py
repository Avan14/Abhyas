"""The item bank is hand-written content, so check it the way the app will read it."""

import json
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
