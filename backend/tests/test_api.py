import httpx
import pytest
from fastapi.testclient import TestClient

import main
import sarvam
from limits import Budget
from main import app

client = TestClient(app)
WEBM = ("a.webm", b"fake-audio", "audio/webm;codecs=opus")


@pytest.fixture
def sarvam_says(monkeypatch):
    """Replace the network under the real adapter; returns the requests it sent."""
    monkeypatch.setenv("SARVAM_KEY", "test-key")
    sent = []

    def install(body=None, status=200):
        def handler(request):
            sent.append(request)
            return httpx.Response(status, json=body or {})

        real = httpx.AsyncClient
        monkeypatch.setattr(
            sarvam.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw)
        )
        return sent

    return install


def post(path, **data):
    return client.post(path, data=data, files={"file": WEBM})


def test_healthz_reports_whether_speech_recognition_is_configured(monkeypatch):
    monkeypatch.delenv("SARVAM_KEY", raising=False)
    assert client.get("/healthz").json() == {"ok": True, "asr": False}


def test_sentence_reading_is_scored_and_only_rare_words_are_sent_as_keyterms(sarvam_says):
    sent = sarvam_says({"transcript": "मच्छर के काटने से मलेरिया होता है"})
    r = post("/score/reading", item_id="R-S-02")
    assert r.status_code == 200
    assert (r.json()["status"], r.json()["correct"], r.json()["item_id"]) == ("SCORED", 7, "R-S-02")
    body = sent[0].content.decode("utf-8", "replace")
    assert sent[0].headers["api-subscription-key"] == "test-key"
    for expected in ("saaras:v4", "hi-IN", '["मलेरिया"]', "Content-Type: audio/webm\r\n"):
        assert expected in body


def test_one_word_of_a_word_set_is_scored(sarvam_says):
    sarvam_says({"transcript": "केला"})
    r = post("/score/reading", item_id="R-W-01", word_index=1).json()
    assert [w["ref"] for w in r["words"]] == ["केला"]


@pytest.mark.parametrize("index", [None, -1, 99])
def test_word_set_needs_a_valid_word_index(index):
    data = {"item_id": "R-W-01"} | ({} if index is None else {"word_index": index})
    assert post("/score/reading", **data).status_code == 422


def test_spoken_change_is_parsed_and_checked_without_keyterms(sarvam_says):
    sent = sarvam_says({"transcript": "पचास रुपये"})
    r = post("/score/numeracy", item_id="N-W-01").json()
    assert (r["status"], r["value"], r["is_correct"]) == ("HEARD", 50, True)
    assert b"keyterms" not in sent[0].content


def test_wrong_answer_is_read_back_not_hidden(sarvam_says):
    sarvam_says({"transcript": "साठ"})
    r = post("/score/numeracy", item_id="N-W-01").json()
    assert (r["status"], r["value"], r["is_correct"]) == ("HEARD", 60, False)


@pytest.mark.parametrize("heard, status", [("", "NO_SPEECH"), ("दो तीन", "UNSURE"), ("पता नहीं", "UNSURE")])
def test_unclear_numeracy_answers_are_never_scored(sarvam_says, heard, status):
    sarvam_says({"transcript": heard})
    r = post("/score/numeracy", item_id="N-W-01").json()
    assert r["status"] == status and "is_correct" not in r


@pytest.mark.parametrize("upstream", [400, 429, 500])
def test_upstream_failure_is_reported_as_unavailable(sarvam_says, upstream):
    sarvam_says(status=upstream)
    r = post("/score/numeracy", item_id="N-W-01")
    assert (r.status_code, r.json()) == (503, {"status": "ASR_UNAVAILABLE"})


def test_missing_key_is_unavailable(monkeypatch):
    monkeypatch.delenv("SARVAM_KEY", raising=False)
    assert post("/score/numeracy", item_id="N-W-01").status_code == 503


def test_unknown_item_is_404():
    assert post("/score/numeracy", item_id="../../etc").status_code == 404
    assert post("/score/reading", item_id="N-W-01").status_code == 404


def test_only_audio_is_accepted():
    r = client.post("/score/numeracy", data={"item_id": "N-W-01"}, files={"file": ("a.txt", b"x", "text/plain")})
    assert r.status_code == 415


def test_empty_recording_is_no_speech_without_calling_upstream(sarvam_says):
    sent = sarvam_says()
    r = client.post("/score/numeracy", data={"item_id": "N-W-01"}, files={"file": ("a.webm", b"", "audio/webm")})
    assert r.json()["status"] == "NO_SPEECH" and not sent


def test_oversized_upload_is_rejected_before_it_can_spill_to_disk():
    big = ("a.webm", b"0" * 1_100_000, "audio/webm")
    assert client.post("/score/numeracy", data={"item_id": "N-W-01"}, files={"file": big}).status_code == 413


def test_upload_without_a_declared_length_is_rejected():
    r = client.post(
        "/score/numeracy",
        content=iter([b"x"]),
        headers={"content-type": "multipart/form-data; boundary=b"},
    )
    assert r.status_code == 411


def test_one_sentence_of_a_story_is_scored(sarvam_says):
    sarvam_says({"transcript": "वह सब्ज़ी बेचती है"})
    r = post("/score/reading", item_id="R-P-01", sentence_index=1).json()
    assert (r["status"], r["correct"], len(r["words"])) == ("SCORED", 4, 4)


@pytest.mark.parametrize("data", [{}, {"sentence_index": -1}, {"sentence_index": 99}, {"word_index": 0}])
def test_story_needs_a_valid_sentence_index(data):
    assert post("/score/reading", item_id="R-P-01", **data).status_code == 422


def test_letters_are_tapped_not_spoken():
    assert post("/score/reading", item_id="R-L-01", word_index=0).status_code == 422


def test_mock_test_sends_no_keyterms(sarvam_says):
    sent = sarvam_says({"transcript": "मच्छर के काटने से मलेरिया होता है"})
    assert post("/score/reading", item_id="R-S-02", mode="mock").status_code == 200
    assert b"keyterms" not in sent[0].content


def test_unknown_mode_is_rejected():
    assert post("/score/reading", item_id="R-S-02", mode="easy").status_code == 422


def test_spoken_weekday_is_parsed(sarvam_says):
    sarvam_says({"transcript": "बृहस्पतिवार"})
    r = post("/score/numeracy", item_id="N-CAL-01").json()
    assert (r["status"], r["value"], r["is_correct"]) == ("HEARD", "गुरुवार", True)


@pytest.mark.parametrize("path, item", [("/score/reading", "R-S-02"), ("/score/numeracy", "N-W-01")])
def test_over_the_allowance_nothing_more_is_sent_upstream(sarvam_says, monkeypatch, path, item):
    sent = sarvam_says({"transcript": "पचास"})
    monkeypatch.setattr(main, "budget", Budget(per_minute=1, per_day=10))
    assert post(path, item_id=item).status_code == 200
    assert post(path, item_id=item).status_code == 429
    assert len(sent) == 1


def test_requests_that_reach_no_upstream_cost_nothing(sarvam_says, monkeypatch):
    sarvam_says({"transcript": "पचास"})
    monkeypatch.setattr(main, "budget", Budget(per_minute=1, per_day=1))
    client.post("/score/numeracy", data={"item_id": "N-W-01"}, files={"file": ("a.webm", b"", "audio/webm")})
    post("/score/numeracy", item_id="nope")
    assert post("/score/numeracy", item_id="N-W-01").status_code == 200


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_api_explorer_is_not_published(path):
    assert client.get(path).status_code == 404
