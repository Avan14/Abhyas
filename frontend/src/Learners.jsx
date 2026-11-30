// Screens around a session: who is practising, consent, and the volunteer's readiness card.
import { useState } from 'react'

import bank from '../../content/items.json'
import { phrase, say } from './audio.js'
import { Next, Speak } from './parts.jsx'
import { MAX_LEARNERS, readiness } from './store.js'

const SYMBOLS = { '🥭': 'आम', '🌸': 'फूल', '🪔': 'दीया', '⭐': 'तारा', '🐘': 'हाथी', '🌙': 'चाँद' }

const Back = ({ onClick }) => <button type="button" className="back" onClick={onClick}>← वापस</button>

export function Home({ learners, onPick, onNew }) {
  return (
    <section>
      <h1>अभ्यास</h1>
      {learners.length > 0 && <p>अपना निशान छूइए</p>}
      <div className="grid">
        {learners.map((l) => (
          <button type="button" className="tile" key={l.id} onClick={() => { onPick(l.id); say(`नमस्ते ${l.name} जी। आज पाँच मिनट अभ्यास करें?`) }}>
            <span className="big" aria-hidden="true">{l.symbol}</span>
            {l.name}
          </button>
        ))}
      </div>
      {learners.length < MAX_LEARNERS && (
        <button type="button" className="secondary" onClick={onNew}>＋ नया शिक्षार्थी</button>
      )}
    </section>
  )
}

export function NewLearner({ onCreate, onCancel }) {
  const [step, setStep] = useState('who')
  const [form, setForm] = useState({ symbol: '🥭', name: '' })
  const toNotice = (patch) => {
    setForm({ ...form, ...patch })
    setStep('notice')
    phrase('notice')
  }

  return (
    <section>
      <Back onClick={onCancel} />
      {step === 'who' && (
        <>
          <h2>निशान चुनिए</h2>
          <div className="grid">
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
          <button type="button" className="secondary" onClick={() => toNotice({ ageBand: '18+', guardianConsent: false })}>
            18 या उससे ज़्यादा
          </button>
          <button type="button" className="secondary" onClick={() => setStep('guardian')}>15 से 17</button>
          <p className="note">15 साल से कम उम्र के लिए यह अभ्यास नहीं है।</p>
        </>
      )}
      {step === 'guardian' && (
        <>
          <h2>अभिभावक की सहमति</h2>
          <p>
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
          <p className="statement">{bank.phrases.notice}</p>
          <Speak onClick={() => phrase('notice')} />
          <p className="note">जाँच के लिए आवाज़ इंटरनेट से भेजी जाती है। नाम फ़ोन से बाहर नहीं जाता।</p>
          <Next onClick={() => onCreate({ ...form, name: form.name.trim() || SYMBOLS[form.symbol] })}>
            समझ गए, सहमत
          </Next>
        </>
      )}
    </section>
  )
}

export function Ready({ learner, onStart, onCard, onBack, onRemove }) {
  return (
    <section>
      <Back onClick={onBack} />
      <p className="huge" aria-hidden="true">{learner.symbol}</p>
      <h2>नमस्ते {learner.name} जी</h2>
      <Speak onClick={() => phrase('greeting')} />
      <p className="note">शिक्षक: देख लीजिए कि फ़ोन {learner.name} के हाथ में है।</p>
      <Next onClick={onStart}>{learner.name} का अभ्यास शुरू करें</Next>
      <button type="button" className="secondary" onClick={onCard}>शिक्षक कार्ड</button>
      <button
        type="button" className="link"
        onClick={() => window.confirm(`${learner.name} की सारी प्रगति हटाएँ?`) && onRemove()}
      >
        इस शिक्षार्थी को हटाएँ
      </button>
    </section>
  )
}

const STATE = { more: 'और अभ्यास के बाद पता चलेगा', practise: 'अभ्यास चाहिए', on_track: 'सही राह पर' }
const LEVEL = { start: 'शुरुआत', word: 'शब्द', sentence: 'वाक्य' }
const TASK = {
  word_problem: 'पैसे और सवाल', count_match: 'गिनती', number_series: 'संख्या क्रम', price: 'दाम',
  operation: 'जोड़-घटाव-भाग', units: 'माप', clock: 'घड़ी', clock_24h: '24 घंटे की घड़ी',
}

function Section({ title, result }) {
  return (
    <div className={`card ${result.state}`}>
      <h3>{title} <small>50 अंक</small></h3>
      <p>
        <strong>{STATE[result.state]}</strong>
        {result.pct !== null && ` — पिछले ${result.done} अभ्यास में ${result.pct}% सही`}
      </p>
    </div>
  )
}

export function Card({ learner, passMark, onPassMark, onBack }) {
  const r = readiness(learner.attempts, passMark)
  return (
    <section>
      <Back onClick={onBack} />
      <h2>{learner.symbol} {learner.name} — FLNAT तैयारी</h2>
      <Section title="पढ़ना" result={r.reading} />
      <p className="note">पढ़ने का स्तर: {LEVEL[r.level]}</p>
      <Section title="गणित" result={r.numeracy} />
      <p className="note">आ गया: {r.mastered.map((t) => TASK[t] ?? t).join(', ') || 'अभी कोई नहीं'}</p>
      <div className="card">
        <h3>लिखना <small>50 अंक</small></h3>
        <p><strong>कागज़ पर अभ्यास करें</strong> — यह ऐप लिखना नहीं जाँचता।</p>
      </div>
      <fieldset>
        <legend>पास का निशान (हर भाग में, राज्य के अनुसार)</legend>
        {[33, 50].map((mark) => (
          <label key={mark}>
            <input type="radio" name="mark" checked={passMark === mark} onChange={() => onPassMark(mark)} /> {mark}%
          </label>
        ))}
      </fieldset>
      <p className="note">
        आख़िरी अभ्यास: {r.lastPractised ? new Date(r.lastPractised).toLocaleDateString('hi-IN') : '—'}। यह अभ्यास का
        संकेत है, FLNAT के अंक नहीं।
      </p>
    </section>
  )
}
