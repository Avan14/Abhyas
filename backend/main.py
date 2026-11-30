"""Abhyas scoring service: audio in, labels out. Nothing about the learner is stored or logged."""

import json
import logging
import os
import time
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

import sarvam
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
app = FastAPI(title="Abhyas")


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


async def recognise(file: UploadFile, keyterms: list[str] | None = None) -> dict | None:
    """The transcript, or None for an empty recording."""
    mime = (file.content_type or "").split(";")[0]
    if not mime.startswith("audio/"):
        raise HTTPException(415, "audio only")
    audio = await file.read()
    return await sarvam.transcribe(audio, mime, keyterms) if audio else None


def check_answer(answer: dict, value) -> bool:
    if answer["type"] in ("amount", "number"):
        return abs(value - answer["value"]) < 0.005  # to within a paisa
    return value == answer["value"]


def respond(item_id: str, started: float, result: dict) -> dict:
    ms = round((time.perf_counter() - started) * 1000)
    log.info("scored item=%s status=%s ms=%d", item_id, result["status"], ms)
    return {"item_id": item_id, "asr": sarvam.PROVIDER, "latency_ms": ms} | result


@app.get("/healthz")
def healthz():
    return {"ok": True, "asr": bool(os.environ.get("SARVAM_KEY"))}


@app.post("/score/reading")
async def reading(item_id: str = Form(), file: UploadFile = File(), word_index: int | None = Form(None)):
    started = time.perf_counter()
    item = READING.get(item_id)
    if not item:
        raise HTTPException(404, "unknown item")
    if item["level"] == "word":
        if word_index is None or not 0 <= word_index < len(item["words"]):
            raise HTTPException(422, "word_index out of range")
        text = item["words"][word_index]["text"]
    else:
        text = item["ref_text"]
    heard = await recognise(file, item.get("keyterms"))
    result = score_reading(text, heard) if heard else {"status": "NO_SPEECH"}
    return respond(item_id, started, result)


@app.post("/score/numeracy")
async def numeracy(item_id: str = Form(), file: UploadFile = File()):
    started = time.perf_counter()
    item = NUMERACY.get(item_id)
    if not item:
        raise HTTPException(404, "unknown item")
    heard = await recognise(file)  # never bias recognition towards the expected answer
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
