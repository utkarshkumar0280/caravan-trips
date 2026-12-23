import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  addToPile,
  changeTo,
  put,
  swapInRealId,
  withPile,
  type Change,
  type Mark,
} from '../lib/pendingChanges'
import type { PlannedCheckIn } from '../lib/checkIns'
import type { Check, Plan, Ticket } from '../types/plan'
import type { Comment, Expense, Settlement } from '../types/trip'
import { activeAdapter, createPersistStorage, loadedFromDevice } from './storage'
import { useAuthStore } from './useAuthStore'

/**
 * What is inside your own trips: money, plans, bookings, checklists and comments. It works with no signal
 * (ADR-0003), and it never lets two people overwrite each other (ADR-0025).
 *
 * Three things are kept on this device, for each person who signs in here:
 *
 * - `trips`: the server's data, as we last saw it.
 * - `pile`: changes the server has not taken yet, oldest first.
 * - `clashes` and `refused`: changes that need a person to look at them. Nothing
 *   anyone typed is ever thrown away without telling them.
 */

/** Everything a trip holds. */
export interface TripItems {
  expenses: Expense
  settlements: Settlement
  plans: Plan
  bookings: Ticket
  checklist: Check
  comments: Comment
  /** Only ever your own. */
  checkIns: PlannedCheckIn
}
export type Kind = keyof TripItems
export type AnyChange = { [K in Kind]: Change<TripItems[K], K> }[Kind]
export type Lists = { [K in Kind]: TripItems[K][] }

/** Someone else changed it first. `theirs` is null when they deleted it. */
export interface Clash {
  mine: AnyChange
  theirs: TripItems[Kind] | null
  theirVersion: number
  theirName: string | undefined
}

export interface Refused {
  change: AnyChange
  why: string
}

interface Book {
  trips: Record<string, Lists>
  pile: AnyChange[]
  clashes: Clash[]
  refused: Refused[]
}

/** What the server said about one change. */
export type Answer =
  | { is: 'done'; item: TripItems[Kind] | null }
  /** `item` is null when someone deleted it. */
  | { is: 'clash'; item: TripItems[Kind] | null; version: number; by?: string }
  | { is: 'refused'; why: string }
  /** No signal, a busy server, or nobody signed in. The change is fine, and stays. */
  | { is: 'later' }

export interface TripDataServer {
  /** Only these lists, so a friend's new plan does not fetch every expense again. */
  load(tripId: string, kinds: readonly Kind[]): Promise<Partial<Lists>>
  send(change: AnyChange): Promise<Answer>
}

interface TripDataState {
  books: Record<string, Book>
  /** Trips we asked about since the app opened, and how it went. Not saved. */
  loaded: Record<string, 'loading' | 'ready' | 'offline'>
  /** The last try to send did not get through. Until then, saving is too quick to mention. */
  stalled: boolean
}

const EMPTY: Book = { trips: {}, pile: [], clashes: [], refused: [] }
const NOTHING: Lists = {
  expenses: [],
  settlements: [],
  plans: [],
  bookings: [],
  checklist: [],
  comments: [],
  checkIns: [],
}
export const ALL_KINDS = Object.keys(NOTHING) as Kind[]

export const useTripData = create<TripDataState>()(
  persist((): TripDataState => ({ books: {}, loaded: {}, stalled: false }), {
    name: 'caravan-trips/trip-data',
    storage: createPersistStorage<Pick<TripDataState, 'books'>>(activeAdapter),
    partialize: ({ books }) => ({ books }),
  }),
)

let server: TripDataServer | null = null
/** Goes up with every change, so a slow list from before it cannot undo it on screen. */
let changes = 0

const me = () => useAuthStore.getState().account?.email
const bookOf = (owner: string) => useTripData.getState().books[owner] ?? EMPTY

function edit(owner: string, work: (book: Book) => Partial<Book>): void {
  changes += 1
  useTripData.setState(({ books }) => {
    const book = books[owner] ?? EMPTY
    return { books: { ...books, [owner]: { ...book, ...work(book) } } }
  })
}

/** A copy saved by an older version of the app may miss the newer lists. */
const listsOf = (book: Book, tripId: string): Lists => ({ ...NOTHING, ...book.trips[tripId] })

/** The book's trips after the server said how one item is now. */
function putIn(book: Book, change: AnyChange, now: TripItems[Kind] | null): Book['trips'] {
  const lists = listsOf(book, change.tripId)
  const list = put(lists[change.kind] as TripItems[Kind][], change.id, now)
  return { ...book.trips, [change.tripId]: { ...lists, [change.kind]: list } }
}

function queue(change: AnyChange): void {
  const owner = me()
  if (!owner) return
  const work = () => {
    edit(owner, (book) => ({ pile: addToPile(book.pile, change) }))
    void sendPile()
  }
  // Almost always at once. Only in the first blink after opening do we wait.
  if (useTripData.persist.hasHydrated()) work()
  else void loadedFromDevice(useTripData).then(work)
}

// What the screens call. Each shows at once, and is sent when it can be.

export function addItem<K extends Kind>(
  kind: K,
  tripId: string,
  item: Omit<TripItems[K], 'id'>,
): string {
  const key = crypto.randomUUID()
  const made = { ...item, id: key, version: 1 } as unknown as TripItems[K]
  queue({ key, tripId, kind, do: 'add', id: key, basedOn: 1, item: made, tries: 0 } as AnyChange)
  return key
}

export function changeItem<K extends Kind>(kind: K, tripId: string, item: TripItems[K]): void {
  queue(changeTo(kind, tripId, item, 'change', crypto.randomUUID()) as AnyChange)
}

export function removeItem<K extends Kind>(kind: K, tripId: string, item: TripItems[K]): void {
  queue(changeTo(kind, tripId, item, 'remove', crypto.randomUUID()) as AnyChange)
}

/** Tick or react, take it back, or say "I'm OK". */
export function markItem(
  kind: 'checklist' | 'comments' | 'checkIns',
  tripId: string,
  item: Check | Comment | PlannedCheckIn,
  mark: Omit<Mark, 'at'>,
): void {
  queue({
    ...changeTo(kind, tripId, item as TripItems[Kind], 'mark', crypto.randomUUID()),
    mark: { ...mark, at: new Date().toISOString() },
  } as AnyChange)
}

/** What a mark does to an item. The server does the same to its own copy. */
function doMark(item: TripItems[Kind], { by, on, at, emoji }: Mark): TripItems[Kind] {
  if (emoji && 'reactions' in item) {
    const others = (item.reactions[emoji] ?? []).filter((id) => id !== by)
    const { [emoji]: _, ...rest } = item.reactions
    const who = on ? [...others, by] : others
    return { ...item, reactions: who.length ? { ...rest, [emoji]: who } : rest }
  }
  if ('zone' in item) return { ...item, doneAt: at }
  if (!('ticks' in item)) return item
  if (on) return { ...item, ticks: { ...item.ticks, [by]: at } }
  const { [by]: _, ...others } = item.ticks
  // A shared job has one tick. Anyone may take it away.
  return { ...item, ticks: item.perPerson ? others : {} }
}

/** The person looked at both. Keeping mine sends it again, now knowing about theirs. */
export function settleClash(clash: Clash, keep: 'mine' | 'theirs'): void {
  const owner = me()
  if (!owner) return
  edit(owner, (book) => ({ clashes: book.clashes.filter((c) => c.mine.key !== clash.mine.key) }))
  if (keep === 'mine')
    queue({ ...clash.mine, key: crypto.randomUUID(), basedOn: clash.theirVersion, tries: 0 })
}

export function dismissRefused(key: string): void {
  const owner = me()
  if (owner) edit(owner, (book) => ({ refused: book.refused.filter((r) => r.change.key !== key) }))
}

// Talking to the server.

/** How long to wait before trying again by ourselves. The free server may be waking up. */
const TRY_AGAIN_MS = 30_000
let sending = false
/** The signal came back while a try from before it was still failing. */
let nudged = false
let again: ReturnType<typeof setTimeout> | undefined

function stall(): void {
  useTripData.setState({ stalled: true })
  clearTimeout(again)
  again = setTimeout(() => void sendPile(), TRY_AGAIN_MS)
}

/**
 * Something just added gets its real id from the server a moment later. Its row on
 * the screen keeps the first one, or a form open on it would close mid-sentence.
 */
const firstIds = new Map<string, string>()
export const rowKey = (id: string): string => firstIds.get(id) ?? id

/** Send the pile, oldest first, one at a time. Stops at the first one that cannot go yet. */
export async function sendPile(): Promise<void> {
  if (sending) return // the loop below picks up anything added meanwhile
  sending = true
  nudged = false
  try {
    await loadedFromDevice(useTripData)
    for (;;) {
      const owner = me()
      const from = server
      const next = owner ? bookOf(owner).pile[0] : undefined
      if (!owner || !from || !next) return
      // Counted before it leaves: from now on the server may have it.
      const tried = { ...next, tries: next.tries + 1 }
      edit(owner, (book) => ({ pile: book.pile.map((c) => (c.key === next.key ? tried : c)) }))
      const answer = await from.send(tried)
      if (answer.is === 'later') {
        if (!nudged) return stall()
        nudged = false
        continue
      }
      useTripData.setState({ stalled: false })
      if (tried.do === 'add' && answer.is === 'done' && answer.item)
        firstIds.set(answer.item.id, tried.id)
      edit(owner, (book) => afterAnswer(book, tried, answer))
    }
  } finally {
    sending = false
  }
}

function afterAnswer(
  book: Book,
  change: AnyChange,
  answer: Exclude<Answer, { is: 'later' }>,
): Partial<Book> {
  const rest = book.pile.filter((c) => c.key !== change.key)
  const about = (c: AnyChange) => c.kind === change.kind && c.id === change.id
  // Later changes to the same thing were built on this one. The newest says what
  // this person wants, so when this one fails, that is what they get to see.
  // Ticks and reactions were not built on it, so they still go out.
  const same = (c: AnyChange) => about(c) && c.do !== 'mark'
  const newest = rest.findLast(same) ?? change
  switch (answer.is) {
    case 'done': {
      const id = answer.item?.id
      if (change.do !== 'add' || !id) return { pile: rest, trips: putIn(book, change, answer.item) }
      const pile = swapInRealId(rest, change.key, id).map((c) => talksAbout(c, change.key, id))
      return { pile, trips: putIn(book, change, answer.item) }
    }
    case 'clash': {
      const clash: Clash = {
        mine: newest,
        theirs: answer.item,
        theirVersion: answer.version,
        theirName: answer.by,
      }
      return {
        pile: rest.filter((c) => !same(c)),
        trips: putIn(book, change, answer.item),
        clashes: [...book.clashes, clash],
      }
    }
    case 'refused':
      return {
        // With nothing to tick any more, the ticks go too.
        pile: rest.filter((c) => !(change.do === 'add' ? about(c) : same(c))),
        refused: [...book.refused, { change: newest, why: answer.why }],
      }
  }
}

/** A comment written about an expense that had no real id yet. Now it has one. */
function talksAbout(change: AnyChange, key: string, id: string): AnyChange {
  if (change.kind !== 'comments' || change.item.targetId !== key) return change
  return { ...change, item: { ...change.item, targetId: id } }
}

const wanted = new Map<string, Set<Kind>>()
const loading = new Map<string, Promise<void>>()

/**
 * Ask the server for one trip's things. With no signal, the copy we have stays.
 *
 * One round at a time for each trip. Asking again meanwhile adds one more round, so
 * ten quick changes by a friend cost two, and a slow old answer never lands on top of
 * a newer one.
 */
export function loadTripData(tripId: string, kinds: readonly Kind[] = ALL_KINDS): Promise<void> {
  wanted.set(tripId, new Set([...(wanted.get(tripId) ?? []), ...kinds]))
  const running = loading.get(tripId)
  if (running) return running
  const rounds = async () => {
    for (let next = wanted.get(tripId); next; next = wanted.get(tripId)) {
      wanted.delete(tripId)
      await loadOnce(tripId, [...next])
    }
  }
  const round = rounds().finally(() => {
    if (loading.get(tripId) === round) loading.delete(tripId)
  })
  loading.set(tripId, round)
  return round
}

async function loadOnce(tripId: string, kinds: readonly Kind[]): Promise<void> {
  const owner = me()
  const from = server
  if (!owner || !from) return
  const say = (how: 'loading' | 'ready' | 'offline'): void => {
    useTripData.setState((s) => ({ loaded: { ...s.loaded, [tripId]: how } }))
  }
  if (!useTripData.getState().loaded[tripId]) say('loading')
  await loadedFromDevice(useTripData)
  for (let again = 0; again < 5; again += 1) {
    const before = changes
    try {
      const lists = await from.load(tripId, kinds)
      if (server !== from || me() !== owner) return
      if (changes !== before) continue // something was saved meanwhile, so this list is old
      edit(owner, (book) => ({
        trips: { ...book.trips, [tripId]: { ...listsOf(book, tripId), ...lists } },
      }))
      return say('ready')
    } catch {
      return say('offline')
    }
  }
}

/** Let the server own what is inside the trips. Returns "disconnect". */
export function connectTripData(next: TripDataServer): () => void {
  server = next
  loading.clear()
  const wake = () => {
    nudged = true
    void sendPile().then(() => {
      for (const tripId of Object.keys(useTripData.getState().loaded)) void loadTripData(tripId)
    })
  }
  const stopAuth = useAuthStore.subscribe((now, before) => {
    if (now.account?.email === before.account?.email) return
    // Signed out: what the server has is wiped from this device. What it does not
    // have yet stays, or signing out in the mountains would lose it.
    if (before.account && !now.account)
      void loadedFromDevice(useTripData).then(() =>
        edit(before.account?.email ?? '', () => ({ trips: {} })),
      )
    useTripData.setState({ loaded: {} })
    wake()
  })
  wake()
  globalThis.addEventListener?.('online', wake)
  globalThis.addEventListener?.('focus', wake)
  return () => {
    stopAuth()
    globalThis.removeEventListener?.('online', wake)
    globalThis.removeEventListener?.('focus', wake)
    server = null
    clearTimeout(again)
    useTripData.setState({ loaded: {}, stalled: false })
  }
}

const NO_BOOK = EMPTY

/** One trip's things for a page, with the waiting changes already in them. */
export function useTripItems(tripId: string) {
  const owner = useAuthStore((s) => s.account?.email)
  const book = useTripData((s) => (owner ? (s.books[owner] ?? NO_BOOK) : NO_BOOK))
  const loaded = useTripData((s) => s.loaded[tripId])
  const stalled = useTripData((s) => s.stalled)

  useEffect(() => void loadTripData(tripId), [tripId, owner])

  return useMemo(() => {
    const lists = listsOf(book, tripId)
    const pile = book.pile.filter((c) => c.tripId === tripId)
    const of = <K extends Kind>(kind: K) =>
      withPile<TripItems[K]>(
        lists[kind] as TripItems[K][],
        pile.filter((c) => c.kind === kind) as unknown as Change<TripItems[K]>[],
        doMark as unknown as (item: TripItems[K], mark: Mark) => TripItems[K],
      )
    const expenses = of('expenses')
    const settlements = of('settlements')
    const plans = of('plans')
    const bookings = of('bookings')
    const checklist = of('checklist')
    const comments = of('comments')
    const checkIns = of('checkIns')
    const waiting = [expenses, settlements, plans, bookings, checklist, comments, checkIns]
    return {
      expenses: expenses.items,
      settlements: settlements.items,
      plans: plans.items,
      bookings: bookings.items,
      checklist: checklist.items,
      comments: comments.items,
      checkIns: checkIns.items,
      /** Ids of what the server has not taken yet. */
      waiting: new Set(stalled ? waiting.flatMap((w) => [...w.waiting]) : []),
      waitingCount: stalled ? pile.length : 0,
      clashes: book.clashes.filter((c) => c.mine.tripId === tripId),
      refused: book.refused.filter((r) => r.change.tripId === tripId),
      /** False only on the very first visit, before anything arrived. */
      known: tripId in book.trips || loaded === 'ready',
      offline: loaded === 'offline',
    }
  }, [book, tripId, loaded, stalled])
}
