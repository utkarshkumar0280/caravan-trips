import type { Expense } from '../types/trip'
import type { OutboxEntry, SendResult, Sender } from './outbox'

/** The body the server expects on POST /api/trips/{tripId}/expenses. */
export interface CreateExpenseRequest {
  description: string
  category: string
  date: string
  status: 'paid' | 'planned'
  paidBy: string
  amount: { amountMinor: number; currency: string }
  split:
    | { mode: 'equal'; participants: string[] }
    | { mode: 'weighted'; weights: Record<string, number> }
    | { mode: 'exact'; amountsMinor: Record<string, number> }
}

/** Turns the app's expense into the API's shape (ADR-001 money on the wire). */
export function toCreateExpenseRequest(expense: Expense, currency: string): CreateExpenseRequest {
  const split: CreateExpenseRequest['split'] =
    expense.split.mode === 'exact'
      ? { mode: 'exact', amountsMinor: expense.split.shares }
      : expense.split
  return {
    description: expense.desc,
    category: expense.category,
    date: expense.date,
    status: expense.status,
    paidBy: expense.paidBy,
    amount: { amountMinor: expense.amount, currency },
    split,
  }
}

/** What an HTTP status means for an outbox entry. */
export function classify(status: number): SendResult {
  if (status >= 200 && status < 300) return 'done'
  // Timeouts, rate limits and server errors may pass next time.
  if (status === 408 || status === 429 || status >= 500) return 'retry'
  // The session ran out while the phone was offline. The change is fine; it
  // waits until the person signs in again, and is sent then.
  if (status === 401) return 'retry'
  // Anything else is the server saying "this request is wrong". Sending the
  // same bytes again would only fail again.
  return 'rejected'
}

/** Sends outbox entries to the Python API. */
export function apiSender(baseUrl: string, fetchImpl: typeof fetch = fetch): Sender {
  const root = baseUrl.replace(/\/+$/, '')
  return async (entry: OutboxEntry) => {
    switch (entry.kind) {
      case 'expense.create': {
        const response = await fetchImpl(
          `${root}/api/trips/${encodeURIComponent(entry.tripId)}/expenses`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': entry.idempotencyKey,
            },
            body: JSON.stringify(entry.body),
          },
        )
        return classify(response.status)
      }
    }
  }
}
