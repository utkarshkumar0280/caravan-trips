import { useEffect } from 'react'
import { makeLine, type OpenLine } from '../lib/liveLine'
import { useAuthStore } from './useAuthStore'
import { ALL_KINDS, loadTripData, type Kind } from './useTripData'
import { refreshTrips } from './useTripsStore'

/**
 * A friend changes something, and the page you are looking at follows (ADR-0011).
 *
 * The server only says where to look. We then ask for it the normal way, so live
 * updates can never show something that opening the page would not.
 */

let connection: { url: (tripId: string) => string; open: OpenLine } | null = null
const lines = new Map<string, ReturnType<typeof makeLine>>()

function lineOf(tripId: string, { url, open }: NonNullable<typeof connection>) {
  const line =
    lines.get(tripId) ??
    makeLine(url(tripId), open, {
      look: (what) => {
        const all = what.includes('everything')
        if (all || what.includes('trips')) void refreshTrips()
        const kinds = all ? ALL_KINDS : what.filter((w): w is Kind => isKind(w))
        if (kinds.length) void loadTripData(tripId, kinds)
      },
      gone: () => {
        lines.delete(tripId)
        void refreshTrips()
      },
    })
  lines.set(tripId, line)
  return line
}

const isKind = (what: string) => (ALL_KINDS as string[]).includes(what)

/** Keep this trip fresh while the page is on screen. */
export function useLiveTrip(tripId: string | undefined): void {
  const signedIn = useAuthStore((s) => s.account?.email)
  useEffect(() => {
    if (tripId && signedIn && connection) return lineOf(tripId, connection).hold()
  }, [tripId, signedIn])
}

function hangUpAll(): void {
  for (const line of lines.values()) line.close()
  lines.clear()
}

/** Let the server tell us about changes. Returns "disconnect". */
export function connectLive(baseUrl: string, open: OpenLine): () => void {
  const url = (tripId: string) => `${baseUrl}/api/trips/${encodeURIComponent(tripId)}/live`
  connection = { url, open }
  // The line belongs to whoever was signed in when it opened.
  const stop = useAuthStore.subscribe((now, before) => {
    if (now.account?.email !== before.account?.email) hangUpAll()
  })
  return () => {
    stop()
    hangUpAll()
    connection = null
  }
}
