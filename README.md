# Abhyas

**Live app:** https://abhyas-wbja.onrender.com (the first load can be slow while the server wakes)

A ten-minute Hindi reading and numeracy practice session for adult ULLAS learners, run on a volunteer teacher's
Android phone. The learner reads words and a sentence aloud, sees each word marked green or amber (never red), answers
a tick-or-cross question, and solves a spoken money problem that is read back for confirmation. The volunteer gets a
section-by-section FLNAT practice card.

## Screens

- **Learner:** symbol picker, a daily practice session, and a level path whose steps can each be practised: letters by
  touch (अक्षर), words (शब्द), sentences (वाक्य) and a story read a sentence at a time (कहानी). Also writing on paper
  with the volunteer judging, and maths with drawn clocks and calendars. A diya lights for each practice day.
- **Mock test:** reading, writing and numeracy with no hints, ending in practice marks out of 50 per section against
  the 33% or 50% pass mark. It is saved only if finished.
- **Volunteer:** hold "शिक्षक" on the first screen for all learners at a glance. Each learner's card shows FLNAT practice
  readiness, daily progress charts, a Devanagari numeral setting, and a report to send on that leaves out the name (not
  offered for learners under 18).

The hold guards against stray taps; it is not a lock.

## Layout

| Path | What it holds |
|---|---|
| `content/items.json` | Item bank and spoken phrases, shared by the app and the server |
| `backend/` | FastAPI scoring service: Sarvam `saaras:v4`, Hindi aligner, number and time parsers |
| `frontend/` | React PWA (Vite) |

## Run it

Needs Python 3.13, Node 22 and a [Sarvam](https://www.sarvam.ai) API key. Without a key the app still runs, with
volunteer-scored reading and tap answers.

Put the key in a `.env` file at the repository root (git ignores it), saved as UTF-8. A `SARVAM_KEY` environment
variable takes precedence.

```
SARVAM_KEY=your-key
```

```sh
# server, from backend/
python -m venv .venv
.venv/Scripts/activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn main:app --port 8000

# app, from frontend/ (second terminal)
npm install
npm run dev                       # http://localhost:5173, proxies /score to :8000
```

For a single deployable service, run `npm run build` in `frontend/`; the server then serves the app from the same
address. A phone needs **HTTPS**: browsers block the microphone and local profiles on plain HTTP.

## Deploy

The [Dockerfile](Dockerfile) builds the app and serves it from the scoring server on `$PORT`, for any host that runs
containers over HTTPS. Set these in the host's secret settings, never in the repository:

| Variable | Default | Purpose |
|---|---|---|
| `SARVAM_KEY` | — | Speech recognition |
| `ASR_PER_MINUTE` | 40 | Recordings accepted from one address each minute |
| `ASR_PER_DAY` | 2000 | Recordings accepted from everyone each day: the spending cap |

Use `/healthz` as the health check. Run one instance: the limits are counted in memory and reset on restart. Beyond a
limit, the app falls back to volunteer scoring and tap answers.

```sh
docker build -t abhyas .
docker run -p 8000:8000 --env-file .env abhyas
```

## Voice prompts

```sh
python build_audio.py             # from backend/, then npm run build
```

Renders every fixed prompt with Bulbul into `frontend/public/audio/hi/`, where the build precaches it for offline use.
The clips are committed, so builds and deploys need no key for them. Run this after editing any text in
`content/items.json` and commit the result; only new or edited text is rendered. A missing clip falls back to the
phone's own Hindi voice.

## Test

```sh
python -m pytest                  # from backend/
npm test                          # from frontend/
```

## Measure the false-flag rate

How often the app says a reader was wrong when two human raters say they were right. From `backend/`:

```sh
python evaluate.py label recordings.csv labels.csv      # add --no-keyterms to compare
# two raters fill rater1 and rater2 in labels.csv: 1 = read correctly, 0 = not
python evaluate.py report labels.csv
```

`recordings.csv` has the columns `audio,item_id,word_index,sentence_index,speaker,group`. Record only consenting adults, keep audio
outside this repository, and delete it once labelling is done.

## Privacy

- Audio is held in memory, forwarded to Sarvam and dropped. The server never writes or logs it. Check the retention
  and training settings on the Sarvam account before telling learners their voice is not saved.
- Names, symbols and scores stay on the phone. There is no login, OTP or sync.
- Learners aged 15–17 need guardian consent, witnessed by the volunteer.

## Limits

- Reading aloud is the practice method; the FLNAT paper itself is written.
- The app cannot check handwriting; the volunteer does. Mock-test marks are not predicted FLNAT marks.
- Android browsers cannot recognise speech offline, so offline reading is scored by the volunteer.
- The readiness card shows practice results, not predicted marks.
- Scoring thresholds are untuned, and the Hindi content needs review by a fluent speaker.
- The scoring endpoints need no login. The recording limits bound the cost of misuse; they do not prevent it.
