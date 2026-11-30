// Screens before a session: who is practising, consent for a new learner, and the start screen.
import { useState } from 'react'

import bank from '../../content/items.json'
import { Rangoli } from './art.jsx'
import { phrase, say } from './audio.js'
import { DiyaWeek, LevelPath } from './journey.jsx'
import { HoldButton, Next, Speak } from './parts.jsx'
import { MAX_LEARNERS, numerals } from './store.js'

const SYMBOLS = { '🥭': 'आम', '🌸': 'फूल', '🪔': 'दीया', '⭐': 'तारा', '🐘': 'हाथी', '🌙': 'चाँद' }

export const Back = ({ onClick }) => <button type="button" className="back" onClick={onClick}>← वापस</button>

export function Home({ learners, onPick, onNew, onTeacher }) {
  const pick = (l) => {
    onPick(l.id)
    say(`नमस्ते ${l.name} जी। आज पाँच मिनट अभ्यास करें?`) // after onPick, which silences the last screen
  }
  return (
    <section>
      <div className="toran" aria-hidden="true" />
      <div className="brand">
        <Rangoli />
        <h1>अभ्यास</h1>
        <p>हर दिन थोड़ा, भरोसा ज़्यादा</p>
      </div>
      {learners.length > 0 && <p className="prompt">अपना निशान छूइए</p>}
      <div className="grid">
        {learners.map((l) => (
          <button type="button" className="tile" key={l.id} onClick={() => pick(l)}>
            <span className="medallion" aria-hidden="true">{l.symbol}</span>
            {l.name}
          </button>
        ))}
      </div>
      {learners.length < MAX_LEARNERS && (
        <button type="button" className={learners.length ? 'dashed' : 'primary'} onClick={onNew}>＋ नया शिक्षार्थी</button>
      )}
      {learners.length > 0 && (
        <HoldButton className="link" onDone={onTeacher}>शिक्षक — दबाकर रखें</HoldButton>
      )}
    </section>
  )
}

const ORDER = ['who', 'age', 'notice']

export function NewLearner({ onCreate, onCancel }) {
  const [step, setStep] = useState('who')
  const [form, setForm] = useState({ symbol: '🥭', name: '' })
  const toNotice = (patch) => {
    setForm({ ...form, ...patch })
    setStep('notice')
    phrase('notice')
  }
  const at = ORDER.indexOf(step === 'guardian' ? 'age' : step)

  return (
    <section>
      <header>
        <Back onClick={onCancel} />
        <span className="steps" role="img" aria-label={`कदम ${at + 1} / ${ORDER.length}`}>
          {ORDER.map((name, i) => <i key={name} className={i <= at ? 'done' : ''} />)}
        </span>
      </header>
      <div className="screen stack" key={step}>
        {step === 'who' && (
          <>
            <h2>निशान चुनिए</h2>
            <div className="grid three">
              {Object.entries(SYMBOLS).map(([symbol, label]) => (
                <button
                  type="button" className="tile" key={symbol} aria-pressed={form.symbol === symbol}
                  onClick={() => { say(label); setForm({ ...form, symbol }) }}
                >
                  <span className="big" aria-hidden="true">{symbol}</span>
                  {label}
                </button>
              ))}
            </div>
            <label>
              नाम (चाहें तो)
              <input value={form.name} maxLength={30} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <Next onClick={() => setStep('age')} />
          </>
        )}
        {step === 'age' && (
          <>
            <h2>उम्र कितनी है?</h2>
            <button type="button" onClick={() => toNotice({ ageBand: '18+', guardianConsent: false })}>
              18 या उससे ज़्यादा
            </button>
            <button type="button" onClick={() => setStep('guardian')}>15 से 17</button>
            <p className="hint">15 साल से कम उम्र के लिए यह अभ्यास नहीं है।</p>
          </>
        )}
        {step === 'guardian' && (
          <>
            <h2>अभिभावक की सहमति</h2>
            <p className="panel">
              अभिभावक को बताइए: इस फ़ोन में सिर्फ़ निशान, नाम और अभ्यास के अंक रहेंगे। आवाज़ जाँच के लिए इंटरनेट पर
              भेजी जाती है और ऐप उसे सेव नहीं करता।
            </p>
            <Next onClick={() => toNotice({ ageBand: '15-17', guardianConsent: true })}>
              अभिभावक ने हाँ कहा, मैं गवाह हूँ
            </Next>
          </>
        )}
        {step === 'notice' && (
          <>
            <p className="panel statement">{bank.phrases.notice}</p>
            <Speak onClick={() => phrase('notice')} />
            <p className="hint">जाँच के लिए आवाज़ इंटरनेट से भेजी जाती है। नाम फ़ोन से बाहर नहीं जाता।</p>
            <Next onClick={() => onCreate({ ...form, name: form.name.trim() || SYMBOLS[form.symbol] })}>
              समझ गए, सहमत
            </Next>
          </>
        )}
      </div>
    </section>
  )
}

const MORE = [['writing', '✍️', 'लिखना'], ['numbers', '🔢', 'गणित'], ['mock', '📝', 'अभ्यास परीक्षा']]

export function Ready({ learner, onStart, onCard, onBack }) {
  const [starting, setStarting] = useState(false) // the phone may be asking for the microphone
  const fmt = (value) => numerals(value, learner.numerals)
  const start = (activity) => {
    if (starting) return
    setStarting(true)
    onStart(activity)
  }
  return (
    <section>
      <Back onClick={onBack} />
      <span className="medallion large" aria-hidden="true">{learner.symbol}</span>
      <h2>नमस्ते {learner.name} जी</h2>
      <Speak onClick={() => phrase('greeting')} />
      <Next onClick={() => start('daily')}>{starting ? 'माइक चालू हो रहा है…' : `${learner.name} का अभ्यास शुरू करें`}</Next>
      <p className="hint">किसी भी कदम को छूकर उसका अभ्यास करें</p>
      <LevelPath attempts={learner.attempts} onPick={start} />
      <div className="grid three">
        {MORE.map(([activity, picture, label]) => (
          <button type="button" className="tile" key={activity} onClick={() => start(activity)}>
            <span className="big" aria-hidden="true">{picture}</span>
            {label}
          </button>
        ))}
      </div>
      <DiyaWeek attempts={learner.attempts} fmt={fmt} />
      <p className="hint">शिक्षक: देख लीजिए कि फ़ोन {learner.name} के हाथ में है।</p>
      <button type="button" className="link" onClick={onCard}>शिक्षक कार्ड</button>
    </section>
  )
}
