import asyncio

import httpx
import pytest

import sarvam
from sarvam import api_key


@pytest.fixture(autouse=True)
def no_key_in_environment(monkeypatch):
    monkeypatch.delenv("SARVAM_KEY", raising=False)


@pytest.mark.parametrize("content", [
    "SARVAM_KEY=abc123", 'SARVAM_KEY="abc123"', "export SARVAM_KEY = 'abc123'\r\n",
    "# my key\nOTHER=x\nSARVAM_KEY=abc123\n", "﻿SARVAM_KEY=abc123",
])
def test_key_is_read_from_the_env_file(no_real_env_file, content):
    no_real_env_file.write_text(content, encoding="utf-8", newline="")
    assert api_key() == "abc123"


@pytest.mark.parametrize("content", [None, "", "SARVAM_KEY=", "# SARVAM_KEY=abc123", "OTHER=x"])
def test_no_key_when_the_file_does_not_set_one(no_real_env_file, content):
    if content is not None:
        no_real_env_file.write_text(content, encoding="utf-8")
    assert api_key() is None


def test_environment_variable_wins_over_the_file(no_real_env_file, monkeypatch):
    no_real_env_file.write_text("SARVAM_KEY=from-file", encoding="utf-8")
    monkeypatch.setenv("SARVAM_KEY", "from-environment")
    assert api_key() == "from-environment"


def test_a_file_that_is_not_utf8_is_reported_not_a_crash(no_real_env_file, caplog):
    no_real_env_file.write_text("SARVAM_KEY=abc123", encoding="utf-16")
    assert api_key() is None
    assert "UTF-8" in caplog.text and "abc123" not in caplog.text


@pytest.mark.parametrize("value", ["abc123 ", " abc123\r", '"abc123"', "'abc123' \n"])
def test_stray_spaces_and_quotes_around_an_environment_key_are_ignored(monkeypatch, value):
    # `docker --env-file` and pasted host secrets keep them, and a header refuses them
    monkeypatch.setenv("SARVAM_KEY", value)
    assert api_key() == "abc123"


def test_a_failed_request_never_writes_the_key_to_the_log(monkeypatch, caplog):
    monkeypatch.setenv("SARVAM_KEY", "very-secret-key")

    def handler(request):
        raise httpx.LocalProtocolError("Illegal header value b'very-secret-key '")

    real = httpx.AsyncClient
    monkeypatch.setattr(sarvam.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    with pytest.raises(sarvam.AsrUnavailable):
        asyncio.run(sarvam.transcribe(b"x", "audio/webm"))
    assert "very-secret-key" not in caplog.text and "LocalProtocolError" in caplog.text
