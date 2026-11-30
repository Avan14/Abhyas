import { useEffect, useRef, useState } from 'react'

import { MAX_CLIP_MS, startRecording } from './audio.js'

export const Speak = ({ onClick, label = 'सुनिए' }) => (
  <button type="button" className="speak" onClick={onClick}>
    <span aria-hidden="true">🔊</span> {label}
  </button>
)

export const Next = ({ onClick, children = 'आगे' }) => (
  <button type="button" className="primary" onClick={onClick}>
    {children} <span aria-hidden="true">→</span>
  </button>
)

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

  const key = (e, action) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    if (!e.repeat) action()
  }

  return (
    <div className="mic-area">
      <button
        type="button"
        className={`mic${recording ? ' on' : ''}`}
        disabled={busy}
        aria-pressed={recording}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start() }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onKeyDown={(e) => key(e, start)}
        onKeyUp={(e) => key(e, stop)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span aria-hidden="true">{busy ? '⏳' : '🎤'}</span>
        <span>{busy ? 'सुन रहे हैं…' : recording ? 'बोलिए' : 'दबाकर बोलिए'}</span>
      </button>
      <p role="status">{hint ? 'बटन दबाकर रखें, फिर बोलें।' : ''}</p>
    </div>
  )
}
