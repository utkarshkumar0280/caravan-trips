import { describe, expect, it, vi } from 'vitest'
import { memoryAdapter } from '../store/storage'
import type { Expense } from '../types/trip'
import { apiBaseUrlFromEnv } from '../lib/apiBase'
import { apiSender, classify, toCreateExpenseRequest } from './apiClient'
import { expenseEvents } from './events'
import { createOutbox, type OutboxEntry, type SendResult } from './outbox'
import { startSync } from './startSync'

function counterKeys() {
  let n = 0
  return () => `key-${(n += 1).toString().padStart(4, '0')}`
}

const expense: Expense = {
  id: 'ex-1',
  date: '2026-12-22',
  desc: 'Dinner at Johnson Cafe',
  category: 'food',
  amount: 360000,
  paidBy: 'ankit',
  split: { mode: 'exact', shares: { ankit: 200000, utkarsh: 160000 } },
  status: 'paid',
  createdBy: 'ankit',
  createdAt: '2026-12-22T15:00:00.000Z',
}

describe('outbox', () => {
  it('sends entries in order and empties the queue', async () => {
    const outbox = createOutbox(memoryAdapter(), counterKeys())
    await outbox.enqueue('expense.create', 'trip-1', { n: 1 })
    await outbox.enqueue('expense.create', 'trip-1', { n: 2 })
    const seen: unknown[] = []

    const result = await outbox.flush(async (entry) => {
      seen.push(entry.body)
      return 'done'
    })

    expect(seen).toEqual([{ n: 1 }, { n: 2 }])
    expect(result).toEqual({ sent: 2, rejected: 0, waiting: 0 })
    expect(await outbox.pending()).toEqual([])
  })

  it('stops at the first entry that has to wait, keeping the order', async () => {
    const outbox = createOutbox(memoryAdapter(), counterKeys())
    await outbox.enqueue('expense.create', 'trip-1', { n: 1 })
    await outbox.enqueue('expense.create', 'trip-1', { n: 2 })
    const send = vi.fn<(entry: OutboxEntry) => Promise<SendResult>>().mockRejectedValue(
      new TypeError('Failed to fetch'),
    )

    const result = await outbox.flush(send)

    expect(send).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ sent: 0, rejected: 0, waiting: 2 })
    const pending = await outbox.pending()
    expect(pending.map((e) => e.idempotencyKey)).toEqual(['key-0001', 'key-0002'])
    expect(pending[0].attempts).toBe(1)
  })

  it('keeps the same idempotency key on every retry', async () => {
    const outbox = createOutbox(memoryAdapter(), counterKeys())
    await outbox.enqueue('expense.create', 'trip-1', { n: 1 })
    const keys: string[] = []
    const send = async (entry: OutboxEntry): Promise<SendResult> => {
      keys.push(entry.idempotencyKey)
      return keys.length < 3 ? 'retry' : 'done'
    }

    await outbox.flush(send)
    await outbox.flush(send)
    await outbox.flush(send)

    expect(keys).toEqual(['key-0001', 'key-0001', 'key-0001'])
    expect(await outbox.pending()).toEqual([])
  })

  it('sets rejected entries aside so they do not block the queue', async () => {
    const outbox = createOutbox(memoryAdapter(), counterKeys())
    await outbox.enqueue('expense.create', 'trip-1', { bad: true })
    await outbox.enqueue('expense.create', 'trip-1', { good: true })

    const result = await outbox.flush(async (entry) =>
      (entry.body as { bad?: boolean }).bad ? 'rejected' : 'done',
    )

    expect(result).toEqual({ sent: 1, rejected: 1, waiting: 0 })
    expect((await outbox.rejected()).map((e) => e.body)).toEqual([{ bad: true }])
  })
})

describe('api client', () => {
  it('maps an exact split to amountsMinor and money to minor units', () => {
    expect(toCreateExpenseRequest(expense, 'INR')).toEqual({
      description: 'Dinner at Johnson Cafe',
      category: 'food',
      date: '2026-12-22',
      status: 'paid',
      paidBy: 'ankit',
      amount: { amountMinor: 360000, currency: 'INR' },
      split: { mode: 'exact', amountsMinor: { ankit: 200000, utkarsh: 160000 } },
    })
  })

  it('treats server errors as retry and bad requests as rejected', () => {
    expect(classify(201)).toBe('done')
    expect(classify(503)).toBe('retry')
    expect(classify(429)).toBe('retry')
    expect(classify(422)).toBe('rejected')
    expect(classify(404)).toBe('rejected')
    // The session ran out: wait for them to sign in again, never drop the change.
    expect(classify(401)).toBe('retry')
  })

  it('posts with the Idempotency-Key header', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 201 }))
    const send = apiSender('http://api.test/', fetchImpl)
    const entry: OutboxEntry = {
      idempotencyKey: 'key-0001',
      kind: 'expense.create',
      tripId: 'himalayan-2026',
      body: { a: 1 },
      queuedAt: '2026-12-16T00:00:00.000Z',
      attempts: 1,
    }

    expect(await send(entry)).toBe('done')
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe('http://api.test/api/trips/himalayan-2026/expenses')
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('key-0001')
  })
})

describe('startSync', () => {
  it('is off when no API address is configured', () => {
    expect(apiBaseUrlFromEnv({})).toBeNull()
    expect(apiBaseUrlFromEnv({ VITE_API_BASE_URL: '/' })).toBe('')
    expect(apiBaseUrlFromEnv({ VITE_API_BASE_URL: 'http://localhost:8080' })).toBe(
      'http://localhost:8080',
    )
  })

  it('queues a new expense and sends it again when the browser comes back online', async () => {
    const outbox = createOutbox(memoryAdapter(), counterKeys())
    const target = new EventTarget()
    let online = false
    const send = vi.fn(async (): Promise<SendResult> => (online ? 'done' : 'retry'))
    const stop = startSync({ outbox, send, tripId: 'himalayan-2026', currency: 'INR', target })

    expenseEvents.emitCreated(expense)
    await vi.waitFor(async () => expect((await outbox.pending()).length).toBe(1))

    online = true
    target.dispatchEvent(new Event('online'))
    await vi.waitFor(async () => expect(await outbox.pending()).toEqual([]))
    stop()
  })
})
