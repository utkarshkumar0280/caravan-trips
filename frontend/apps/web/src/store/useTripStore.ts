import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { tripSeed } from '../data/loadTrip'
import type {
  Budgets,
  CheckState,
  Comment,
  CommentTarget,
  Expense,
  Settlement,
  TripData,
} from '../types/trip'
import { SCHEMA_VERSION } from '../types/trip'
import {
  activeAdapter,
  createPersistStorage,
  LEGACY_LOCAL_STORAGE_KEY,
  withLocalStorageMigration,
} from './storage'
import { expenseEvents } from '../sync/events'

const STORAGE_KEY = 'caravan-trips/trip'

/** Per-person checklist items are tracked per traveller; shared ones once. */
export function checkKey(itemId: string, travellerId?: string | null): string {
  return travellerId ? `${itemId}::${travellerId}` : itemId
}

export interface TripState {
  /** Who is using the app right now. Drives comments, ticks and new expenses. */
  currentUserId: string
  expenses: Expense[]
  settlements: Settlement[]
  comments: Comment[]
  checks: Record<string, CheckState>
  budgets: Budgets
  theme: 'light' | 'dark'

  setCurrentUser: (id: string) => void
  setTheme: (theme: 'light' | 'dark') => void

  addExpense: (expense: Omit<Expense, 'id' | 'createdBy' | 'createdAt'>) => string
  updateExpense: (id: string, patch: Partial<Omit<Expense, 'id'>>) => void
  removeExpense: (id: string) => void
  markExpensePaid: (id: string, amount?: number, paidBy?: string) => void

  addSettlement: (settlement: Omit<Settlement, 'id' | 'createdAt'>) => void
  removeSettlement: (id: string) => void

  addComment: (targetType: CommentTarget, targetId: string, text: string) => void
  editComment: (id: string, text: string) => void
  removeComment: (id: string) => void
  toggleReaction: (commentId: string, emoji: string) => void

  toggleCheck: (itemId: string, travellerId?: string | null) => void

  setPersonalBudget: (travellerId: string, paise: number | null) => void
  setGroupBudget: (paise: number | null) => void

  resetToSeed: () => void
}

/** Only the parts worth saving. Actions are rebuilt on every load. */
export type PersistedTripState = Pick<
  TripState,
  'currentUserId' | 'expenses' | 'settlements' | 'comments' | 'checks' | 'budgets' | 'theme'
>

function makeId(prefix: string): string {
  const random =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10)
  return `${prefix}-${random}`
}

function seedState(seed: TripData) {
  return {
    currentUserId: seed.travellers[0].id,
    expenses: seed.expenses,
    settlements: seed.settlements,
    comments: seed.comments,
    checks: {} as Record<string, CheckState>,
    budgets: seed.budgets,
  }
}

function prefersDark(): 'light' | 'dark' {
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export const useTripStore = create<TripState>()(
  persist<TripState, [], [], PersistedTripState>(
    (set, get) => ({
      ...seedState(tripSeed),
      theme: prefersDark(),

      setCurrentUser: (id) => set({ currentUserId: id }),
      setTheme: (theme) => set({ theme }),

      addExpense: (expense) => {
        const created: Expense = {
          ...expense,
          id: makeId('ex'),
          createdBy: get().currentUserId,
          createdAt: new Date().toISOString(),
        }
        set((state) => ({ expenses: [...state.expenses, created] }))
        // The screen updates first; the sync outbox (if switched on) hears
        // about it afterwards and sends it to the server when it can.
        expenseEvents.emitCreated(created)
        return created.id
      },

      updateExpense: (id, patch) =>
        set((state) => ({
          expenses: state.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        })),

      removeExpense: (id) =>
        set((state) => ({ expenses: state.expenses.filter((e) => e.id !== id) })),

      markExpensePaid: (id, amount, paidBy) =>
        set((state) => ({
          expenses: state.expenses.map((e) =>
            e.id === id
              ? {
                  ...e,
                  status: 'paid',
                  isEstimate: false,
                  amount: amount ?? e.amount,
                  paidBy: paidBy ?? e.paidBy,
                }
              : e,
          ),
        })),

      addSettlement: (settlement) =>
        set((state) => ({
          settlements: [
            ...state.settlements,
            { ...settlement, id: makeId('st'), createdAt: new Date().toISOString() },
          ],
        })),

      removeSettlement: (id) =>
        set((state) => ({ settlements: state.settlements.filter((s) => s.id !== id) })),

      addComment: (targetType, targetId, text) => {
        const trimmed = text.trim()
        if (!trimmed) return
        set((state) => ({
          comments: [
            ...state.comments,
            {
              id: makeId('cm'),
              targetType,
              targetId,
              authorId: state.currentUserId,
              text: trimmed,
              createdAt: new Date().toISOString(),
              reactions: {},
            },
          ],
        }))
      },

      editComment: (id, text) => {
        const trimmed = text.trim()
        if (!trimmed) return
        set((state) => ({
          comments: state.comments.map((c) =>
            c.id === id ? { ...c, text: trimmed, editedAt: new Date().toISOString() } : c,
          ),
        }))
      },

      removeComment: (id) =>
        set((state) => ({ comments: state.comments.filter((c) => c.id !== id) })),

      toggleReaction: (commentId, emoji) =>
        set((state) => ({
          comments: state.comments.map((comment) => {
            if (comment.id !== commentId) return comment
            const who = comment.reactions[emoji] ?? []
            const next = who.includes(state.currentUserId)
              ? who.filter((id) => id !== state.currentUserId)
              : [...who, state.currentUserId]
            const reactions = { ...comment.reactions }
            if (next.length) reactions[emoji] = next
            else delete reactions[emoji]
            return { ...comment, reactions }
          }),
        })),

      toggleCheck: (itemId, travellerId) => {
        const key = checkKey(itemId, travellerId)
        const state = get()
        const checks = { ...state.checks }
        if (checks[key]?.done) delete checks[key]
        else
          checks[key] = {
            done: true,
            by: travellerId ?? state.currentUserId,
            at: new Date().toISOString(),
          }
        set({ checks })
      },

      setPersonalBudget: (travellerId, paise) =>
        set((state) => ({
          budgets: { ...state.budgets, perPerson: { ...state.budgets.perPerson, [travellerId]: paise } },
        })),

      setGroupBudget: (paise) =>
        set((state) => ({ budgets: { ...state.budgets, group: paise } })),

      resetToSeed: () => set({ ...seedState(tripSeed) }),
    }),
    {
      name: STORAGE_KEY,
      version: SCHEMA_VERSION,
      storage: createPersistStorage<PersistedTripState>(
        withLocalStorageMigration(activeAdapter, { [STORAGE_KEY]: LEGACY_LOCAL_STORAGE_KEY }),
      ),
      partialize: (state) => ({
        currentUserId: state.currentUserId,
        expenses: state.expenses,
        settlements: state.settlements,
        comments: state.comments,
        checks: state.checks,
        budgets: state.budgets,
        theme: state.theme,
      }),
      migrate: (persisted, version) => {
        // Older saved data predates the current shape; start fresh rather than
        // guess. There is nothing here worth a risky migration.
        if (version !== SCHEMA_VERSION) return { ...seedState(tripSeed), theme: prefersDark() }
        return persisted as PersistedTripState
      },
    },
  ),
)

/** Static trip content. It never changes at runtime, so it lives outside the store. */
export const trip = tripSeed
