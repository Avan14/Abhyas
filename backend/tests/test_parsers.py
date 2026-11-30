import pytest

from hindi import NUMBERS, tokens
from parsers import AMBIGUOUS, parse_amount, parse_time, parse_weekday


def test_lexicon_covers_0_to_99_once_each():
    assert {v for v in NUMBERS.values() if v < 100} == set(range(100))


def test_tokens_normalise_spelling_variants():
    assert tokens("पाँच, ज़रूर।") == tokens("पांच जरूर")


def test_tokens_keep_numbers_whole():
    assert tokens("₹1,000 और १०.५ बजे 3:30।") == ["₹", "1000", "और", "10.5", "बजे", "3:30"]
    assert tokens("50रुपये") == ["50", "रुपये"]


@pytest.mark.parametrize("said, value", [
    ("पचास", 50), ("पचास रुपये", 50), ("पचास रुपए", 50), ("fifty", 50), ("50", 50),
    ("₹50", 50), ("५० रुपये", 50), ("दो सौ तीन", 203), ("डेढ़ सौ", 150), ("ढाई सौ", 250),
    ("साढ़े तीन सौ", 350), ("सवा सौ", 125), ("पौने सौ", 75), ("पौने दो", 1.75),
    ("साढ़े दस रुपये", 10.5), ("दस रुपये पचास पैसे", 10.5), ("पचास पैसे", 0.5),
    ("सवा रुपया", 1.25), ("एक हज़ार", 1000), ("1,000", 1000), ("दो हजार पाँच सौ", 2500),
    ("सौ", 100), ("एक सौ पचास", 150), ("सौ और पचास", 150), ("शून्य", 0),
    ("पचास नहीं साठ", 60), ("पचास, नहीं, साठ रुपये", 60), ("पचास पचास", 50),
    ("पचास रुपये वापस मिलेंगे", 50), ("मुझे लगता है बीस", 20), ("इक्यावन", 51),
])
def test_parse_amount(said, value):
    assert parse_amount(said) == value


@pytest.mark.parametrize("said", [
    "दो तीन", "बीस पच्चीस", "पचास रुपये साठ", "पाँच सौ में से पचास", "पचास या साठ",
    "साढ़े", "सौ दो सौ",
])
def test_parse_amount_refuses_to_guess(said):
    assert parse_amount(said) == AMBIGUOUS


@pytest.mark.parametrize("said", ["", "पता नहीं", "कुर्सी", "रुपये"])
def test_parse_amount_without_a_number_is_none_not_zero(said):
    assert parse_amount(said) is None


@pytest.mark.parametrize("said, value", [
    ("साढ़े तीन", "3:30"), ("सवा तीन बजे", "3:15"), ("पौने चार", "3:45"),
    ("पौने एक", "12:45"), ("तीन बजकर तीस मिनट", "3:30"), ("तीन तीस", "3:30"),
    ("3:30", "3:30"), ("दो", "2:00"), ("दो बजे", "2:00"), ("डेढ़ बजे", "1:30"),
    ("ढाई", "2:30"), ("14:00", "14:00"), ("दो नहीं तीन बजे", "3:00"),
])
def test_parse_time(said, value):
    assert parse_time(said) == value


@pytest.mark.parametrize("said", ["", "पता नहीं", "तीन बजने में दस मिनट", "तीस", "तीन सत्तर", "एक दो तीन"])
def test_parse_time_refuses_to_guess(said):
    assert parse_time(said) is None


@pytest.mark.parametrize("said, day", [
    ("गुरुवार", "गुरुवार"), ("बृहस्पतिवार", "गुरुवार"), ("वीरवार को", "गुरुवार"),
    ("सोमवार", "सोमवार"), ("सोम", "सोमवार"), ("इतवार", "रविवार"),
    ("सोमवार नहीं मंगलवार", "मंगलवार"),
])
def test_parse_weekday(said, day):
    assert parse_weekday(said) == day


@pytest.mark.parametrize("said", ["", "पचास", "सोमवार या मंगलवार"])
def test_parse_weekday_refuses_to_guess(said):
    assert parse_weekday(said) is None
