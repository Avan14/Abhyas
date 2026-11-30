// A spoken sum, read back and confirmed before it counts, with its drawn clock or calendar.
import { useEffect, useState } from 'react'

import bank from '../../content/items.json'
import { phrase, say } from './audio.js'
import { MicButton, Next, Speak } from './parts.jsx'
import { calendarWeeks } from './plan.js'
import { MAX_FAILS, useScoring } from './useScoring.js'

const WEEKDAYS = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि']
const NUMBERS = Array.from({ length: 12 }, (_, i) => i + 1)

// A point on the clock face, `turn` degrees clockwise from twelve.
const point = (turn, radius) => [radius * Math.sin((turn * Math.PI) / 180), -radius * Math.cos((turn * Math.PI) / 180)]

function Hand({ turn, length, width }) {
  const [x, y] = point(turn, length)
  return <line x2={x} y2={y} strokeWidth={width} />
}

// The label must not say the time: reading it is the question.
function Clock({ time, fmt }) {
  const [hour, minute] = time.split(':').map(Number)
  return (
    <svg className="clock" viewBox="-100 -100 200 200" role="img" aria-label="घड़ी की तस्वीर">
      <circle className="face" r="95" />
      {NUMBERS.map((n) => {
        const [x, y] = point(n * 30, 74)
        return <text key={n} x={x} y={y}>{fmt(n)}</text>
      })}
      <g className="hands">
        <Hand turn={((hour % 12) + minute / 60) * 30} length={42} width={9} />
        <Hand turn={minute * 6} length={60} width={5} />
      </g>
      <circle className="pin" r="6" />
    </svg>
  )
}

function Calendar({ month, fmt }) {
  const [year, m] = month.split('-').map(Number)
  return (
    <table className="calendar">
      <caption>{fmt(new Date(year, m - 1, 1).toLocaleDateString('hi-IN', { month: 'long', year: 'numeric' }))}</caption>
      <thead><tr>{WEEKDAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
      <tbody>
        {calendarWeeks(month).map((week, i) => (
          <tr key={i}>{week.map((day, column) => <td key={column}>{day && fmt(day)}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

export function Sum({ item, fmt, mock, onRecord, onNext }) {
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
    if (mock) {
      phrase('saved')
      return onNext()
    }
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
      {item.picture && <p className="picture" aria-hidden="true">{fmt(item.picture)}</p>}
      {item.clock && <Clock time={item.clock} fmt={fmt} />}
      {item.calendar && <Calendar month={item.calendar} fmt={fmt} />}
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
