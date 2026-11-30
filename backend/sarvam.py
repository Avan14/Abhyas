"""Sarvam speech-to-text. Audio is forwarded from memory and never stored."""

import json
import logging
import os

import httpx

URL = "https://api.sarvam.ai/speech-to-text"
PROVIDER = "sarvam:saaras:v4"
log = logging.getLogger("abhyas")


class AsrUnavailable(Exception):
    pass


async def transcribe(audio: bytes, mime: str, keyterms: list[str] | None = None) -> dict:
    key = os.environ.get("SARVAM_KEY")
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
        log.warning("speech recognition failed: %s", error)
        raise AsrUnavailable from error
