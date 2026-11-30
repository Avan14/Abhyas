import base64

import httpx
import pytest

import build_audio
from main import BANK


def test_clip_names_match_what_the_app_plays():
    clips = build_audio.clips(BANK)
    assert clips["p-notice"] == BANK["phrases"]["notice"]
    assert clips["R-W-01-w0"] == "आम"
    assert clips["R-S-02"] == "मच्छर के काटने से मलेरिया होता है।"
    assert clips["R-S-02-w4"] == "मलेरिया"
    assert clips["R-S-02-q"] == "मलेरिया पानी पीने से होता है। सही या गलत?"
    assert clips["N-W-01"].startswith("कुर्सी 450")


@pytest.fixture
def tts(monkeypatch):
    monkeypatch.setenv("SARVAM_KEY", "k")
    state = {"calls": 0, "audio": b"OggS-opus"}

    def post(url, **kwargs):
        state["calls"] += 1
        body = {"audios": [base64.b64encode(state["audio"]).decode()]}
        return httpx.Response(200, json=body, request=httpx.Request("POST", url))

    monkeypatch.setattr(build_audio.httpx, "post", post)
    return state


def test_only_new_or_edited_text_is_rendered_again(tts, tmp_path):
    build_audio.build({"a": "आम", "b": "केला"}, tmp_path)
    assert (tmp_path / "a.opus").read_bytes() == b"OggS-opus"
    build_audio.build({"a": "आम", "b": "सेब"}, tmp_path)
    assert tts["calls"] == 3


def test_audio_the_browser_cannot_play_is_not_saved(tts, tmp_path):
    tts["audio"] = b"raw"
    with pytest.raises(SystemExit):
        build_audio.build({"a": "आम"}, tmp_path)
    assert not (tmp_path / "a.opus").exists()


def test_letter_and_story_clips_match_what_the_app_plays():
    clips = build_audio.clips(BANK)
    assert clips["R-L-01-t1"] == "म को छूइए।"
    assert clips["R-P-01-s1"] == "वह सब्ज़ी बेचती है।"
    assert clips["R-P-01-s1-w1"] == "सब्ज़ी"
    assert clips["R-P-01-q"] == "सुनीता क्या बेचती है?"
    assert clips["N-CAL-01"].startswith("25 मई")
