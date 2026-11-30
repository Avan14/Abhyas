import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MAX_LEARNERS, addAttempt, addLearner, load, pickNext, readiness, removeLearner, save } from './store.js'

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
