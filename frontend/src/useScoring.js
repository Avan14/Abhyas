import { useState } from 'react'

import { score } from './api.js'

export const MAX_FAILS = 2 // after this many unclear tries, taps take over

export function useScoring(kind, itemId) {
  const [busy, setBusy] = useState(false)
  const [down, setDown] = useState(!navigator.onLine)
  const run = async (clip, fields) => {
    setBusy(true)
    const result = await score(kind, itemId, clip, fields)
    setBusy(false)
    if (result.status === 'ASR_UNAVAILABLE') setDown(true)
    return result
  }
  return { busy, down, run, markDown: () => setDown(true) }
}
