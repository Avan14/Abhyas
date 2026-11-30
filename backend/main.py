"""Abhyas scoring service: audio in, labels out. Nothing about the learner is stored or logged."""

import json
import logging
import os
import time
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

import sarvam
from limits import Budget
from parsers import AMBIGUOUS, parse_amount, parse_time, parse_weekday
from reading import score_reading

ROOT = Path(__file__).parent.parent
BANK = json.loads((ROOT / "content" / "items.json").read_text(encoding="utf-8"))
READING = {item["id"]: item for item in BANK["reading"]}
NUMERACY = {item["id"]: item for item in BANK["numeracy"]}
PARSERS = {"amount": parse_amount, "number": parse_amount, "time": parse_time, "weekday": parse_weekday}
# Starlette moves uploads over 1 MiB to a temp file; staying under that keeps audio off disk.
MAX_BODY = 1_000_000

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("abhyas")
# no API explorer on a public server
app = FastAPI(title="Abhyas", docs_url=None, redoc_url=None, openapi_url=None)
budget = Budget(int(os.environ.get("ASR_PER_MINUTE", 40)), int(os.environ.get("ASR_PER_DAY", 2000)))


@app.middleware("http")
async def limit_uploads(request: Request, call_next):
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdigit():
            return JSONResponse({"detail": "Content-Length required"}, 411)
        if int(length) > MAX_BODY:
            return JSONResponse({"detail": "recording too large"}, 413)
    return await call_next(request)


@app.exception_handler(sarvam.AsrUnavailable)
async def asr_unavailable(request, error):
    return JSONResponse({"status": "ASR_UNAVAILABLE"}, 503)


async def recognise(request: Request, file: UploadFile, keyterms: list[str] | None = None) -> dict | None:
    """The transcript, or None for an empty recording."""
    mime = (file.content_type or "").split(";")[0]
    if not mime.startswith("audio/"):
        raise HTTPException(415, "audio only")
    audio = await file.read()
    if not audio:
        return None
    if not budget.allow(request.client.host if request.client else "", time.time()):
        raise HTTPException(429, "too many recordings; try again later")
    return await sarvam.transcribe(audio, mime, keyterms)


def check_answer(answer: dict, value) -> bool:
    if answer["type"] in ("amount", "number"):
        return abs(value - answer["value"]) < 0.005  # to within a paisa
    return value == answer["value"]


def line_of(item: dict, word_index: int | None, sentence_index: int | None) -> dict | None:
    """The one line to be read aloud, as {ref_text, keyterms}; None when there is no such line."""
    if item["level"] == "sentence":
        return item
    key, index = {"word": ("words", word_index), "story": ("sentences", sentence_index)}.get(item["level"], (None, None))
    if index is None or not 0 <= index < len(item[key]):
        return None
    return {"ref_text": item[key][index]["text"] if key == "words" else item[key][index]}


def respond(item_id: str, started: float, result: dict) -> dict:
    ms = round((time.perf_counter() - started) * 1000)
    log.info("scored item=%s status=%s ms=%d", item_id, result["status"], ms)
    return {"item_id": item_id, "asr": sarvam.PROVIDER, "latency_ms": ms} | result


@app.get("/healthz")
def healthz():
    return {"ok": True, "asr": bool(sarvam.api_key())}


@app.post("/score/reading")
async def reading(
    request: Request,
    item_id: str = Form(),
    file: UploadFile = File(),
    word_index: int | None = Form(None),
    sentence_index: int | None = Form(None),
    mode: Literal["practice", "mock"] = Form("practice"),
):
    started = time.perf_counter()
    item = READING.get(item_id)
    if not item:
        raise HTTPException(404, "unknown item")
    line = line_of(item, word_index, sentence_index)
    if not line:
        raise HTTPException(422, "nothing to read at that position")
    # a test must not nudge recognition towards the printed words
    heard = await recognise(request, file, line.get("keyterms") if mode == "practice" else None)
    result = score_reading(line["ref_text"], heard) if heard else {"status": "NO_SPEECH"}
    return respond(item_id, started, result)


@app.post("/score/numeracy")
async def numeracy(request: Request, item_id: str = Form(), file: UploadFile = File()):
    started = time.perf_counter()
    item = NUMERACY.get(item_id)
    if not item:
        raise HTTPException(404, "unknown item")
    heard = await recognise(request, file)  # never bias recognition towards the expected answer
    text = (heard or {}).get("transcript", "").strip()
    if not text:
        return respond(item_id, started, {"status": "NO_SPEECH"})
    value = PARSERS[item["answer"]["type"]](text)
    if value is None or value == AMBIGUOUS:
        return respond(item_id, started, {"status": "UNSURE"})
    correct = check_answer(item["answer"], value)
    return respond(item_id, started, {"status": "HEARD", "value": value, "is_correct": correct})


# The built PWA is served from the same origin, so there is nothing to configure for CORS.
if (ROOT / "frontend" / "dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "frontend" / "dist", html=True))
