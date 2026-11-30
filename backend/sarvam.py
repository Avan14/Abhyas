"""Sarvam speech-to-text. Audio is forwarded from memory and never stored."""

import json
import logging
import os
from pathlib import Path

import httpx

URL = "https://api.sarvam.ai/speech-to-text"
PROVIDER = "sarvam:saaras:v4"
ENV_FILE = Path(__file__).parent.parent / ".env"
log = logging.getLogger("abhyas")


class AsrUnavailable(Exception):
    pass


def _clean(value: str) -> str | None:
    return value.strip().strip("\"'").strip() or None


def api_key() -> str | None:
    """SARVAM_KEY from the environment, else from .env at the repo root."""
    if key := _clean(os.environ.get("SARVAM_KEY", "")):
        return key
    try:
        lines = ENV_FILE.read_text(encoding="utf-8-sig").splitlines() if ENV_FILE.is_file() else []
    except UnicodeError:
        log.error("could not read %s: save it as UTF-8", ENV_FILE)
        return None
    for line in lines:
        name, _, value = line.partition("=")
        if name.strip().removeprefix("export ").strip() == "SARVAM_KEY":
            return _clean(value)
    return None


async def transcribe(audio: bytes, mime: str, keyterms: list[str] | None = None) -> dict:
    key = api_key()
    if not key:
        log.error("SARVAM_KEY is not set")
        raise AsrUnavailable
    data = {"model": "saaras:v4", "mode": "transcribe", "language_code": "hi-IN", "timestamp_granularity": "word"}
    if keyterms:
        data["keyterms"] = json.dumps(keyterms[:50], ensure_ascii=False)
    files = {"file": ("audio." + mime.split("/")[-1], audio, mime)}
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.post(URL, headers={"api-subscription-key": key}, data=data, files=files)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError) as error:
        # shortcut: one provider; add the IndicConformer fallback once gated weights and a GPU exist
        # never the message: a bad header error repeats the key
        status = getattr(getattr(error, "response", None), "status_code", "")
        log.warning("speech recognition failed: %s %s", type(error).__name__, status)
        raise AsrUnavailable from error
