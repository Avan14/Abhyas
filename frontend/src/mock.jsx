// How a mock test went: marks out of 50 for each section against the state's pass mark.
import { Next } from './parts.jsx'
import { SECTION } from './labels.js'

export function MockScores({ result }) {
  return (
    <div className="mock">
      <p className="statement">{result.passed ? '✓ तीनों भाग में पास' : '↻ कुछ भाग में और अभ्यास'}</p>
      <ul>
        {Object.entries(SECTION).map(([name, title]) => {
          const { marks, pass } = result.sections[name]
          return (
            <li key={name} className={pass ? 'on_track' : 'practise'}>
              <span>{pass ? '✓' : '↻'} {title}</span>
              <strong>{marks ?? '—'} / 50</strong>
            </li>
          )
        })}
      </ul>
      <p className="hint">
        पास के लिए हर भाग में 50 में से {result.passMarks}। यह अभ्यास के अंक हैं, असली FLNAT के नहीं।
      </p>
    </div>
  )
}

export function MockEnd({ result, onCard, onHome }) {
  return (
    <>
      <h2>अभ्यास परीक्षा पूरी हुई</h2>
      <MockScores result={result} />
      <Next onClick={onHome}>हो गया</Next>
      <button type="button" onClick={onCard}>शिक्षक कार्ड</button>
    </>
  )
}
