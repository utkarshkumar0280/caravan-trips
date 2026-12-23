import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Expense } from '../types/trip'
import { activeAdapter, createPersistStorage } from './storage'
import { useAuthStore } from './useAuthStore'
import { addItem, type TripItems } from './useTripData'

/**
 * The talk with Ask Caravan (ADR-0019). It lives in this tab only: not on the server,
 * and not on this device. Close the tab, and it is gone.
 *
 * It can answer, and it can fill in a draft of an expense. Only your press on "Add it"
 * saves one, and from there it is an expense like any other: it works with no signal,
 * and it can be undone.
 */
export type AskPage = 'expenses' | 'plan' | 'bookings' | 'checklists' | 'crew'
export type DraftExpense = Omit<Expense, 'id' | 'createdAt' | 'createdBy'>

export interface AskAnswer {
  text: string
  /** The pages it read, so that you can check. */
  lookedAt: AskPage[]
  draft?: { expense: DraftExpense; shares: Record<string, number> }
  leftToday: number
}

export interface Turn {
  id: string
  question: string
  answer?: AskAnswer
  /** In words for the person. */
  problem?: string
  /** What became of the draft. */
  draftIs?: 'added' | 'dropped'
  /** The added expense, until it gets its real id. */
  addedAs?: string
}

export interface AskServer {
  /** Is there anyone to ask, and does somebody outside this app read the questions? */
  state(): Promise<{ on: boolean; leaves?: 'google' }>
  ask(
    tripId: string,
    question: string,
    earlier: { question: string; answer: string }[],
    mayLeave: boolean,
  ): Promise<{ ok: true; answer: AskAnswer } | { ok: false; why: string }>
}

interface AskState {
  on: boolean
  leaves: 'google' | null
  open: boolean
  talks: Record<string, Turn[]>
  /** Who said on this device that Google may read their questions. The only part we save. */
  mayLeave: Record<string, true>
}

const START = { on: false, leaves: null, open: false, talks: {} }

export const useAsk = create<AskState>()(
  persist((): AskState => ({ ...START, mayLeave: {} }), {
    name: 'caravan-trips/ask',
    storage: createPersistStorage<Pick<AskState, 'mayLeave'>>(activeAdapter),
    partialize: ({ mayLeave }) => ({ mayLeave }),
  }),
)

let server: AskServer | null = null
/** The server takes six. Older ones only cost time. */
const REMEMBERED = 6
const me = () => useAuthStore.getState().account?.email ?? ''

function edit(tripId: string, work: (talk: Turn[]) => Turn[]): void {
  useAsk.setState((s) => ({ talks: { ...s.talks, [tripId]: work(s.talks[tripId] ?? []) } }))
}
const change = (tripId: string, id: string, now: Partial<Turn>) =>
  edit(tripId, (talk) => talk.map((t) => (t.id === id ? { ...t, ...now } : t)))

export const showAsk = (open: boolean): void => {
  useAsk.setState({ open })
}
export const startAgain = (tripId: string): void => edit(tripId, () => [])
export const allowLeaving = (): void => {
  useAsk.setState((s) => ({ mayLeave: { ...s.mayLeave, [me()]: true } }))
}

/** What the model hears about a draft, so that "no, for three of us" makes sense. */
function said({ question, answer, draftIs }: Turn): { question: string; answer: string } {
  const became = answer?.draft ? ` (The draft was ${draftIs ?? 'not saved yet'}.)` : ''
  return { question, answer: (answer?.text ?? '') + became }
}

export async function askCaravan(tripId: string, question: string): Promise<void> {
  const from = server
  if (!from) return
  const owner = me()
  const before = (useAsk.getState().talks[tripId] ?? []).filter((t) => t.answer)
  const id = crypto.randomUUID()
  edit(tripId, (talk) => [...talk, { id, question }])
  const mayLeave = useAsk.getState().mayLeave[owner] ?? false
  const got = await from.ask(tripId, question, before.slice(-REMEMBERED).map(said), mayLeave)
  // Someone else may use this device by now, or this talk was cleared. Then `change` finds no turn.
  if (server !== from || me() !== owner) return
  change(tripId, id, got.ok ? { answer: got.answer } : { problem: got.why })
}

export function askOnceMore(tripId: string, turn: Turn): void {
  edit(tripId, (talk) => talk.filter((t) => t.id !== turn.id))
  void askCaravan(tripId, turn.question)
}

/** The one place where a draft becomes real, and only a button calls it. */
export function addDraft(tripId: string, you: string, turn: Turn): void {
  const draft = turn.answer?.draft
  if (!draft || turn.draftIs) return
  const item: Omit<TripItems['expenses'], 'id'> = {
    ...draft.expense,
    createdBy: you,
    createdAt: new Date().toISOString(),
  }
  change(tripId, turn.id, { draftIs: 'added', addedAs: addItem('expenses', tripId, item) })
}
export const dropDraft = (tripId: string, turn: Turn): void =>
  change(tripId, turn.id, { draftIs: 'dropped', addedAs: undefined })

/** Returns "disconnect". */
export function connectAsk(next: AskServer): () => void {
  server = next
  const look = () => {
    if (!me()) return
    next.state().then(
      ({ on, leaves }) => server === next && useAsk.setState({ on, leaves: leaves ?? null }),
      () => undefined, // No signal. We ask again when it is back.
    )
  }
  const stopAuth = useAuthStore.subscribe((now, before) => {
    if (now.account?.email === before.account?.email) return
    useAsk.setState(START)
    look()
  })
  look()
  globalThis.addEventListener?.('online', look)
  return () => {
    stopAuth()
    globalThis.removeEventListener?.('online', look)
    server = null
    useAsk.setState(START)
  }
}
