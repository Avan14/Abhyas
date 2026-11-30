import { useEffect, useState } from 'react'

import { closeMic, openMic, stopSpeaking } from './audio.js'
import { Card, Home, NewLearner, Ready } from './Learners.jsx'
import Session from './Session.jsx'
import { addAttempt, addLearner, load, removeLearner, save } from './store.js'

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

  const go = (name, id = screen.id) => {
    stopSpeaking()
    if (name !== 'session') closeMic()
    setScreen({ name, id })
  }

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
    if (screen.name === 'home' || !learner) return <Home learners={db.learners} onPick={(id) => go('ready', id)} onNew={() => go('new')} />
    if (screen.name === 'session') {
      return (
        <Session
          learner={learner}
          onAttempt={(attempt) => setDb((current) => addAttempt(current, learner.id, attempt))}
          onCard={() => go('card')}
          onExit={() => go('ready')}
        />
      )
    }
    if (screen.name === 'card') {
      return (
        <Card
          learner={learner}
          passMark={db.passMark}
          onPassMark={(passMark) => setDb({ ...db, passMark })}
          onBack={() => go('ready')}
        />
      )
    }
    return (
      <Ready
        learner={learner}
        // a refused microphone still allows tap and volunteer-scored practice
        onStart={async () => { await openMic(); go('session') }}
        onCard={() => go('card')}
        onBack={() => go('home')}
        onRemove={() => { setDb(removeLearner(db, learner.id)); go('home') }}
      />
    )
  }

  return (
    <main>
      {unsaved && <p role="alert" className="warning">फ़ोन में जगह नहीं है — प्रगति सेव नहीं हो रही।</p>}
      {view()}
    </main>
  )
}
