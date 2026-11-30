// Runs one activity step by step: the daily practice, a single stage of the path, or a mock test.
import { useEffect, useState } from 'react'

import bank from '../../content/items.json'
import { phrase } from './audio.js'
import { Summary } from './journey.jsx'
import { SECTION } from './labels.js'
import { MockEnd } from './mock.jsx'
import { buildPlan } from './plan.js'
import { Check, Letters, Question, Sentence, Story, Words } from './reading.jsx'
import { mockResult, numerals } from './store.js'
import { Sum } from './sum.jsx'
import { Dictation } from './writing.jsx'

const STEPS = {
  letter: Letters, word: Words, sentence: Sentence, check: Check, story: Story, question: Question,
  writing: Dictation, sum: Sum,
}
const SECTION_OF = { writing: 'writing', sum: 'numeracy' } // every other step is reading

export default function Session({ learner, activity, passMark, onAttempts, onCard, onExit, onHome }) {
  // Chosen once, so recording a score does not swap the item on screen.
  const [plan] = useState(() => buildPlan(activity, bank, learner.attempts))
  const [stamp] = useState(() => Date.now())
  const [step, setStep] = useState(0)
  const [today, setToday] = useState([])
  const mock = activity === 'mock'
  const finished = step === plan.length
  const fmt = (value) => numerals(value, learner.numerals)

  // Practice is saved as it happens. A mock test counts only when finished.
  const record = (attempt) => {
    const kept = mock ? { ...attempt, mock: stamp } : attempt
    setToday((done) => [...done, kept])
    if (!mock) onAttempts([kept])
  }
  const next = () => {
    setStep((s) => s + 1)
    window.scrollTo(0, 0)
  }
  const exit = () => {
    if (!mock || finished || window.confirm('परीक्षा अधूरी है, यह सेव नहीं होगी। बंद करें?')) onExit()
  }

  useEffect(() => { if (mock) phrase('test_start') }, [])
  useEffect(() => {
    if (!finished) return
    if (mock) onAttempts(today)
    phrase('done')
  }, [finished])

  const Step = finished ? null : STEPS[plan[step].type]

  return (
    <section>
      <header>
        <button type="button" className="back" onClick={exit}>✕ बंद करें</button>
        <span
          className="steps" role="progressbar" aria-label="अभ्यास की प्रगति"
          aria-valuemin={0} aria-valuemax={plan.length} aria-valuenow={step}
        >
          {plan.map((_, i) => <i key={i} className={i < step ? 'done' : i === step ? 'now' : ''} />)}
        </span>
      </header>
      <div className="screen stack" key={step}>
        {!finished ? (
          <>
            {mock && <p><span className="chip">{SECTION[SECTION_OF[plan[step].type] ?? 'reading']}</span></p>}
            <Step item={plan[step].item} fmt={fmt} mock={mock} onRecord={record} onNext={next} />
          </>
        ) : mock ? (
          <MockEnd result={mockResult(today, passMark)} onCard={onCard} onHome={onHome} />
        ) : (
          <Summary learner={learner} today={today} fmt={fmt} onCard={onCard} onHome={onHome} />
        )}
      </div>
    </section>
  )
}
