// The volunteer's side: every learner at a glance, and one learner's FLNAT readiness in detail.
import { useState } from 'react'

import { SECTION, STATE, LEVEL, TASK } from './labels.js'
import { Back } from './Learners.jsx'
import { MockScores } from './mock.jsx'
import { HoldButton } from './parts.jsx'
import { dailyScores, mockResult, practiceDays, readiness, shareText, week } from './store.js'

const shortDay = (day) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`

function Meter({ label, result }) {
  return (
    <span className={`meter ${result.state}`}>
      <span>{label}</span>
      <span className="track"><span style={{ transform: `scaleX(${(result.pct ?? 0) / 100})` }} /></span>
      <strong>{result.pct === null ? '—' : `${result.pct}%`}</strong>
      <small>{result.state === 'on_track' ? '✓' : result.state === 'practise' ? '↻' : '…'}</small>
    </span>
  )
}

function PassMark({ value, onChange }) {
  return (
    <fieldset>
      <legend>पास का निशान (हर भाग में, राज्य के अनुसार)</legend>
      {[33, 50].map((mark) => (
        <label key={mark}>
          <input type="radio" name="mark" checked={value === mark} onChange={() => onChange(mark)} /> {mark}%
        </label>
      ))}
    </fieldset>
  )
}

export function Dashboard({ learners, passMark, onPassMark, onOpen, onBack }) {
  const rows = learners.map((learner) => ({ learner, ...readiness(learner.attempts, passMark) }))
  const ready = rows.filter((r) => Object.keys(SECTION).every((name) => r[name].state === 'on_track')).length
  const practised = learners.filter((l) => week(l.attempts).some((d) => d.lit)).length

  return (
    <section>
      <Back onClick={onBack} />
      <h2>मेरे शिक्षार्थी</h2>
      <dl className="stats">
        <div><dt>शिक्षार्थी</dt><dd>{learners.length}</dd></div>
        <div><dt>इस हफ़्ते अभ्यास</dt><dd>{practised}</dd></div>
        <div><dt>तीनों भाग सही राह पर</dt><dd>{ready}</dd></div>
      </dl>
      <ul className="roster">
        {rows.map(({ learner, level, lastPractised, ...sections }) => (
          <li key={learner.id}>
            <button type="button" onClick={() => onOpen(learner.id)}>
              <span className="who">
                <span className="medallion small" aria-hidden="true">{learner.symbol}</span>
                <strong>{learner.name}</strong>
                <span className="chip">{LEVEL[level]}</span>
              </span>
              {Object.entries(SECTION).map(([name, label]) => <Meter key={name} label={label} result={sections[name]} />)}
              <small>
                {practiceDays(learner.attempts).length} दिन अभ्यास · आख़िरी:{' '}
                {lastPractised ? new Date(lastPractised).toLocaleDateString('hi-IN') : '—'}
              </small>
            </button>
          </li>
        ))}
      </ul>
      <PassMark value={passMark} onChange={onPassMark} />
      <p className="hint">✓ सही राह पर · ↻ अभ्यास चाहिए · … और अभ्यास के बाद। यह अभ्यास का संकेत है, FLNAT के अंक नहीं।</p>
    </section>
  )
}

// One series, one axis: the share correct on each practice day, against the pass mark.
function Trend({ title, scores, passMark }) {
  const [picked, setPicked] = useState(null)
  if (!scores.length) return null
  const shown = scores[picked ?? scores.length - 1]
  return (
    <figure className="trend">
      <figcaption>
        {title}: रोज़ कितना सही <strong>{shortDay(shown.day)} · {shown.pct}%</strong>
      </figcaption>
      <div className="plot">
        <span className="pass" style={{ bottom: `${passMark}%` }}><span>पास {passMark}%</span></span>
        {scores.map((s, i) => (
          <button
            type="button" key={s.day} aria-label={`${shortDay(s.day)}: ${s.pct}%`} aria-pressed={s === shown}
            onClick={() => setPicked(i)} onPointerEnter={() => setPicked(i)}
          >
            <span style={{ height: `${s.pct}%`, '--i': i }} />
          </button>
        ))}
      </div>
      <div className="axis" aria-hidden="true">{scores.map((s) => <span key={s.day}>{shortDay(s.day)}</span>)}</div>
      <details>
        <summary>तालिका</summary>
        <table>
          <thead><tr><th>दिन</th><th>सही</th></tr></thead>
          <tbody>{scores.map((s) => <tr key={s.day}><td>{shortDay(s.day)}</td><td>{s.pct}%</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  )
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

export function Card({ learner, passMark, onPassMark, onNumerals, onRemove, onBack }) {
  const [shared, setShared] = useState('')
  const r = readiness(learner.attempts, passMark)
  const test = mockResult(learner.attempts, passMark)
  const speeds = learner.attempts.filter((a) => a.task === 'story' && a.wcpm).slice(-5).map((a) => a.wcpm)
  const report = shareText(learner, passMark)

  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ text: report })
      await navigator.clipboard.writeText(report)
      setShared('रिपोर्ट कॉपी हो गई।')
    } catch (error) {
      if (error.name !== 'AbortError') setShared('रिपोर्ट भेज नहीं पाए।')
    }
  }

  return (
    <section>
      <Back onClick={onBack} />
      <span className="medallion" aria-hidden="true">{learner.symbol}</span>
      <h2>{learner.name} — FLNAT तैयारी</h2>
      {Object.entries(SECTION).map(([name, title]) => <Section key={name} title={title} result={r[name]} />)}
      <div className="card">
        <h3>पिछली अभ्यास परीक्षा {test && <small>{new Date(test.at).toLocaleDateString('hi-IN')}</small>}</h3>
        {test ? <MockScores result={test} /> : <p>अभी नहीं हुई। शिक्षार्थी की स्क्रीन पर “अभ्यास परीक्षा” छूइए।</p>}
      </div>
      <p>पढ़ने का स्तर: <span className="chip">{LEVEL[r.level]}</span></p>
      {r.mastered.length > 0 && (
        <p className="chips">आ गया: {r.mastered.map((t) => <span className="chip" key={t}>{TASK[t] ?? t}</span>)}</p>
      )}
      {speeds.length > 0 && (
        <p className="panel">
          कहानी पढ़ने की रफ़्तार (शब्द प्रति मिनट): <strong>{speeds.join(' → ')}</strong>
          <br /><span className="hint">अपनी पिछली रफ़्तार से तुलना के लिए; पास होने का नियम नहीं।</span>
        </p>
      )}
      {Object.entries(SECTION).map(([name, title]) => (
        <Trend key={name} title={title} scores={dailyScores(learner.attempts, name)} passMark={passMark} />
      ))}
      {report ? (
        <>
          <button type="button" className="primary" onClick={share}>रिपोर्ट भेजें (नाम के बिना)</button>
          <p role="status" className="hint">{shared}</p>
        </>
      ) : (
        <p className="hint">18 साल से कम उम्र की रिपोर्ट फ़ोन से बाहर नहीं भेजी जाती।</p>
      )}
      <PassMark value={passMark} onChange={onPassMark} />
      <fieldset>
        <legend>अंक कैसे दिखें</legend>
        {[['intl', '0 1 2 3'], ['deva', '० १ २ ३']].map(([value, sample]) => (
          <label key={value}>
            <input
              type="radio" name="numerals" checked={(learner.numerals ?? 'intl') === value}
              onChange={() => onNumerals(value)}
            />{' '}
            {sample}
          </label>
        ))}
      </fieldset>
      <p className="hint">
        आख़िरी अभ्यास: {r.lastPractised ? new Date(r.lastPractised).toLocaleDateString('hi-IN') : '—'}। यह अभ्यास का
        संकेत है, FLNAT के अंक नहीं।
      </p>
      <HoldButton className="link" ms={1600} confirm={`${learner.name} की सारी प्रगति हटाएँ?`} onDone={onRemove}>
        शिक्षार्थी हटाएँ — दबाकर रखें
      </HoldButton>
    </section>
  )
}
