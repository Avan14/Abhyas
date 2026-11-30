// Voice prompts out, the learner's recording in. Recordings live in memory until sent.
import bank from '../../content/items.json'

export const MAX_CLIP_MS = 15000

let player = null

export function stopSpeaking() {
  player?.pause()
  player = null
  window.speechSynthesis?.cancel()
}

// Plays the pre-rendered clip; the phone's own Hindi voice covers a missing or dynamic one.
export function say(text, clip) {
  stopSpeaking()
  const fallback = () => {
    if (!window.speechSynthesis) return
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'hi-IN'
    utterance.rate = 0.85
    window.speechSynthesis.speak(utterance)
  }
  if (!clip) return fallback()
  const audio = new Audio(`/audio/hi/${clip}.opus`)
  player = audio
  audio.play().catch(() => player === audio && fallback()) // replaced clips stay silent
}

export const phrase = (key) => say(bank.phrases[key], `p-${key}`)

let stream = null
let tone = null

// The stream stays open for the whole session so recording starts the moment the button goes down.
export async function openMic() {
  if (stream?.getTracks().every((t) => t.readyState === 'live')) return true
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    tone ??= new AudioContext()
    return true
  } catch {
    stream = null
    return false
  }
}

export function closeMic() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}

function beep() {
  tone.resume()
  const oscillator = tone.createOscillator()
  const gain = tone.createGain()
  gain.gain.value = 0.1
  oscillator.frequency.value = 880
  oscillator.connect(gain).connect(tone.destination)
  oscillator.start()
  oscillator.stop(tone.currentTime + 0.12)
}

// Returns stop(), which resolves with the recording.
export function startRecording() {
  if (!stream) throw new Error('microphone is not open')
  stopSpeaking() // never record the app's own voice
  const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 })
  const chunks = []
  recorder.ondataavailable = (e) => chunks.push(e.data)
  const done = new Promise((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }))
  })
  recorder.start()
  beep()
  return () => {
    if (recorder.state !== 'inactive') recorder.stop()
    return done
  }
}
