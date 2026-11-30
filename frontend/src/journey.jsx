// The learner's journey: the level path, a diya for each practice day and the end-of-session rangoli.
import bank from '../../content/items.json'
import { Diya, Rangoli } from './art.jsx'
import { Next } from './parts.jsx'
import { practiceDays, readiness, week } from './store.js'

const STAGES = ['अक्षर', 'शब्द', 'वाक्य', 'कहानी']
const REACHED = { start: 0, word: 1, sentence: 2 }

export function LevelPath({ attempts }) {
  const now = REACHED[readiness(attempts, 33).level]
  return (
    <ol className="path" aria-label="पढ़ने का रास्ता">
      {STAGES.map((stage, i) => (
        <li key={stage} className={i <= now ? 'reached' : ''} aria-current={i === now ? 'step' : undefined}>
          <span aria-hidden="true">{i < now ? '✓' : i + 1}</span>
          {stage}
          {stage === 'कहानी' && <small>जल्द</small>}
        </li>
      ))}
    </ol>
  )
}

// Days are only ever added: a missed day leaves its diya unlit and takes nothing away.
export function DiyaWeek({ attempts, fmt = String }) {
  const total = practiceDays(attempts).length
  return (
    <div className="diyas">
      <ul>
        {week(attempts).map((day) => (
          <li key={day.key} aria-label={`${day.label}: ${day.lit ? 'अभ्यास हुआ' : 'अभ्यास नहीं'}`}>
            <Diya lit={day.lit} />
            <span aria-hidden="true">{day.label}</span>
          </li>
        ))}
      </ul>
      <p className="hint">{total ? `आपने ${fmt(total)} दिन दीया जलाया` : 'आज पहला दीया जलाइए'}</p>
    </div>
  )
}

const RESULT = { word: 'शब्द', sentence: 'वाक्य', tick_cross: 'सही या गलत' }

export function Summary({ learner, today, fmt, onCard, onHome }) {
  return (
    <>
      <div className="celebrate">
        <Rangoli className="draw" />
        <span className="medallion" aria-hidden="true">{learner.symbol}</span>
      </div>
      <h2>{bank.phrases.done}</h2>
      <ul className="results">
        {today.map((a) => (
          <li key={`${a.task}-${a.itemId}`}>
            <span>{RESULT[a.task] ?? 'हिसाब'}</span>
            <strong>
              {a.total > 1 ? `${fmt(a.total)} में से ${fmt(a.correct)}` : a.correct ? '✓ सही' : '↻ फिर करेंगे'}
            </strong>
          </li>
        ))}
      </ul>
      <DiyaWeek attempts={learner.attempts} fmt={fmt} />
      <Next onClick={onHome}>हो गया</Next>
      <button type="button" onClick={onCard}>शिक्षक कार्ड</button>
    </>
  )
}
