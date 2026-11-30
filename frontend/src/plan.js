// What a practice session contains, and the sums behind two of its screens.
import { pickMany, pickNext } from './store.js'

const MOCK_SUMS = ['word_problem', 'calendar', 'clock', 'operation', 'units']

export function buildPlan(activity, bank, attempts) {
  const level = (name) => bank.reading.filter((i) => i.level === name)
  const done = (section) => attempts.filter((a) => a.section === section)
  const step = (type, item) => ({ type, item })
  const word = () => step('word', pickNext(level('word'), done('reading')))
  const sentence = () => {
    const item = pickNext(level('sentence'), attempts)
    return [step('sentence', item), step('check', item)]
  }
  const writing = (avoid) => step('writing', pickNext(level('word').filter((i) => i !== avoid), done('writing')))
  const sum = (items) => step('sum', pickNext(items, attempts))

  switch (activity) {
    case 'daily':
      return [word(), ...sentence(), sum(bank.numeracy)]
    case 'letter':
      return [step('letter', pickNext(level('letter'), attempts))]
    case 'word':
      return [word()]
    case 'sentence':
      return sentence()
    case 'story': {
      const item = pickNext(level('story'), attempts)
      return [step('story', item), step('question', item)]
    }
    case 'writing':
      return [writing()]
    case 'numbers':
      return pickMany(bank.numeracy, attempts, 3).map((item) => step('sum', item))
    case 'mock': {
      const read = word()
      const sums = MOCK_SUMS.map((task) => sum(bank.numeracy.filter((i) => i.flnat_task === task)))
      return [read, ...sentence(), writing(read.item), ...sums]
    }
    default:
      throw new Error(`unknown activity: ${activity}`)
  }
}

// Weeks of a "YYYY-MM" month, Sunday first, with null for days outside it.
export function calendarWeeks(month) {
  const [year, m] = month.split('-').map(Number)
  const lead = new Date(year, m - 1, 1).getDay()
  const days = new Date(year, m, 0).getDate()
  return Array.from({ length: Math.ceil((lead + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = week * 7 + column - lead + 1
      return day >= 1 && day <= days ? day : null
    }))
}

// One result for a story from its sentences. Speed is a personal trend, never a pass rule.
export function storySummary(lines) {
  const sum = (key) => lines.reduce((total, line) => total + (line[key] ?? 0), 0)
  const [correct, total, pauses] = [sum('correct'), sum('total'), sum('pauses')]
  return {
    correct,
    total,
    pauses,
    // ASER: at most 3 mistakes, read as sentences
    passed: total - correct <= 3 && pauses <= lines.length,
    wcpm: lines.every((l) => l.seconds) ? Math.round(sum('read') / (sum('seconds') / 60)) : null,
    mode: lines.some((l) => l.mode === 'volunteer') ? 'volunteer' : 'asr',
  }
}
