/**
 * Where someone was heading when they were asked to sign in.
 *
 * The emailed link opens in a new tab, which knows nothing about the old one.
 * So we leave a note on this device. It only lasts as long as the link does.
 */
const KEY = 'caravan-trips/after-sign-in'
const LASTS_MS = 15 * 60_000

export function rememberWhereTo(path: string | undefined, now = Date.now()): void {
  try {
    if (path) localStorage.setItem(KEY, JSON.stringify({ path, until: now + LASTS_MS }))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage blocked: they land on their trips instead.
  }
}

/** Reads the note and throws it away, so it is used at most once. */
export function takeWhereTo(now = Date.now()): string | undefined {
  try {
    const note = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
      path?: unknown
      until?: unknown
    } | null
    localStorage.removeItem(KEY)
    const fresh = typeof note?.until === 'number' && now < note.until
    return fresh && typeof note.path === 'string' && /^\/(?!\/)/.test(note.path)
      ? note.path
      : undefined
  } catch {
    return undefined
  }
}
