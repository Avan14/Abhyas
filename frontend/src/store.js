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

export function addAttempts(db, id, attempts) {
  const at = Date.now()
  const added = attempts.map((a) => ({ ...a, at }))
  return { ...db, learners: db.learners.map((l) => (l.id === id ? { ...l, attempts: [...l.attempts, ...added] } : l)) }
}

export const addAttempt = (db, id, attempt) => addAttempts(db, id, [attempt])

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
    return { day, pct: Math.round(100 * mean(that)) }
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
    line('writing'),
    line('numeracy'),
    `अभ्यास के दिन: ${practiceDays(learner.attempts).length}`,
    `पास का निशान ${passMark}% — यह अभ्यास का संकेत है, FLNAT के अंक नहीं।`,
  ].join('\n')
}

// Never-tried items in bank order, then the least recently tried.
const byLastTried = (items, attempts) => {
  const lastTried = (item) => Math.max(0, ...attempts.filter((a) => a.itemId === item.id).map((a) => a.at))
  return [...items].sort((a, b) => lastTried(a) - lastTried(b))
}

export const pickNext = (items, attempts) => byLastTried(items, attempts)[0]

// `count` items of different kinds, in the same order.
export function pickMany(items, attempts, count) {
  const kinds = new Set()
  return byLastTried(items, attempts)
    .filter((item) => !kinds.has(item.flnat_task) && kinds.add(item.flnat_task))
    .slice(0, count)
}

const STAGES = ['letter', 'word', 'sentence', 'story']

// Which stages of the reading path the learner has passed.
export const stagesPassed = (attempts) => STAGES.map((task) => attempts.some((a) => a.task === task && a.passed))

const mean = (attempts) => attempts.reduce((sum, a) => sum + a.correct / a.total, 0) / attempts.length

// The latest mock test, marked out of 50 per section like the FLNAT paper.
export function mockResult(attempts, passMark) {
  const tests = attempts.filter((a) => a.mock)
  if (!tests.length) return null
  const latest = Math.max(...tests.map((a) => a.mock))
  const passMarks = Math.ceil(passMark / 2) // 33% of 50 is 17
  const sections = Object.fromEntries(Object.keys(SECTION).map((name) => {
    const own = tests.filter((a) => a.mock === latest && a.section === name)
    const marks = own.length ? Math.round(50 * mean(own)) : null
    return [name, { marks, pass: marks !== null && marks >= passMarks }]
  }))
  return { at: latest, sections, passMarks, passed: Object.values(sections).every((s) => s.pass) }
}

// A practice indication for the volunteer, not a predicted FLNAT mark.
export function readiness(attempts, passMark) {
  const section = (name) => {
    const recent = attempts.filter((a) => a.section === name).slice(-RECENT)
    if (recent.length < MIN_ATTEMPTS) return { state: 'more', done: recent.length, pct: null }
    const pct = Math.round(100 * mean(recent))
    return { state: pct >= passMark ? 'on_track' : 'practise', done: recent.length, pct }
  }
  const highest = stagesPassed(attempts).lastIndexOf(true)
  const latest = new Map(attempts.filter((a) => a.section === 'numeracy').map((a) => [a.task, a.correct === a.total]))
  return {
    reading: section('reading'),
    writing: section('writing'),
    numeracy: section('numeracy'),
    level: STAGES[highest] ?? 'start',
    mastered: [...latest].filter(([, ok]) => ok).map(([task]) => task),
    lastPractised: attempts.at(-1)?.at ?? null,
  }
}
