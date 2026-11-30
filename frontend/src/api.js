// Any failure becomes ASR_UNAVAILABLE so a screen can fall back to taps instead of blocking.
export async function score(kind, itemId, clip, fields = {}) {
  const unavailable = { status: 'ASR_UNAVAILABLE' }
  if (!navigator.onLine) return unavailable
  const form = new FormData()
  form.append('item_id', itemId)
  Object.entries(fields).forEach(([name, value]) => form.append(name, value))
  form.append('file', clip, 'clip')
  try {
    const response = await fetch(`/score/${kind}`, { method: 'POST', body: form, signal: AbortSignal.timeout(12000) })
    return response.ok ? await response.json() : unavailable
  } catch {
    return unavailable
  }
}
