// Writing practice happens on paper: the app says a word, the volunteer judges what was written.
import { useEffect, useState } from 'react'

import bank from '../../content/items.json'
import { phrase, say } from './audio.js'
import { Next, Speak } from './parts.jsx'

export function Dictation({ item, fmt, onRecord, onNext }) {
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [correct, setCorrect] = useState(0)
  const word = item.words[index]
  const dictate = () => say(word.text, `${item.id}-w${index}`)

  // The first word waits for a tap, so the instruction can be heard.
  useEffect(() => { if (index) dictate(); else phrase('write_word') }, [index])

  const judge = (ok) => {
    const total = correct + Number(ok)
    if (index + 1 < item.words.length) {
      setCorrect(total)
      setIndex(index + 1)
      setShown(false)
      return
    }
    onRecord({
      itemId: item.id, section: 'writing', task: 'dictation', correct: total, total: item.words.length, mode: 'volunteer',
    })
    onNext()
  }

  return (
    <>
      <p className="hint">शब्द {fmt(index + 1)} / {fmt(item.words.length)}</p>
      <p>{bank.phrases.write_word}</p>
      <div className="screen flashcard" key={index}>
        <p className="huge" aria-hidden="true">{word.picture}</p>
        <p className="word-card" role="status">{shown ? word.text : '✎ ……'}</p>
      </div>
      <Speak label="शब्द सुनिए" onClick={dictate} />
      {shown ? (
        <div className="volunteer">
          <p>शिक्षक: कागज़ देखकर बताइए</p>
          <button type="button" className="yes" onClick={() => judge(true)}>✓ सही लिखा</button>
          <button type="button" className="again" onClick={() => judge(false)}>↻ अभ्यास चाहिए</button>
        </div>
      ) : (
        <Next onClick={() => setShown(true)}>लिख लिया — शब्द दिखाइए</Next>
      )}
    </>
  )
}
