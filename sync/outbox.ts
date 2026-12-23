import type { StorageAdapter } from '../store/storage'

/**
 * The outbox (ADR-003). Changes made on this device are written here first
 * and sent to the server later, in order, when there is a connection.
 *
 * Each entry gets an idempotency key when it is queued. If the phone sends an
 * entry, loses signal before the answer arrives, and sends it again, the
 * server sees the same key and does not save the expense twice.
 *
 * Only `expense.create` exists today because it is the only endpoint the API
 * has. Comments and checklist ticks join as new kinds when their endpoints do.
 */
export type OutboxKind = 'expense.create'

export interface OutboxEntry {
  idempotencyKey: string
  kind: OutboxKind
  tripId: string
  body: unknown
  queuedAt: string
  attempts: number
}

/** done: the server has it. retry: try again later. rejected: never will. */
export type SendResult = 'done' | 'retry' | 'rejected'

export type Sender = (entry: OutboxEntry) => Promise<SendResult>

export interface FlushResult {
  sent: number
  rejected: number
  waiting: number
}

export interface Outbox {
  enqueue(kind: OutboxKind, tripId: string, body: unknown): Promise<OutboxEntry>
  pending(): Promise<OutboxEntry[]>
  rejected(): Promise<OutboxEntry[]>
  flush(send: Sender): Promise<FlushResult>
}

const PENDING_KEY = 'caravan-trips/outbox'
const REJECTED_KEY = 'caravan-trips/outbox-rejected'

export function createOutbox(
  storage: StorageAdapter,
  newKey: () => string = () => crypto.randomUUID(),
  now: () => Date = () => new Date(),
): Outbox {
  const readList = async (key: string): Promise<OutboxEntry[]> => {
    const raw = await storage.read(key)
    return raw ? (JSON.parse(raw) as OutboxEntry[]) : []
  }
  const writeList = (key: string, list: OutboxEntry[]) => storage.write(key, JSON.stringify(list))

  // Every change to the lists goes through this one chain, so two flushes or
  // a flush and an enqueue can never read and write over each other.
  let chain: Promise<unknown> = Promise.resolve()
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const next = chain.then(work, work)
    chain = next.catch(() => undefined)
    return next
  }

  return {
    enqueue: (kind, tripId, body) =>
      serial(async () => {
        const entry: OutboxEntry = {
          idempotencyKey: newKey(),
          kind,
          tripId,
          body,
          queuedAt: now().toISOString(),
          attempts: 0,
        }
        await writeList(PENDING_KEY, [...(await readList(PENDING_KEY)), entry])
        return entry
      }),

    pending: () => serial(() => readList(PENDING_KEY)),
    rejected: () => serial(() => readList(REJECTED_KEY)),

    flush: (send) =>
      serial(async () => {
        const queue = await readList(PENDING_KEY)
        const result: FlushResult = { sent: 0, rejected: 0, waiting: 0 }
        while (queue.length > 0) {
          const entry = { ...queue[0], attempts: queue[0].attempts + 1 }
          let outcome: SendResult
          try {
            outcome = await send(entry)
          } catch {
            outcome = 'retry'
          }
          if (outcome === 'retry') {
            // Stop at the first entry that cannot go yet, so the server
            // always receives changes in the order they were made.
            queue[0] = entry
            break
          }
          queue.shift()
          if (outcome === 'done') result.sent += 1
          else {
            result.rejected += 1
            await writeList(REJECTED_KEY, [...(await readList(REJECTED_KEY)), entry])
          }
          await writeList(PENDING_KEY, queue)
        }
        await writeList(PENDING_KEY, queue)
        result.waiting = queue.length
        return result
      }),
  }
}
