import asyncio

import pytest

import sarvam
from evaluate import kappa, label, label_rows, metrics


def row(r1, r2, app, group="hindi"):
    return {"rater1": r1, "rater2": r2, "app": app, "group": group}


def test_kappa_known_value_and_undefined_case():
    pairs = [(1, 1)] * 20 + [(1, 0)] * 5 + [(0, 1)] * 10 + [(0, 0)] * 15
    assert round(kappa(pairs), 2) == 0.40
    assert kappa([(1, 1)] * 4) is None


def test_false_flag_and_miss_rates_use_only_words_both_raters_agree_on():
    rows = (
        [row("1", "1", "CORRECT")] * 7 + [row("1", "1", "CLOSE")] * 2 + [row("1", "1", "MISSED")]
        + [row("0", "0", "CORRECT")] + [row("0", "0", "MISSED")] * 3 + [row("1", "0", "MISSED")]
    )
    m = metrics(rows)
    assert m["words"] == 15
    assert m["false_flag_missed"] == 0.1
    assert m["false_flag_close"] == 0.2
    assert m["miss_rate"] == 0.25
    assert -1 <= m["kappa_app_rater1"] <= 1 and m["kappa_raters"] is not None


def test_unrated_and_unscored_words_are_left_out():
    m = metrics([row("", "1", "CORRECT"), row("1", "1", "UNSURE"), row("1", "1", "CORRECT")])
    assert (m["words"], m["unscored_words"]) == (1, 1)
    assert m["miss_rate"] is None


def test_each_written_word_gets_a_row_even_when_nothing_was_scored():
    item = {"ref_text": "मेज़ पर जग रखा है।"}
    scored = label_rows(item, {"transcript": "मेज़ पर जग रखा है"})
    assert [r["app"] for r in scored] == ["CORRECT"] * 5
    silent = label_rows(item, {"transcript": ""})
    assert [r["app"] for r in silent] == ["NO_SPEECH"] * 5


def test_labelling_keeps_finished_rows_when_a_later_call_fails_and_never_overwrites(tmp_path, monkeypatch):
    for name in ("a.webm", "b.webm"):
        (tmp_path / name).write_bytes(b"x")
    manifest = tmp_path / "m.csv"
    lines = ["audio,item_id,word_index,speaker,group", "a.webm,R-W-01,0,s1,mp", "b.webm,R-W-01,1,s1,mp"]
    manifest.write_text("\n".join(lines), encoding="utf-8")

    async def transcribe(audio, mime, keyterms=None, calls=[]):
        calls.append(1)
        assert mime == "audio/webm"
        if len(calls) > 1:
            raise sarvam.AsrUnavailable
        return {"transcript": "आम"}

    monkeypatch.setattr(sarvam, "transcribe", transcribe)
    out = tmp_path / "labels.csv"
    with pytest.raises(sarvam.AsrUnavailable):
        asyncio.run(label(manifest, out, True))
    assert "आम,CORRECT" in out.read_text(encoding="utf-8-sig")
    with pytest.raises(FileExistsError):
        asyncio.run(label(manifest, out, True))


def test_a_story_sentence_can_be_labelled(tmp_path, monkeypatch):
    (tmp_path / "a.webm").write_bytes(b"x")
    manifest = tmp_path / "m.csv"
    lines = ["audio,item_id,word_index,sentence_index,speaker,group", "a.webm,R-P-01,,1,s1,mp"]
    manifest.write_text("\n".join(lines), encoding="utf-8")

    async def transcribe(audio, mime, keyterms=None):
        return {"transcript": "वह सब्ज़ी बेचती है"}

    monkeypatch.setattr(sarvam, "transcribe", transcribe)
    out = tmp_path / "labels.csv"
    asyncio.run(label(manifest, out, True))
    assert out.read_text(encoding="utf-8-sig").count("CORRECT") == 4
