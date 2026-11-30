import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { buildPlan, calendarWeeks, storySummary } from './plan.js'

const bank = JSON.parse(readFileSync(new URL('../../content/items.json', import.meta.url), 'utf8'))
const shape = (plan) => plan.map((s) => s.type)
const ids = (plan) => plan.map((s) => s.item.id)

test('the daily session stays short: words, a sentence with its check, one sum', () => {
  const plan = buildPlan('daily', bank, [])
  assert.deepEqual(shape(plan), ['word', 'sentence', 'check', 'sum'])
  assert.equal(plan[1].item.id, 'R-S-02') // the demo sentence comes first
  assert.equal(plan[1].item.id, plan[2].item.id)
  assert.equal(plan[3].item.id, 'N-W-01')
})

test('each stage of the path has its own practice', () => {
  assert.deepEqual(shape(buildPlan('letter', bank, [])), ['letter'])
  assert.deepEqual(shape(buildPlan('word', bank, [])), ['word'])
  assert.deepEqual(shape(buildPlan('sentence', bank, [])), ['sentence', 'check'])
  assert.deepEqual(shape(buildPlan('story', bank, [])), ['story', 'question'])
  assert.deepEqual(shape(buildPlan('writing', bank, [])), ['writing'])
})

test('maths practice gives three sums of different kinds', () => {
  const plan = buildPlan('numbers', bank, [])
  assert.deepEqual(shape(plan), ['sum', 'sum', 'sum'])
  assert.equal(new Set(plan.map((s) => s.item.flnat_task)).size, 3)
})

test('writing rotates word sets by what was written, not by what was read', () => {
  const read = [{ itemId: 'R-W-01', section: 'reading', at: 9 }]
  assert.equal(buildPlan('writing', bank, read)[0].item.id, 'R-W-01')
  const written = [{ itemId: 'R-W-01', section: 'writing', at: 9 }]
  assert.equal(buildPlan('writing', bank, written)[0].item.id, 'R-W-02')
})

test('the mock test covers all three sections, calendar and clock included', () => {
  const plan = buildPlan('mock', bank, [])
  assert.deepEqual(shape(plan), ['word', 'sentence', 'check', 'writing', 'sum', 'sum', 'sum', 'sum', 'sum'])
  assert.deepEqual(plan.slice(4).map((s) => s.item.flnat_task), ['word_problem', 'calendar', 'clock', 'operation', 'units'])
  assert.notEqual(plan[0].item.id, plan[3].item.id) // never write the words just read aloud
  assert.equal(new Set(ids(plan.slice(4))).size, 5)
})

test('May 2023 starts on a Monday and has 31 days', () => {
  const weeks = calendarWeeks('2023-05')
  assert.deepEqual(weeks[0], [null, 1, 2, 3, 4, 5, 6])
  assert.deepEqual(weeks.at(-1), [28, 29, 30, 31, null, null, null])
  assert.ok(weeks.every((w) => w.length === 7))
})

const line = (extra) => ({ correct: 4, total: 4, read: 4, pauses: 0, seconds: 4, mode: 'asr', ...extra })

test('a story adds up its sentences and times only the speaking', () => {
  const s = storySummary([line(), line({ correct: 3, read: 3, pauses: 1, seconds: 3 })])
  assert.deepEqual(s, { correct: 7, total: 8, passed: true, wcpm: 60, pauses: 1, mode: 'asr' })
})

test('four mistakes, or reading word by word, does not pass a story', () => {
  assert.equal(storySummary([line({ correct: 0 }), line()]).passed, false)
  assert.equal(storySummary([line({ pauses: 3 }), line()]).passed, false)
})

test('no reading speed is claimed when the volunteer scored a sentence', () => {
  const s = storySummary([line(), line({ seconds: null, pauses: null, mode: 'volunteer' })])
  assert.deepEqual([s.wcpm, s.mode], [null, 'volunteer'])
})
