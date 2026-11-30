// The first screen: a hero, the learner picker, what the app practises, and the footer.
import { BookIcon, CoinsIcon, HeroArt, PencilIcon } from './art.jsx'
import { say } from './audio.js'
import { HoldButton } from './parts.jsx'
import { MAX_LEARNERS } from './store.js'

const PRACTICE = [
  [BookIcon, 'पढ़ना', 'बोलकर पढ़िए। हर शब्द पर हरा या पीला निशान।'],
  [PencilIcon, 'लिखना', 'सुनकर कागज़ पर लिखिए। शिक्षक जाँचते हैं।'],
  [CoinsIcon, 'गणित', 'पैसे, घड़ी और कैलेंडर के सवाल बोलकर हल कीजिए।'],
]
const HOW = ['अपना निशान छूइए', 'बटन दबाकर बोलिए', 'शिक्षक के साथ प्रगति देखिए']

export function Home({ learners, onPick, onNew, onTeacher }) {
  const pick = (l) => {
    onPick(l.id)
    say(`नमस्ते ${l.name} जी। आज पाँच मिनट अभ्यास करें?`) // after onPick, which silences the last screen
  }
  return (
    <section className="home">
      <div className="hero">
        <div className="toran" aria-hidden="true" />
        <div className="hero-words">
          <h1>अभ्यास</h1>
          <p className="tagline">हर दिन थोड़ा, भरोसा ज़्यादा</p>
          <p className="lede">पढ़ना, लिखना और हिसाब — अपनी आवाज़ में अभ्यास</p>
        </div>
        <HeroArt />
      </div>

      <div className="picker">
        {learners.length > 0 && <h2>अपना निशान छूइए</h2>}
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
      </div>

      <div className="practice">
        <h2>किसका अभ्यास होगा</h2>
        <ul>
          {PRACTICE.map(([Icon, title, line]) => (
            <li key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{line}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="how">
        <h2>कैसे चलता है</h2>
        <ol>
          {HOW.map((step, i) => (
            <li key={step}><span aria-hidden="true">{i + 1}</span>{step}</li>
          ))}
        </ol>
      </div>

      <footer className="footer">
        <div>
          <p className="footer-name">अभ्यास</p>
          <p>FLNAT की तैयारी के लिए रोज़ का अभ्यास। यहाँ के अंक असली परीक्षा के अंक नहीं हैं।</p>
        </div>
        <div>
          <h2>आपकी जानकारी</h2>
          <ul>
            <li>लॉगिन या OTP नहीं।</li>
            <li>नाम और अंक इसी फ़ोन में रहते हैं।</li>
            <li>आवाज़ जाँच के लिए इंटरनेट पर भेजी जाती है। ऐप उसे सेव नहीं करता।</li>
            <li>इंटरनेट न हो तो शिक्षक पढ़ना जाँच सकते हैं।</li>
          </ul>
        </div>
        <p className="fine">
          यह सरकारी ऐप नहीं है; ULLAS, NIOS या NCERT से इसका औपचारिक संबंध नहीं है। आवाज़ और आवाज़ पहचान: Sarvam AI।
        </p>
      </footer>
    </section>
  )
}
