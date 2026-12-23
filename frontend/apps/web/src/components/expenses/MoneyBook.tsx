import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { Expense, Settlement } from '../../types/trip'
import { ledgerOf, type LedgerView } from '../../store/selectors'
import { trip as demoTrip, useTripStore } from '../../store/useTripStore'
import { useSignedInId } from '../../store/selectors'
import { addItem, changeItem, removeItem, useTripItems } from '../../store/useTripData'
import { isTripAdmin, type SavedTrip } from '../../store/useTripsStore'
import { canChangeExpense } from '../../lib/roles'
import { personFrom, type Person } from '../ui/Avatar'

/**
 * One trip's money, for the expense screens. The demo trip and your own trips
 * keep theirs in different places, but the screens must not care. So each gives
 * the screens a book like this one, and there is one set of screens.
 */
export type NewExpense = Omit<Expense, 'id' | 'createdAt' | 'createdBy'>
export type NewPayment = Omit<Settlement, 'id' | 'createdAt'>

export interface MoneyBook {
  /** Everyone who was ever in the trip. Old expenses still name them. */
  people: Person[]
  person: (id: string) => Person
  /** Those in the trip now. A new expense starts shared between them. */
  inTrip: string[]
  me: string
  expenses: Expense[]
  settlements: Settlement[]
  ledger: LedgerView
  /** Ids of what the server has not taken yet. */
  waiting: ReadonlySet<string>
  /** The trip's days, to link an expense to one. */
  days: { id: string; label: string }[]
  /** Whether an expense can be hidden from the rest. */
  hasPrivate: boolean
  /** A trip on your own: nothing to split, and every expense is yours alone. */
  solo: boolean
  /** Only the demo has comments so far. */
  isDemo: boolean

  /** Yours, or you are an admin. The server checks the same rule (ADR-0020). */
  canChange: (expense: Expense) => boolean
  add: (expense: NewExpense) => void
  change: (expense: Expense) => void
  remove: (expense: Expense) => void
  pay: (payment: NewPayment) => void
  undoPayment: (payment: Settlement) => void
}

const Book = createContext<MoneyBook | null>(null)

export function useMoneyBook(): MoneyBook {
  const book = useContext(Book)
  if (!book) throw new Error('This belongs inside a money book.')
  return book
}

const byId = (people: Person[]) => (id: string) =>
  people.find((p) => p.id === id) ?? personFrom({ id, name: 'Someone' })

const NONE_WAITING: ReadonlySet<string> = new Set()
const DEMO_DAYS = demoTrip.days.map((d) => ({ id: d.id, label: `Day ${d.dayNumber}: ${d.title}` }))

export function DemoMoneyBook({ children }: { children: ReactNode }) {
  const store = useTripStore()
  const me = useSignedInId()
  const people = demoTrip.travellers
  const { expenses, settlements } = store

  const ledger = useMemo(
    () =>
      ledgerOf(
        people.map((p) => p.id),
        expenses,
        settlements,
      ),
    [people, expenses, settlements],
  )
  const book: MoneyBook = {
    people,
    person: byId(people),
    inTrip: people.map((p) => p.id).filter((id) => !store.removed.includes(id)),
    me,
    expenses,
    settlements,
    ledger,
    waiting: NONE_WAITING,
    days: DEMO_DAYS,
    hasPrivate: false,
    solo: false,
    isDemo: true,
    canChange: (expense) => canChangeExpense(store.roles, me, expense.createdBy),
    add: store.addExpense,
    change: ({ id, ...rest }) => store.updateExpense(id, rest),
    remove: ({ id }) => store.removeExpense(id),
    pay: store.addSettlement,
    undoPayment: ({ id }) => store.removeSettlement(id),
  }
  return <Book.Provider value={book}>{children}</Book.Provider>
}

export type TripMoney = ReturnType<typeof useTripItems>

/** The money of a trip that the server keeps. */
export function TripMoneyBook({
  trip,
  money,
  children,
}: {
  trip: SavedTrip
  money: TripMoney
  children: ReactNode
}) {
  const people = useMemo(() => (trip.members ?? []).map(personFrom), [trip.members])
  const me = trip.you ?? ''
  const { expenses, settlements, waiting } = money

  // Private expenses are yours alone, so they stay out of the trip's sums.
  const ledger = useMemo(
    () =>
      ledgerOf(
        people.map((p) => p.id),
        expenses.filter((e) => !e.isPrivate),
        settlements,
      ),
    [people, expenses, settlements],
  )
  const book: MoneyBook = {
    people,
    person: byId(people),
    inTrip: (trip.members ?? []).filter((m) => !m.removed).map((m) => m.id),
    me,
    expenses,
    settlements,
    ledger,
    waiting,
    days: [],
    hasPrivate: true,
    solo: trip.kind === 'solo',
    isDemo: false,
    canChange: (expense) => isTripAdmin(trip) || expense.createdBy === me,
    add: (expense) =>
      addItem('expenses', trip.id, {
        ...expense,
        createdBy: me,
        createdAt: new Date().toISOString(),
      }),
    change: (expense) => changeItem('expenses', trip.id, expense),
    remove: (expense) => removeItem('expenses', trip.id, expense),
    pay: (payment) =>
      addItem('settlements', trip.id, {
        ...payment,
        createdBy: me,
        createdAt: new Date().toISOString(),
      }),
    undoPayment: (payment) => removeItem('settlements', trip.id, payment),
  }
  return <Book.Provider value={book}>{children}</Book.Provider>
}
