import { useEffect, useRef, useState } from 'react'

import { MicIcon, SpeakerIcon } from './art.jsx'
import { MAX_CLIP_MS, micLevels, startRecording } from './audio.js'

export const Speak = ({ onClick, label = 'सुनिए' }) => (
  <button type="button" className="speak" onClick={onClick}>
    <SpeakerIcon /> {label}
  </button>
)

// `autoMs` fills the button while the screen is about to move on by itself.
export const Next = ({ onClick, children = 'आगे', autoMs }) => (
  <button type="button" className={`primary${autoMs ? ' auto' : ''}`} style={{ '--auto': `${autoMs}ms` }} onClick={onClick}>
    <span>{children} <span aria-hidden="true">→</span></span>
  </button>
)

// For keys: act on the first keydown and the keyup, and stop the browser's own click.
const onKey = (action) => (e) => {
  if (e.key !== ' ' && e.key !== 'Enter') return
  e.preventDefault()
  if (!e.repeat) action()
}

// Bars that follow the learner's voice, so they can see the phone is hearing them.
function Wave() {
  const ref = useRef(null)
  useEffect(() => {
    const bars = [...ref.current.children]
    let frame
    const draw = () => {
      const levels = micLevels()
      bars.forEach((bar, i) => { bar.style.transform = `scaleY(${0.15 + (0.85 * (levels[i + 1] ?? 0)) / 255})` })
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <span className="wave" ref={ref} aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => <i key={i} />)}
    </span>
  )
}

// Hold to talk, like a walkie-talkie. onClip receives the recording; onFail means no microphone.
export function MicButton({ onClip, onFail, busy }) {
  const [recording, setRecording] = useState(false)
  const [hint, setHint] = useState(false)
  const active = useRef(null)

  const stop = async () => {
    const current = active.current
    if (!current) return
    active.current = null
    clearTimeout(current.timer)
    setRecording(false)
    const clip = await current.finish()
    if (Date.now() - current.started < 400) return setHint(true) // a tap, not a hold
    onClip(clip)
  }

  const start = () => {
    if (active.current || busy) return
    setHint(false)
    try {
      active.current = { finish: startRecording(), started: Date.now(), timer: setTimeout(stop, MAX_CLIP_MS) }
      setRecording(true)
    } catch {
      onFail()
    }
  }

  // Leaving the screen discards an unfinished recording.
  useEffect(() => () => {
    clearTimeout(active.current?.timer)
    active.current?.finish()
    active.current = null
  }, [])

  return (
    <div className="mic-area">
      <button
        type="button"
        className={`mic${recording ? ' on' : ''}${busy ? ' busy' : ''}`}
        disabled={busy}
        aria-pressed={recording}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start() }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onKeyDown={onKey(start)}
        onKeyUp={onKey(stop)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {busy ? <span className="spinner" aria-hidden="true" /> : recording ? <Wave /> : <MicIcon />}
        <span>{busy ? 'सुन रहे हैं…' : recording ? 'बोलिए' : 'दबाकर बोलिए'}</span>
      </button>
      <p role="status" className="hint">{hint ? 'बटन दबाकर रखें, फिर बोलें।' : ''}</p>
    </div>
  )
}

// Press and hold for things a stray tap must not do. Screen readers activate it directly,
// after `confirm` when the action cannot be undone.
export function HoldButton({ onDone, ms = 900, confirm, className = '', children }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef(null)

  const cancel = () => {
    clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
  }
  const start = () => {
    if (timer.current) return
    setHolding(true)
    timer.current = setTimeout(() => { cancel(); onDone() }, ms)
  }
  useEffect(() => cancel, [])

  return (
    <button
      type="button"
      className={`hold ${className}${holding ? ' holding' : ''}`}
      style={{ '--hold': `${ms}ms` }}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={onKey(start)}
      onKeyUp={onKey(cancel)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0 && (!confirm || window.confirm(confirm))) onDone() }}
    >
      <span>{children}</span>
    </button>
  )
}
