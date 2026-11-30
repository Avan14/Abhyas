// Everything the app remembers stays on this phone: names, symbols and scores. Never audio.
// shortcut: localStorage holds thousands of attempts; move to IndexedDB when scores sync to a server.
const KEY = 'abhyas.v1'
export const MAX_LEARNERS = 6
const MIN_ATTEMPTS = 3
const RECENT = 10

const emptyDb = () => ({ learners: [], passMark: 33 })

export function load(storage = localStorage) {
  const saved = storage.getItem(KEY)
  if (!saved) return emptyDb()
  try {
    return { ...emptyDb(), ...JSON.parse(saved) }
  } catch {
    storage.setItem(`${KEY}.unreadable`, saved)
    return emptyDb()
  }
}

export const save = (db, storage = localStorage) => storage.setItem(KEY, JSON.stringify(db))

export function addLearner(db, { name, symbol, ageBand, guardianConsent }) {
  if (db.learners.length >= MAX_LEARNERS) throw new Error('learner grid is full')
  if (ageBand !== '18+' && !guardianConsent) throw new Error('guardian consent is required under 18')
  const now = Date.now()
  const learner = {
    id: crypto.randomUUID(), name, symbol, ageBand, consentAt: now,
    ...(ageBand !== '18+' && { guardianConsentAt: now }), attempts: [],
  }
  return { id: learner.id, db: { ...db, learners: [...db.learners, learner] } }
}

export const removeLearner = (db, id) => ({ ...db, learners: db.learners.filter((l) => l.id !== id) })

export const addAttempt = (db, id, attempt) => ({
  ...db,
  learners: db.learners.map((l) =>
    l.id === id ? { ...l, attempts: [...l.attempts, { ...attempt, at: Date.now() }] } : l),
})

export function pickNext(items, attempts) {
  const lastTried = (item) => Math.max(0, ...attempts.filter((a) => a.itemId === item.id).map((a) => a.at))
  return items.reduce((best, item) => (lastTried(item) < lastTried(best) ? item : best))
}

// A practice indication for the volunteer, not a predicted FLNAT mark.
export function readiness(attempts, passMark) {
  const section = (name) => {
    const recent = attempts.filter((a) => a.section === name).slice(-RECENT)
    if (recent.length < MIN_ATTEMPTS) return { state: 'more', done: recent.length, pct: null }
    const pct = Math.round((100 * recent.reduce((sum, a) => sum + a.correct / a.total, 0)) / recent.length)
    return { state: pct >= passMark ? 'on_track' : 'practise', done: recent.length, pct }
  }
  const passed = (task) => attempts.some((a) => a.task === task && a.passed)
  const latest = new Map(attempts.filter((a) => a.section === 'numeracy').map((a) => [a.task, a.correct === a.total]))
  return {
    reading: section('reading'),
    numeracy: section('numeracy'),
    level: passed('sentence') ? 'sentence' : passed('word') ? 'word' : 'start',
    mastered: [...latest].filter(([, ok]) => ok).map(([task]) => task),
    lastPractised: attempts.at(-1)?.at ?? null,
  }
}
