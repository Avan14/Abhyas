// One short practice session: five words, one sentence with a check, one spoken sum.
// A speech failure never blocks it: after two misses, or with no network, taps take over.
import { useEffect, useState } from 'react'

import bank from '../../content/items.json'
import { score } from './api.js'
import { phrase, say } from './audio.js'
import { Summary } from './journey.jsx'
import { MicButton, Next, Speak } from './parts.jsx'
import { numerals, pickNext } from './store.js'

const MAX_FAILS = 2
const AUTO_MS = 1600 // long enough to hear the praise
// Same word boundaries as split_words() in backend/reading.py.
const splitWords = (text) => text.match(/[^\s।॥.,!?;:"'()[\]\-–—…‘’“”/]+(?:[.,:]\d+)*/g)

function useScoring(kind, itemId) {
  const [busy, setBusy] = useState(false)
  const [down, setDown] = useState(!navigator.onLine)
  const run = async (clip, wordIndex) => {
    setBusy(true)
    const result = await score(kind, itemId, clip, wordIndex)
    setBusy(false)
    if (result.status === 'ASR_UNAVAILABLE') setDown(true)
    return result
  }
  return { busy, down, run, markDown: () => setDown(true) }
}

function Words({ item, fmt, onRecord, onNext }) {
  const [index, setIndex] = useState(0)
  const [marks, setMarks] = useState([])
  const [label, setLabel] = useState(null)
  const [fails, setFails] = useState(0)
  const [stay, setStay] = useState(false) // the learner asked to hear it again
  const asr = useScoring('reading', item.id)
  const word = item.words[index]
  const byVolunteer = asr.down || fails >= MAX_FAILS
  const auto = label === 'CORRECT' && !stay

  useEffect(() => { phrase('read_word') }, [index])
  // A correctly read word moves on by itself; anything else waits for a tap.
  useEffect(() => {
    if (!auto) return undefined
    const timer = setTimeout(() => finishWord(true, 'asr'), AUTO_MS)
    return () => clearTimeout(timer)
  }, [auto])

  const finishWord = (ok, mode) => {
    const all = [...marks, { ok, mode }]
    if (all.length < item.words.length) {
      setMarks(all)
      setIndex(index + 1)
      setLabel(null)
      setFails(0)
      setStay(false)
      return
    }
    const correct = all.filter((m) => m.ok).length
    onRecord({
      itemId: item.id, section: 'reading', task: 'word', correct, total: all.length, passed: correct >= 4,
      mode: all.some((m) => m.mode === 'volunteer') ? 'volunteer' : 'asr',
    })
    onNext()
  }

  const hear = async (clip) => {
    const result = await asr.run(clip, index)
    if (result.status === 'SCORED') {
      setLabel(result.words[0].label)
      if (result.words[0].label === 'CORRECT') phrase('well_done')
      else say(word.text, `${item.id}-w${index}`) // let them hear it once more
    } else if (result.status !== 'ASR_UNAVAILABLE') {
      setFails(fails + 1)
      phrase('no_speech')
    }
  }

  return (
    <>
      <p className="hint">शब्द {fmt(index + 1)} / {fmt(item.words.length)}</p>
      <div className="screen flashcard" key={index}>
        <p className="huge" aria-hidden="true">{word.picture}</p>
        <p className={`word-card ${label ?? ''}`}>{word.text}</p>
      </div>
      <Speak onClick={() => { setStay(true); say(word.text, `${item.id}-w${index}`) }} />
      {label ? (
        <>
          <p role="status">{label === 'CORRECT' ? '✓ सही' : '↻ एक बार और सुनिए'}</p>
          <Next autoMs={auto ? AUTO_MS : undefined} onClick={() => finishWord(true, 'asr')} />
        </>
      ) : byVolunteer ? (
        <div className="volunteer">
          <p>शिक्षक: सुनकर बताइए</p>
          <button type="button" className="yes" onClick={() => finishWord(true, 'volunteer')}>✓ सही पढ़ा</button>
          <button type="button" className="again" onClick={() => finishWord(false, 'volunteer')}>↻ अभ्यास चाहिए</button>
        </div>
      ) : (
        <>
          {fails > 0 && <p role="status">{bank.phrases.no_speech}</p>}
          <MicButton key={index} busy={asr.busy} onClip={hear} onFail={asr.markDown} />
        </>
      )}
    </>
  )
}

const WORD_STATE = { CORRECT: 'सही', CLOSE: 'फिर से', MISSED: 'सुनाई नहीं दिया' }

function Sentence({ item, fmt, onRecord, onNext }) {
  const words = splitWords(item.ref_text)
  const [result, setResult] = useState(null)
  const [tries, setTries] = useState(0)
  const [fails, setFails] = useState(0)
  const [marked, setMarked] = useState(null) // the volunteer's set of words that need practice
  const asr = useScoring('reading', item.id)
  const needsVolunteer = !marked && !result && (asr.down || fails >= MAX_FAILS)

  useEffect(() => { phrase('read_sentence') }, [])
  useEffect(() => { if (needsVolunteer) setMarked(new Set()) }, [needsVolunteer])

  const hear = async (clip) => {
    const response = await asr.run(clip)
    if (response.status === 'SCORED') {
      setResult(response)
      setTries(tries + 1)
      const weak = response.words.find((w) => w.label !== 'CORRECT')
      const praise = response.correct * 2 >= words.length ? 'बहुत बढ़िया!' : 'अच्छी कोशिश!'
      say(`${praise} ${words.length} में से ${response.correct} शब्द सही।${weak ? ` ${weak.ref} एक बार सुनिए।` : ''}`)
    } else if (response.status !== 'ASR_UNAVAILABLE') {
      setFails(fails + 1)
      phrase('no_speech')
    }
  }

  const tap = (i) => {
    if (!marked) return say(words[i], `${item.id}-w${i}`)
    const next = new Set(marked)
    if (!next.delete(i)) next.add(i)
    setMarked(next)
  }

  // Volunteer correction starts from what the app marked as needing practice.
  const correct = () => setMarked(new Set(result.words.filter((w) => w.label !== 'CORRECT').map((w) => w.i)))

  const finish = () => {
    const missed = marked ? marked.size : result.missed
    onRecord({
      itemId: item.id, section: 'reading', task: 'sentence', correct: words.length - missed, total: words.length,
      passed: marked ? missed <= 3 : result.level_pass, mode: marked ? 'volunteer' : 'asr',
      ...(result && { wcpm: result.wcpm, overridden: Boolean(marked) }),
    })
    onNext()
  }

  const stateOf = (i) => (marked ? (marked.has(i) ? 'CLOSE' : 'CORRECT') : result?.words[i]?.label)

  return (
    <>
      <p className="huge" aria-hidden="true">{item.picture}</p>
      <p className="sentence">
        {words.map((word, i) => (
          <button
            type="button" key={i} className={stateOf(i) ?? ''} onClick={() => tap(i)} style={{ '--i': i }}
            aria-label={stateOf(i) ? `${word}, ${WORD_STATE[stateOf(i)]}` : word}
            aria-pressed={marked ? marked.has(i) : undefined}
          >
            {word}
          </button>
        ))}
      </p>
      <Speak label="पूरा वाक्य सुनिए" onClick={() => say(item.ref_text, item.id)} />
      {marked ? (
        <div className="volunteer">
          <p>शिक्षक: जिन शब्दों में अभ्यास चाहिए, उन्हें छूइए</p>
          <Next onClick={finish}>हो गया</Next>
        </div>
      ) : (
        <>
          {fails > 0 && !result && <p role="status">{bank.phrases.no_speech}</p>}
          {result && <p role="status">{fmt(words.length)} में से {fmt(result.correct)} शब्द सही। किसी भी शब्द को छूकर सुनिए।</p>}
          {tries < 2 && !asr.down && <MicButton busy={asr.busy} onClip={hear} onFail={asr.markDown} />}
          {result && !asr.busy && (
            <>
              <Next onClick={finish} />
              <button type="button" className="link" onClick={correct}>✎ शिक्षक सुधारें</button>
            </>
          )}
        </>
      )}
    </>
  )
}

function Check({ item, onRecord, onNext }) {
  const { statement, answer } = item.comprehension
  const [picked, setPicked] = useState(null)
  const ask = () => say(`${statement} ${bank.phrases.true_or_false}`, `${item.id}-q`)

  useEffect(ask, [])

  const pick = (choice) => {
    setPicked(choice)
    onRecord({
      itemId: item.id, section: 'reading', task: 'tick_cross', correct: Number(choice === answer), total: 1, mode: 'tap',
    })
    if (choice === answer) phrase('correct')
    else say(`कोई बात नहीं। सही जवाब है: ${answer ? 'सही' : 'गलत'}।`)
  }

  return (
    <>
      <p className="hint">पढ़ा हुआ वाक्य: {item.ref_text}</p>
      <p className="statement">{statement}</p>
      <Speak onClick={ask} />
      {picked === null ? (
        <div className="pair">
          <button type="button" className="tile" onClick={() => pick(true)}><span className="big">✓</span>सही</button>
          <button type="button" className="tile" onClick={() => pick(false)}><span className="big">✗</span>गलत</button>
        </div>
      ) : (
        <>
          <p role="status" className="statement">
            {picked === answer ? '✓ सही जवाब' : `कोई बात नहीं। यह वाक्य ${answer ? 'सही' : 'गलत'} है।`}
          </p>
          <Next onClick={onNext} />
        </>
      )}
    </>
  )
}

function Sum({ item, fmt, onRecord, onNext }) {
  const { type, value: answer } = item.answer
  const show = (value) => fmt(type === 'amount' ? `₹${value}` : value)
  const spoken = (value) => (type === 'amount' ? `${value} रुपये` : String(value))
  const [heard, setHeard] = useState(null)
  const [fails, setFails] = useState(0)
  const [done, setDone] = useState(null)
  const [bridgeRead, setBridgeRead] = useState(null)
  const asr = useScoring('numeracy', item.id)
  const ask = () => say(item.prompt_text, item.id)

  useEffect(ask, [])

  const retry = (key) => {
    setHeard(null)
    setFails(fails + 1)
    phrase(fails + 1 >= MAX_FAILS ? 'pick_answer' : key)
  }

  // Nothing is scored until the learner confirms the read-back or taps a choice.
  const settle = (correct, mode) => {
    onRecord({
      itemId: item.id, section: 'numeracy', task: item.flnat_task, correct: Number(correct), total: 1, mode,
      confirmed: true,
    })
    setDone({ correct })
    if (correct) phrase('correct')
    else say(`कोई बात नहीं। सही जवाब ${spoken(answer)} है।`)
  }

  const hear = async (clip) => {
    const result = await asr.run(clip)
    if (result.status === 'HEARD') {
      setHeard(result)
      say(`आपने कहा ${spoken(result.value)}। सही?`)
    } else if (result.status !== 'ASR_UNAVAILABLE') retry('no_speech')
  }

  const readBridge = async (clip) => {
    const result = await asr.run(clip)
    if (result.status === 'ASR_UNAVAILABLE') return
    if (result.status !== 'HEARD') return phrase('no_speech') // not heard is not wrong
    setBridgeRead(result.is_correct)
    if (result.is_correct) phrase('number_read')
    else say(`यह ${answer} है।`)
  }

  return (
    <>
      <p className="picture" aria-hidden="true">{fmt(item.picture)}</p>
      {item.notes && (
        <p className="notes" aria-label={`${item.notes.length} नोट`}>
          {item.notes.map((note, i) => <span key={i} style={{ '--i': i }}>{fmt(`₹${note}`)}</span>)}
        </p>
      )}
      <p className="statement">{fmt(item.prompt_text)}</p>
      <Speak onClick={ask} />
      {done ? (
        <>
          <p role="status" className="statement">
            {done.correct ? '✓ सही जवाब' : `कोई बात नहीं। सही जवाब ${show(answer)} है।`}
          </p>
          {item.bridge && (
            <div className="bridge">
              <p className="sum">{fmt(item.bridge)}</p>
              {!asr.down && bridgeRead === null && (
                <>
                  <p>{bank.phrases.read_number}</p>
                  <MicButton busy={asr.busy} onClip={readBridge} onFail={asr.markDown} />
                </>
              )}
              {bridgeRead !== null && <p role="status">{bridgeRead ? '✓ शाबाश!' : `यह ${fmt(answer)} है।`}</p>}
            </div>
          )}
          <Next onClick={onNext} />
        </>
      ) : heard ? (
        <div role="status">
          <p>आपने कहा</p>
          <p className="huge">{show(heard.value)}</p>
          <p>सही?</p>
          <div className="pair">
            <button type="button" className="tile" onClick={() => settle(heard.is_correct, 'asr')}>
              <span className="big">✓</span>हाँ
            </button>
            <button type="button" className="tile" onClick={() => retry('say_again')}>
              <span className="big">✗</span>नहीं
            </button>
          </div>
        </div>
      ) : asr.down || fails >= MAX_FAILS ? (
        <>
          <p>{bank.phrases.pick_answer}</p>
          <div className="grid">
            {item.choices.map((choice) => (
              <button type="button" className="tile choice" key={choice} onClick={() => settle(choice === answer, 'tap')}>
                {show(choice)}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          {fails > 0 && <p role="status">फिर से बोलिए।</p>}
          <MicButton busy={asr.busy} onClip={hear} onFail={asr.markDown} />
        </>
      )}
    </>
  )
}

export default function Session({ learner, onAttempt, onCard, onExit, onHome }) {
  // Chosen once, so recording a score does not swap the item on screen.
  const [plan] = useState(() => {
    const next = (items) => pickNext(items, learner.attempts)
    return {
      words: next(bank.reading.filter((i) => i.level === 'word')),
      sentence: next(bank.reading.filter((i) => i.level === 'sentence')),
      sum: next(bank.numeracy),
    }
  })
  const [step, setStep] = useState(0)
  const [today, setToday] = useState([])
  const props = {
    fmt: (value) => numerals(value, learner.numerals),
    onRecord: (attempt) => { setToday((done) => [...done, attempt]); onAttempt(attempt) },
    onNext: () => { setStep((s) => s + 1); window.scrollTo(0, 0) },
  }
  const steps = [
    <Words item={plan.words} {...props} />,
    <Sentence item={plan.sentence} {...props} />,
    <Check item={plan.sentence} {...props} />,
    <Sum item={plan.sum} {...props} />,
  ]
  const finished = step === steps.length

  useEffect(() => { if (finished) phrase('done') }, [finished])

  return (
    <section>
      <header>
        <button type="button" className="back" onClick={onExit}>✕ बंद करें</button>
        <span
          className="steps" role="progressbar" aria-label="अभ्यास की प्रगति"
          aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={step}
        >
          {steps.map((_, i) => <i key={i} className={i < step ? 'done' : i === step ? 'now' : ''} />)}
        </span>
      </header>
      <div className="screen stack" key={step}>
        {finished ? (
          <Summary learner={learner} today={today} fmt={props.fmt} onCard={onCard} onHome={onHome} />
        ) : steps[step]}
      </div>
    </section>
  )
}
