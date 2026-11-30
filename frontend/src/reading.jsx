// The reading steps: letters, words, sentences, stories and the questions after them.
// A speech failure never blocks them: after two misses, or with no network, the volunteer scores.
// In a mock test (`mock`) nothing says whether an answer was right, and there is one try.
import { useEffect, useState } from 'react'

import bank from '../../content/items.json'
import { phrase, say } from './audio.js'
import { MicButton, Next, Speak } from './parts.jsx'
import { storySummary } from './plan.js'
import { MAX_FAILS, useScoring } from './useScoring.js'

const AUTO_MS = 1600 // long enough to hear the praise
// Same word boundaries as split_words() in backend/reading.py.
const splitWords = (text) => text.match(/[^\s।॥.,!?;:"'()[\]\-–—…‘’“”/]+(?:[.,:]\d+)*/g)
const reading = (item, task, rest) => ({ itemId: item.id, section: 'reading', task, ...rest })

export function Words({ item, fmt, mock, onRecord, onNext }) {
  const [index, setIndex] = useState(0)
  const [marks, setMarks] = useState([])
  const [label, setLabel] = useState(null)
  const [fails, setFails] = useState(0)
  const [stay, setStay] = useState(false) // the learner asked to hear it again
  const asr = useScoring('reading', item.id)
  const word = item.words[index]
  const byVolunteer = asr.down || fails >= MAX_FAILS
  const auto = Boolean(label) && !stay && (mock || label === 'CORRECT')

  useEffect(() => { phrase('read_word') }, [index])
  // A correctly read word moves on by itself; anything else waits for a tap.
  useEffect(() => {
    if (!auto) return undefined
    const timer = setTimeout(() => accept(), AUTO_MS)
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
    onRecord(reading(item, 'word', {
      correct, total: all.length, ...(!mock && { passed: correct >= 4 }),
      mode: all.some((m) => m.mode === 'volunteer') ? 'volunteer' : 'asr',
    }))
    onNext()
  }
  // Amber counts in practice, never in a test.
  const accept = () => finishWord(!mock || label === 'CORRECT', 'asr')

  const hear = async (clip) => {
    const result = await asr.run(clip, { word_index: index, ...(mock && { mode: 'mock' }) })
    if (result.status === 'SCORED') {
      const heard = result.words[0].label
      setLabel(heard)
      if (mock) phrase('saved')
      else if (heard === 'CORRECT') phrase('well_done')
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
        <p className={`word-card ${mock ? '' : label ?? ''}`}>{word.text}</p>
      </div>
      {!mock && <Speak onClick={() => { setStay(true); say(word.text, `${item.id}-w${index}`) }} />}
      {label ? (
        <>
          <p role="status">{mock ? 'ठीक है' : label === 'CORRECT' ? '✓ सही' : '↻ एक बार और सुनिए'}</p>
          <Next autoMs={auto ? AUTO_MS : undefined} onClick={accept} />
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

// One line read aloud. onDone gets how it went, scored by the app or the volunteer.
function ReadLine({ text, clip, itemId, fields, fmt, mock, onDone }) {
  const words = splitWords(text)
  const [result, setResult] = useState(null)
  const [tries, setTries] = useState(0)
  const [fails, setFails] = useState(0)
  const [marked, setMarked] = useState(null) // the volunteer's set of words that need practice
  const asr = useScoring('reading', itemId)
  const needsVolunteer = !marked && !result && (asr.down || fails >= MAX_FAILS)

  useEffect(() => { if (needsVolunteer) setMarked(new Set()) }, [needsVolunteer])

  const hear = async (recording) => {
    const response = await asr.run(recording, { ...fields, ...(mock && { mode: 'mock' }) })
    if (response.status === 'SCORED') {
      setResult(response)
      setTries(tries + 1)
      if (mock) return phrase('saved')
      const weak = response.words.find((w) => w.label !== 'CORRECT')
      const praise = response.correct * 2 >= words.length ? 'बहुत बढ़िया!' : 'अच्छी कोशिश!'
      say(`${praise} ${words.length} में से ${response.correct} शब्द सही।${weak ? ` ${weak.ref} एक बार सुनिए।` : ''}`)
    } else if (response.status !== 'ASR_UNAVAILABLE') {
      setFails(fails + 1)
      phrase('no_speech')
    }
  }

  const tap = (i) => {
    if (!marked) return mock ? undefined : say(words[i], `${clip}-w${i}`)
    const next = new Set(marked)
    if (!next.delete(i)) next.add(i)
    setMarked(next)
  }

  // Volunteer correction starts from what the app marked as needing practice.
  const correct = () => setMarked(new Set(result.words.filter((w) => w.label !== 'CORRECT').map((w) => w.i)))

  const finish = () => {
    const unclear = () => result.words.filter((w) => w.label !== 'CORRECT').length
    const missed = marked ? marked.size : mock ? unclear() : result.missed
    const timed = marked ? [] : result.words.filter((w) => w.start !== undefined)
    onDone({
      total: words.length,
      correct: words.length - missed,
      read: result?.correct ?? 0,
      pauses: marked ? null : result.long_pauses,
      seconds: timed.length > 1 ? timed.at(-1).end - timed[0].start : null,
      wcpm: marked ? null : result.wcpm,
      passed: marked ? missed <= 3 : result.level_pass,
      mode: marked ? 'volunteer' : 'asr',
      overridden: Boolean(marked && result),
    })
  }

  const stateOf = (i) => (marked ? (marked.has(i) ? 'CLOSE' : 'CORRECT') : mock ? undefined : result?.words[i]?.label)

  return (
    <>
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
      {!mock && <Speak label="पूरा वाक्य सुनिए" onClick={() => say(text, clip)} />}
      {marked ? (
        <div className="volunteer">
          <p>शिक्षक: जिन शब्दों में अभ्यास चाहिए, उन्हें छूइए</p>
          <Next onClick={finish}>हो गया</Next>
        </div>
      ) : (
        <>
          {fails > 0 && !result && <p role="status">{bank.phrases.no_speech}</p>}
          {result && (
            <p role="status">
              {mock ? 'ठीक है' : `${fmt(words.length)} में से ${fmt(result.correct)} शब्द सही। किसी भी शब्द को छूकर सुनिए।`}
            </p>
          )}
          {tries < (mock ? 1 : 2) && !asr.down && <MicButton busy={asr.busy} onClip={hear} onFail={asr.markDown} />}
          {result && !asr.busy && (
            <>
              <Next onClick={finish} />
              {!mock && <button type="button" className="link" onClick={correct}>✎ शिक्षक सुधारें</button>}
            </>
          )}
        </>
      )}
    </>
  )
}

export function Sentence({ item, fmt, mock, onRecord, onNext }) {
  useEffect(() => { phrase('read_sentence') }, [])
  const done = ({ correct, total, mode, passed, wcpm, overridden }) => {
    onRecord(reading(item, 'sentence', { correct, total, mode, wcpm, overridden, ...(!mock && { passed }) }))
    onNext()
  }
  return (
    <>
      <p className="huge" aria-hidden="true">{item.picture}</p>
      <ReadLine text={item.ref_text} clip={item.id} itemId={item.id} fmt={fmt} mock={mock} onDone={done} />
    </>
  )
}

// A story is read a sentence at a time, so a slow reader is never cut off.
export function Story({ item, fmt, onRecord, onNext }) {
  const [lines, setLines] = useState([])
  const at = lines.length

  useEffect(() => { phrase('read_story') }, [])

  const done = (line) => {
    const all = [...lines, line]
    if (all.length < item.sentences.length) return setLines(all)
    onRecord(reading(item, 'story', storySummary(all)))
    onNext()
  }

  return (
    <>
      <p className="huge" aria-hidden="true">{item.picture}</p>
      <p className="story">
        {item.sentences.map((sentence, i) => (
          <span key={sentence} className={i < at ? 'read' : i === at ? 'now' : ''}>{sentence} </span>
        ))}
      </p>
      <p className="hint">वाक्य {fmt(at + 1)} / {fmt(item.sentences.length)}</p>
      <div className="screen stack" key={at}>
        <ReadLine
          text={item.sentences[at]} clip={`${item.id}-s${at}`} itemId={item.id} fields={{ sentence_index: at }}
          fmt={fmt} onDone={done}
        />
      </div>
    </>
  )
}

export function Check({ item, mock, onRecord, onNext }) {
  const { statement, answer } = item.comprehension
  const [picked, setPicked] = useState(null)
  const ask = () => say(`${statement} ${bank.phrases.true_or_false}`, `${item.id}-q`)

  useEffect(ask, [])

  const pick = (choice) => {
    onRecord(reading(item, 'tick_cross', { correct: Number(choice === answer), total: 1, mode: 'tap' }))
    if (mock) {
      phrase('saved')
      return onNext()
    }
    setPicked(choice)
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

export function Question({ item, onRecord, onNext }) {
  const { text, choices, answer } = item.question
  const [picked, setPicked] = useState(null)
  const ask = () => say(text, `${item.id}-q`)

  useEffect(ask, [])

  const pick = (i) => {
    setPicked(i)
    onRecord(reading(item, 'story_question', { correct: Number(i === answer), total: 1, mode: 'tap' }))
    if (i === answer) phrase('correct')
    else say(`कोई बात नहीं। सही जवाब है: ${choices[answer].text}।`)
  }

  return (
    <>
      <p className="panel">{item.sentences.join(' ')}</p>
      <p className="statement">{text}</p>
      <Speak onClick={ask} />
      <div className="grid three">
        {choices.map((choice, i) => (
          <button
            type="button" className={`tile${picked !== null && i === answer ? ' CORRECT' : ''}`} key={choice.text}
            disabled={picked !== null} aria-pressed={picked === i} onClick={() => pick(i)}
          >
            <span className="big" aria-hidden="true">{choice.picture}</span>
            {choice.text}
          </button>
        ))}
      </div>
      {picked !== null && (
        <>
          <p role="status" className="statement">{picked === answer ? '✓ सही जवाब' : `कोई बात नहीं। सही जवाब: ${choices[answer].text}`}</p>
          <Next onClick={onNext} />
        </>
      )}
    </>
  )
}

const shuffled = (list) => list.map((value) => [Math.random(), value]).sort((a, b) => a[0] - b[0]).map(([, value]) => value)

// "Touch म": beginners find each letter by ear. Only a first-tap hit counts.
export function Letters({ item, onRecord, onNext }) {
  const [order] = useState(() => shuffled(item.letters.map((_, i) => i)))
  const [round, setRound] = useState(0)
  const [wrong, setWrong] = useState([])
  const [found, setFound] = useState(false)
  const [score, setScore] = useState(0)
  const target = order[round]
  const letter = item.letters[target]
  const ask = () => say(`${letter} ${bank.phrases.touch_letter}`, `${item.id}-t${target}`)

  useEffect(() => { ask() }, [round])
  useEffect(() => {
    if (!found) return undefined
    const timer = setTimeout(() => {
      if (round + 1 < order.length) {
        setRound(round + 1)
        setWrong([])
        setFound(false)
        return
      }
      onRecord(reading(item, 'letter', { correct: score, total: order.length, passed: score >= 4, mode: 'tap' }))
      onNext()
    }, 1300)
    return () => clearTimeout(timer)
  }, [found])

  const pick = (i) => {
    if (found) return
    if (i === target) {
      setFound(true)
      if (!wrong.length) setScore(score + 1)
      return phrase('well_done')
    }
    setWrong([...wrong, i])
    say(`यह ${item.letters[i]} है। ${letter} को छूइए।`)
  }

  const classOf = (i) => {
    if (found && i === target) return 'CORRECT'
    if (wrong.includes(i)) return 'CLOSE'
    return wrong.length > 1 && i === target ? 'show' : '' // after two misses, point it out
  }

  return (
    <>
      <p className="hint">अक्षर {round + 1} / {order.length}</p>
      <p className="statement">सुनिए और अक्षर छूइए</p>
      <Speak onClick={ask} />
      <div className="letters">
        {item.letters.map((l, i) => (
          <button type="button" key={l} className={classOf(i)} onClick={() => pick(i)}>{l}</button>
        ))}
      </div>
      <p role="status">{found ? '✓ सही' : wrong.length ? '↻ फिर से सुनिए' : ''}</p>
    </>
  )
}
