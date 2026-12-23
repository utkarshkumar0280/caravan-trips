import { activeAdapter } from '../store/storage'
import { trip } from '../store/useTripStore'
import { apiSender, toCreateExpenseRequest } from './apiClient'
import { expenseEvents } from './events'
import { createOutbox, type Outbox, type Sender } from './outbox'

/**
 * The trip the API seeds on start-up (see backend/src/caravan/api/demo.py). Real trip ids
 * arrive with step 2 of the roadmap, when trips are created on the server.
 */
export const DEMO_TRIP_ID = 'himalayan-2026'

/**
 * Sync is off unless VITE_API_BASE_URL is set at build time, so the app still
 * works as a pure offline app with no server at all. Use "/" when the web app
 * and the API share an origin (the Vite dev proxy or nginx in Docker).
 */
export function apiBaseUrlFromEnv(env: Record<string, unknown> = import.meta.env): string | null {
  const value = env.VITE_API_BASE_URL
  if (typeof value !== 'string' || value.trim() === '') return null
  return value.trim() === '/' ? '' : value.trim()
}

export interface SyncDeps {
  outbox: Outbox
  send: Sender
  tripId: string
  currency: string
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'>
}

/**
 * Wires the outbox to the app: queue every new expense, then try to send the
 * queue now, whenever a new expense arrives, and whenever the browser says it
 * is back online. Background Sync is not relied on because Safari lacks it.
 */
export function startSync({ outbox, send, tripId, currency, target = window }: SyncDeps): () => void {
  const flush = () =>
    outbox.flush(send).catch((error: unknown) => console.warn('Sync will try again later.', error))

  const unsubscribe = expenseEvents.onCreated((expense) => {
    void outbox
      .enqueue('expense.create', tripId, toCreateExpenseRequest(expense, currency))
      .then(flush)
  })
  target.addEventListener('online', flush)
  void flush()

  return () => {
    unsubscribe()
    target.removeEventListener('online', flush)
  }
}

/** Called once from main.tsx. Does nothing when no API is configured. */
export function startSyncFromEnv(): void {
  const baseUrl = apiBaseUrlFromEnv()
  if (baseUrl === null) return
  startSync({
    outbox: createOutbox(activeAdapter),
    send: apiSender(baseUrl),
    tripId: DEMO_TRIP_ID,
    currency: trip.trip.currency,
  })
}
