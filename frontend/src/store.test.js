import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  MAX_LEARNERS, addAttempt, addAttempts, addLearner, dailyScores, load, mockResult, numerals, pickMany, pickNext, practiceDays, readiness, removeLearner,
  save, setNumerals, shareText, stagesPassed, week,
} from './store.js'

const memory = (initial = {}) => ({
  data: { ...initial },
  getItem(k) { return this.data[k] ?? null },
  setItem(k, v) { this.data[k] = v },
})
const kamla = { name: 'कमला', symbol: '🥭', ageBand: '18+' }
const attempt = (section, correct, total, extra = {}) => ({ itemId: 'X', section, task: 'sentence', correct, total, ...extra })

test('a saved learner and attempt come back', () => {
  const storage = memory()
  const added = addLearner(load(storage), kamla)
  const db = addAttempt(added.db, added.id, attempt('reading', 6, 7))
  save(db, storage)
  const [learner] = load(storage).learners
  assert.equal(learner.name, 'कमला')
  assert.equal(learner.attempts[0].correct, 6)
  assert.ok(learner.attempts[0].at)
})

test('unreadable saved data is set aside, not overwritten', () => {
  const storage = memory({ 'abhyas.v1': '{broken' })
  assert.deepEqual(load(storage).learners, [])
  assert.equal(storage.data['abhyas.v1.unreadable'], '{broken')
})

test('a 15-17 learner needs guardian consent', () => {
  const empty = load(memory())
  assert.throws(() => addLearner(empty, { ...kamla, ageBand: '15-17' }))
  const { db } = addLearner(empty, { ...kamla, ageBand: '15-17', guardianConsent: true })
  assert.ok(db.learners[0].guardianConsentAt)
})

test('the shared phone holds a limited grid of learners, and removal erases their data', () => {
  let db = load(memory())
  for (let i = 0; i < MAX_LEARNERS; i++) db = addLearner(db, kamla).db
  assert.throws(() => addLearner(db, kamla))
  assert.equal(removeLearner(db, db.learners[0].id).learners.length, MAX_LEARNERS - 1)
})

test('next item is a never-practised one in bank order, then the least recent', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.equal(pickNext(items, []).id, 'a')
  assert.equal(pickNext(items, [{ itemId: 'a', at: 1 }]).id, 'b')
  const all = [{ itemId: 'a', at: 3 }, { itemId: 'b', at: 1 }, { itemId: 'c', at: 2 }, { itemId: 'a', at: 4 }]
  assert.equal(pickNext(items, all).id, 'b')
})

test('readiness is per section and needs enough practice before judging', () => {
  const few = readiness([attempt('reading', 1, 1)], 33)
  assert.equal(few.reading.state, 'more')
  assert.equal(few.numeracy.state, 'more')
})

test('each section is compared with the state pass mark', () => {
  const attempts = [
    attempt('reading', 5, 5), attempt('reading', 6, 7), attempt('reading', 1, 1),
    attempt('numeracy', 1, 1), attempt('numeracy', 0, 1), attempt('numeracy', 0, 1, { task: 'clock' }),
  ]
  assert.equal(readiness(attempts, 33).numeracy.pct, 33)
  assert.equal(readiness(attempts, 33).numeracy.state, 'on_track')
  assert.equal(readiness(attempts, 50).numeracy.state, 'practise')
  assert.equal(readiness(attempts, 50).reading.state, 'on_track')
})

test('reading level climbs from start to word to sentence', () => {
  assert.equal(readiness([], 33).level, 'start')
  const word = attempt('reading', 4, 5, { task: 'word', passed: true })
  assert.equal(readiness([word], 33).level, 'word')
  assert.equal(readiness([word, attempt('reading', 7, 7, { passed: true })], 33).level, 'sentence')
})

test('numeracy lists the item types whose latest try was right', () => {
  const attempts = [
    attempt('numeracy', 1, 1, { task: 'clock' }), attempt('numeracy', 0, 1, { task: 'clock' }),
    attempt('numeracy', 1, 1, { task: 'word_problem' }),
  ]
  assert.deepEqual(readiness(attempts, 33).mastered, ['word_problem'])
})

const on = (day, hour = 10) => new Date(2026, 10, day, hour).getTime() // November 2026, local time

test('practice days are counted once each, by local date', () => {
  const attempts = [{ at: on(28, 9) }, { at: on(28, 23) }, { at: on(30, 0) }]
  assert.deepEqual(practiceDays(attempts), ['2026-11-28', '2026-11-30'])
})

test('the diya week ends today and lights only practised days', () => {
  const days = week([{ at: on(28) }, { at: on(30) }, { at: on(1) }], on(30, 18))
  assert.equal(days.length, 7)
  assert.deepEqual(days.map((d) => d.lit), [false, false, false, false, true, false, true])
  assert.equal(days.at(-1).key, '2026-11-30')
  assert.ok(days.every((d) => d.label))
})

test('daily scores average one section per practice day, newest last', () => {
  const attempts = [
    { section: 'reading', correct: 1, total: 2, at: on(27) },
    { section: 'reading', correct: 1, total: 1, at: on(28) },
    { section: 'reading', correct: 0, total: 1, at: on(28) },
    { section: 'numeracy', correct: 1, total: 1, at: on(29) },
    { section: 'reading', correct: 3, total: 4, at: on(30) },
  ]
  assert.deepEqual(dailyScores(attempts, 'reading'), [
    { day: '2026-11-27', pct: 50 }, { day: '2026-11-28', pct: 50 }, { day: '2026-11-30', pct: 75 },
  ])
  assert.deepEqual(dailyScores(attempts, 'reading', 2).map((d) => d.day), ['2026-11-28', '2026-11-30'])
})

test('Devanagari numerals are a per-learner choice', () => {
  assert.equal(numerals('₹450 में 5', 'deva'), '₹४५० में ५')
  assert.equal(numerals(450, undefined), '450')
  const added = addLearner(load(memory()), kamla)
  assert.equal(setNumerals(added.db, added.id, 'deva').learners[0].numerals, 'deva')
})

test('the shared report carries scores but never the name', () => {
  const learner = {
    name: 'कमला', symbol: '🥭', ageBand: '18+',
    attempts: [1, 2, 3].map(() => ({ section: 'reading', task: 'sentence', correct: 6, total: 7, passed: true, at: on(30) })),
  }
  const text = shareText(learner, 33)
  assert.ok(text.includes('🥭') && text.includes('86%') && text.includes('वाक्य'))
  assert.ok(!text.includes('कमला'))
})

test('nothing is shared about a learner under 18', () => {
  assert.equal(shareText({ name: 'x', symbol: '🥭', ageBand: '15-17', attempts: [] }, 33), null)
})

test('writing is a section of its own', () => {
  const written = [4, 5, 3].map((n) => attempt('writing', n, 5, { task: 'dictation' }))
  assert.equal(readiness(written, 33).writing.pct, 80)
  assert.equal(readiness([], 33).writing.state, 'more')
})

test('the level follows the highest stage passed on the path', () => {
  const pass = (task) => attempt('reading', 5, 5, { task, passed: true })
  assert.deepEqual(stagesPassed([pass('letter'), pass('sentence')]), [true, false, true, false])
  assert.equal(readiness([pass('letter')], 33).level, 'letter')
  assert.equal(readiness([pass('story'), pass('word')], 33).level, 'story')
})

test('several items are picked least recently tried first, one of each kind', () => {
  const items = [
    { id: 'a', flnat_task: 'x' }, { id: 'b', flnat_task: 'x' }, { id: 'c', flnat_task: 'y' }, { id: 'd', flnat_task: 'z' },
  ]
  assert.deepEqual(pickMany(items, [], 3).map((i) => i.id), ['a', 'c', 'd'])
  assert.deepEqual(pickMany(items, [{ itemId: 'a', at: 5 }], 2).map((i) => i.id), ['b', 'c'])
})

test('a finished mock test is saved at once and marked out of 50 per section', () => {
  const added = addLearner(load(memory()), kamla)
  const parts = [
    attempt('reading', 5, 5), attempt('reading', 3, 7), attempt('writing', 1, 5), attempt('numeracy', 1, 1),
    attempt('numeracy', 0, 1),
  ]
  const [learner] = addAttempts(added.db, added.id, parts.map((a) => ({ ...a, mock: 7 }))).learners
  assert.equal(learner.attempts.length, 5)
  const result = mockResult(learner.attempts, 33)
  assert.deepEqual(result.sections.reading, { marks: 36, pass: true })
  assert.deepEqual(result.sections.writing, { marks: 10, pass: false })
  assert.deepEqual(result.sections.numeracy, { marks: 25, pass: true })
  assert.equal(result.passMarks, 17)
  assert.equal(result.passed, false) // one weak section fails the whole test
})

test('only the latest mock test is reported, and none before the first', () => {
  assert.equal(mockResult([attempt('reading', 1, 1)], 33), null)
  const all = (mock, n) => ['reading', 'writing', 'numeracy'].map((s) => attempt(s, n, 2, { mock, at: mock }))
  const result = mockResult([...all(1, 0), ...all(2, 1)], 50)
  assert.deepEqual([result.passed, result.passMarks, result.sections.reading.marks], [true, 25, 25])
})
