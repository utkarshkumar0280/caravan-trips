import type { Expense } from '../types/trip'

type Listener = (expense: Expense) => void

const listeners = new Set<Listener>()

/**
 * A tiny "something happened" channel (the observer pattern). The store says
 * "an expense was created" without knowing who listens; the sync code listens
 * without the store knowing it exists. Either side can change alone.
 */
export const expenseEvents = {
  onCreated(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  emitCreated(expense: Expense): void {
    for (const listener of listeners) listener(expense)
  },
}
