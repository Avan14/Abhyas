"""Render every fixed voice prompt once with Sarvam Bulbul. Usage: python build_audio.py

Only new or edited text is rendered. Clip names are the ones the app asks for.
"""

import base64
import json
import time
from pathlib import Path

import httpx

from reading import split_words
from sarvam import api_key

ROOT = Path(__file__).parent.parent
OUT = ROOT / "frontend" / "public" / "audio" / "hi"
URL = "https://api.sarvam.ai/text-to-speech"
VOICE = {"model": "bulbul:v3", "speaker": "priya", "language_code": "hi-IN", "pace": 0.9}


def clips(bank: dict) -> dict[str, str]:
    out = {f"p-{key}": text for key, text in bank["phrases"].items()}
    for item in bank["reading"]:
        name = item["id"]
        match item["level"]:
            case "letter":
                ask = bank["phrases"]["touch_letter"]
                out |= {f"{name}-t{i}": f"{letter} {ask}" for i, letter in enumerate(item["letters"])}
            case "word":
                out |= {f"{name}-w{i}": word["text"] for i, word in enumerate(item["words"])}
            case "sentence":
                out |= sentence_clips(name, item["ref_text"])
                out[f"{name}-q"] = f"{item['comprehension']['statement']} {bank['phrases']['true_or_false']}"
            case "story":
                for i, sentence in enumerate(item["sentences"]):
                    out |= sentence_clips(f"{name}-s{i}", sentence)
                out[f"{name}-q"] = item["question"]["text"]
    out |= {item["id"]: item["prompt_text"] for item in bank["numeracy"]}
    return out


def sentence_clips(name: str, text: str) -> dict[str, str]:
    """The whole sentence, and each word for tap-to-hear."""
    return {name: text} | {f"{name}-w{i}": word for i, word in enumerate(split_words(text))}


def render(text: str, key: str) -> bytes:
    for attempt in range(5):
        response = httpx.post(
            URL,
            headers={"api-subscription-key": key},
            json={"text": text, "output_audio_codec": "opus", "speech_sample_rate": 24000} | VOICE,
            timeout=30,
        )
        if response.status_code != 429:  # 60 requests a minute on pay-as-you-go
            break
        time.sleep(10)
    response.raise_for_status()
    audio = base64.b64decode(response.json()["audios"][0])
    if not audio.startswith(b"OggS"):
        raise SystemExit("Sarvam did not return Ogg Opus; browsers may not play it. Nothing saved for this clip.")
    return audio


def build(wanted: dict[str, str], out: Path = OUT) -> None:
    key = api_key()
    if not key:
        raise SystemExit("Set SARVAM_KEY in the environment or in .env first.")
    out.mkdir(parents=True, exist_ok=True)
    record = out / "texts.json"
    done = json.loads(record.read_text(encoding="utf-8")) if record.exists() else {}
    for name, text in wanted.items():
        path = out / f"{name}.opus"
        if done.get(name) == text and path.exists():
            continue
        path.write_bytes(render(text, key))
        done[name] = text
        record.write_text(json.dumps(done, ensure_ascii=False, indent=1), encoding="utf-8")
        print(name)


if __name__ == "__main__":
    build(clips(json.loads((ROOT / "content" / "items.json").read_text(encoding="utf-8"))))
