import { useEffect, useState } from 'react'

import { closeMic, openMic, stopSpeaking } from './audio.js'
import { Home } from './home.jsx'
import { NewLearner, Ready } from './Learners.jsx'
import Session from './Session.jsx'
import { addAttempts, addLearner, load, removeLearner, save, setNumerals } from './store.js'
import { Card, Dashboard } from './Teacher.jsx'

const NO_MIC = ['letter', 'writing'] // activities that are all taps

export default function App() {
  const [db, setDb] = useState(() => load())
  const [screen, setScreen] = useState({ name: 'home' })
  const [unsaved, setUnsaved] = useState(false)
  const learner = db.learners.find((l) => l.id === screen.id)

  useEffect(() => {
    try {
      save(db)
      setUnsaved(false)
    } catch {
      setUnsaved(true)
    }
  }, [db])

  // `extra` is the session's activity, or where the teacher card's back button returns to.
  const go = (name, id = screen.id, extra) => {
    stopSpeaking()
    if (name !== 'session') closeMic()
    setScreen({ name, id, ...extra })
    window.scrollTo(0, 0)
  }
  const setPassMark = (passMark) => setDb({ ...db, passMark })

  const view = () => {
    if (screen.name === 'new') {
      return (
        <NewLearner
          onCancel={() => go('home')}
          onCreate={(details) => {
            const added = addLearner(db, details)
            setDb(added.db)
            go('ready', added.id)
          }}
        />
      )
    }
    if (screen.name === 'teacher') {
      return (
        <Dashboard
          learners={db.learners}
          passMark={db.passMark}
          onPassMark={setPassMark}
          onOpen={(id) => go('card', id, { from: 'teacher' })}
          onBack={() => go('home')}
        />
      )
    }
    if (screen.name === 'home' || !learner) {
      return (
        <Home
          learners={db.learners}
          onPick={(id) => go('ready', id)}
          onNew={() => go('new')}
          onTeacher={() => go('teacher')}
        />
      )
    }
    if (screen.name === 'session') {
      return (
        <Session
          learner={learner}
          activity={screen.activity}
          passMark={db.passMark}
          onAttempts={(attempts) => setDb((current) => addAttempts(current, learner.id, attempts))}
          onCard={() => go('card')}
          onExit={() => go('ready')}
          onHome={() => go('home')}
        />
      )
    }
    if (screen.name === 'card') {
      const back = screen.from ?? 'ready'
      return (
        <Card
          learner={learner}
          passMark={db.passMark}
          onPassMark={setPassMark}
          onNumerals={(value) => setDb(setNumerals(db, learner.id, value))}
          onRemove={() => { setDb(removeLearner(db, learner.id)); go(back === 'teacher' ? 'teacher' : 'home') }}
          onBack={() => go(back)}
        />
      )
    }
    return (
      <Ready
        learner={learner}
        // a refused microphone still allows tap and volunteer-scored practice
        onStart={async (activity) => {
          if (!NO_MIC.includes(activity)) await openMic()
          go('session', learner.id, { activity })
        }}
        onCard={() => go('card')}
        onBack={() => go('home')}
      />
    )
  }

  // the first screen has room to spread out on a wide display
  return (
    <main className={screen.name === 'home' ? 'wide' : undefined}>
      {unsaved && <p role="alert" className="warning">फ़ोन में जगह नहीं है — प्रगति सेव नहीं हो रही।</p>}
      <div className="screen" key={`${screen.name}-${screen.id}`}>{view()}</div>
    </main>
  )
}
