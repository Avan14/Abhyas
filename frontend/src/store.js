// Everything the app remembers stays on this phone: names, symbols and scores. Never audio.
import { LEVEL, SECTION, STATE } from './labels.js'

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

export const setNumerals = (db, id, numerals) => ({
  ...db,
  learners: db.learners.map((l) => (l.id === id ? { ...l, numerals } : l)),
})

export const numerals = (value, preference) =>
  preference === 'deva' ? String(value).replace(/\d/g, (d) => '०१२३४५६७८९'[d]) : String(value)

// A calendar day on this phone's clock, as YYYY-MM-DD.
const dayKey = (time) => {
  const d = new Date(time)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export const practiceDays = (attempts) => [...new Set(attempts.map((a) => dayKey(a.at)))].sort()

// The last seven days, oldest first, for the row of diyas. A missed day only stays unlit.
export function week(attempts, now = Date.now()) {
  const practised = new Set(practiceDays(attempts))
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now)
    date.setDate(date.getDate() - (6 - i))
    const key = dayKey(date)
    return { key, label: date.toLocaleDateString('hi-IN', { weekday: 'narrow' }), lit: practised.has(key) }
  })
}

export function dailyScores(attempts, section, limit = 7) {
  const own = attempts.filter((a) => a.section === section)
  return practiceDays(own).slice(-limit).map((day) => {
    const that = own.filter((a) => dayKey(a.at) === day)
    return { day, pct: Math.round((100 * that.reduce((sum, a) => sum + a.correct / a.total, 0)) / that.length) }
  })
}

// Text a volunteer may send on. No name leaves the phone, and nothing at all for under-18s.
export function shareText(learner, passMark) {
  if (learner.ageBand !== '18+') return null
  const r = readiness(learner.attempts, passMark)
  const line = (name) => `${SECTION[name]}: ${STATE[r[name].state]}${r[name].pct === null ? '' : ` (${r[name].pct}%)`}`
  return [
    `अभ्यास — FLNAT तैयारी ${learner.symbol}`,
    line('reading'),
    `पढ़ने का स्तर: ${LEVEL[r.level]}`,
    line('numeracy'),
    'लिखना: कागज़ पर अभ्यास करें',
    `अभ्यास के दिन: ${practiceDays(learner.attempts).length}`,
    `पास का निशान ${passMark}% — यह अभ्यास का संकेत है, FLNAT के अंक नहीं।`,
  ].join('\n')
}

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
