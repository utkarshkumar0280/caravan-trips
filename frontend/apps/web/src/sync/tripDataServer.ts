import { ApiProblem, createApi, type CallApi, type Path, type Schemas } from '../api/client'
import { apiBaseUrlFromEnv } from '../lib/apiBase'
import {
  connectTripData,
  type AnyChange,
  type Answer,
  type Kind,
  type Lists,
  type TripDataServer,
  type TripItems,
} from '../store/useTripData'
import type { PlannedCheckIn } from '../lib/checkIns'
import type { Mark } from '../lib/pendingChanges'
import type { Check, CheckGroup, Plan, PlanKind, Ticket, TicketType } from '../types/plan'
import type {
  Comment,
  CommentTarget,
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  Settlement,
  Split,
} from '../types/trip'

/** Everything inside a trip, between the API's shapes and the ones the screens use. */

type ApiExpense = Schemas['ExpenseResponse']
type ApiSettlement = Schemas['SettlementResponse']
type Saved = { deleted: boolean }

function splitFromApi(split: ApiExpense['split']): Split {
  switch (split.mode) {
    case 'equal':
      return { mode: 'equal', participants: split.participants ?? [] }
    case 'weighted':
      return { mode: 'weighted', weights: split.weights ?? {} }
    case 'exact':
      return { mode: 'exact', shares: split.amountsMinor ?? {} }
  }
}

export function expenseFromApi(e: ApiExpense): Expense {
  return {
    id: e.id,
    date: e.date,
    desc: e.description,
    category: e.category as ExpenseCategory,
    amount: e.amount.amountMinor,
    paidBy: e.paidBy,
    split: splitFromApi(e.split),
    status: e.status as ExpenseStatus,
    note: e.note ?? undefined,
    createdBy: e.addedBy ?? '',
    createdAt: e.createdAt,
    version: e.version,
    changedBy: e.changedBy ?? undefined,
    changedAt: e.changedAt ?? undefined,
    isPrivate: e.private || undefined,
    soloExtra: e.soloExtraMinor ?? undefined,
    foreign: e.fxRate
      ? { ...e.original, fxRate: e.fxRate, cameTo: e.amount.amountMinor }
      : undefined,
  }
}

export function expenseToApi(e: Expense, homeCurrency = 'INR'): Schemas['CreateExpenseRequest'] {
  // An untouched foreign amount goes back as it was paid, with its rate. If someone
  // typed another amount, they typed it in the home currency.
  const foreign = e.foreign?.cameTo === e.amount ? e.foreign : undefined
  return {
    description: e.desc,
    category: e.category,
    date: e.date,
    status: e.status,
    paidBy: e.paidBy,
    amount: foreign
      ? { amountMinor: foreign.amountMinor, currency: foreign.currency }
      : { amountMinor: e.amount, currency: homeCurrency },
    fxRate: foreign?.fxRate ?? null,
    split: e.split.mode === 'exact' ? { mode: 'exact', amountsMinor: e.split.shares } : e.split,
    note: e.note || null,
    private: e.isPrivate ?? false,
    soloExtraMinor: e.soloExtra || null,
  }
}

export function settlementFromApi(s: ApiSettlement): Settlement {
  return {
    id: s.id,
    date: s.date,
    from: s.from,
    to: s.to,
    amount: s.amountMinor,
    note: s.note ?? undefined,
    createdAt: s.createdAt,
    createdBy: s.addedBy ?? undefined,
    version: s.version,
  }
}

const settlementToApi = (s: Settlement): Schemas['CreateSettlementRequest'] => ({
  from: s.from,
  to: s.to,
  amountMinor: s.amount,
  date: s.date,
  note: s.note || null,
})

const planFromApi = (p: Schemas['PlanResponse']): Plan => ({
  ...p,
  kind: p.kind as PlanKind,
  time: p.time ?? undefined,
  place: p.place ?? undefined,
  note: p.note ?? undefined,
  createdBy: p.addedBy ?? undefined,
  changedBy: p.changedBy ?? undefined,
})

const planToApi = (p: Plan): Schemas['PlanBody'] => ({
  date: p.date,
  time: p.time || null,
  kind: p.kind,
  title: p.title,
  place: p.place || null,
  note: p.note || null,
})

const ticketFromApi = (b: Schemas['BookingResponse']): Ticket => ({
  ...b,
  type: b.type as TicketType,
  time: b.time ?? undefined,
  endDate: b.endDate ?? undefined,
  endTime: b.endTime ?? undefined,
  bookBy: b.bookBy ?? undefined,
  provider: b.provider ?? undefined,
  address: b.address ?? undefined,
  note: b.note ?? undefined,
  createdBy: b.addedBy ?? undefined,
  changedBy: b.changedBy ?? undefined,
})

const ticketToApi = (b: Ticket): Schemas['BookingBody'] => ({
  type: b.type,
  title: b.title,
  booked: b.booked,
  date: b.date,
  time: b.time || null,
  endDate: b.endDate || null,
  endTime: b.endTime || null,
  bookBy: b.bookBy || null,
  who: b.who,
  provider: b.provider || null,
  address: b.address || null,
  note: b.note || null,
})

const checkFromApi = (c: Schemas['ChecklistResponse']): Check => ({
  ...c,
  group: c.group as CheckGroup,
  detail: c.detail ?? undefined,
  assignee: c.assignee ?? undefined,
  due: c.due ?? undefined,
  createdBy: c.addedBy ?? undefined,
  changedBy: c.changedBy ?? undefined,
})

const checkToApi = (c: Check): Schemas['ChecklistBody'] => ({
  group: c.group,
  text: c.text,
  detail: c.detail || null,
  perPerson: c.perPerson,
  assignee: c.assignee || null,
  due: c.due || null,
})

const commentFromApi = (c: Schemas['CommentResponse']): Comment => ({
  id: c.id,
  targetType: c.about === 'trip' ? 'general' : (c.about as CommentTarget),
  targetId: c.aboutId ?? '',
  authorId: c.addedBy ?? '',
  text: c.text,
  createdAt: c.createdAt,
  editedAt: c.changedAt ?? undefined,
  reactions: c.reactions,
  version: c.version,
})

const commentToApi = (c: Comment): Schemas['CommentBody'] => ({
  about: c.targetType === 'general' ? 'trip' : (c.targetType as 'day' | 'booking' | 'expense'),
  aboutId: c.targetId || null,
  text: c.text,
})

const checkInFromApi = (c: Schemas['CheckInResponse']): PlannedCheckIn => ({
  ...c,
  at: c.due,
  doneAt: c.doneAt ?? undefined,
  toldAt: c.toldAt ?? undefined,
})

const checkInToApi = (c: PlannedCheckIn): Schemas['CheckInBody'] => ({
  date: c.date,
  time: c.time,
  zone: c.zone,
  label: c.label,
})

/** How each kind travels: where it lives, and its shape on both sides. */
interface Route<K extends Kind> {
  list: Path
  one: Path
  idName: string
  fromApi: (answer: never) => TripItems[K]
  toApi: (item: TripItems[K]) => unknown
  /** Where a tick, a reaction or an "I'm OK" goes. */
  mark?: { path: Path; body?: (mark: Mark) => unknown }
}
const trip = '/api/trips/{trip_id}'
const ROUTES: { [K in Kind]: Route<K> } = {
  expenses: {
    list: `${trip}/expenses`,
    one: `${trip}/expenses/{expense_id}`,
    idName: 'expense_id',
    fromApi: expenseFromApi,
    toApi: (e) => expenseToApi(e),
  },
  settlements: {
    list: `${trip}/settlements`,
    one: `${trip}/settlements/{settlement_id}`,
    idName: 'settlement_id',
    fromApi: settlementFromApi,
    toApi: settlementToApi,
  },
  plans: {
    list: `${trip}/plans`,
    one: `${trip}/plans/{item_id}`,
    idName: 'item_id',
    fromApi: planFromApi,
    toApi: planToApi,
  },
  bookings: {
    list: `${trip}/bookings`,
    one: `${trip}/bookings/{item_id}`,
    idName: 'item_id',
    fromApi: ticketFromApi,
    toApi: ticketToApi,
  },
  checklist: {
    list: `${trip}/checklist`,
    one: `${trip}/checklist/{item_id}`,
    idName: 'item_id',
    fromApi: checkFromApi,
    toApi: checkToApi,
    mark: { path: `${trip}/checklist/{item_id}/tick`, body: ({ on }) => ({ done: on }) },
  },
  comments: {
    list: `${trip}/comments`,
    one: `${trip}/comments/{item_id}`,
    idName: 'item_id',
    fromApi: commentFromApi,
    toApi: commentToApi,
    mark: { path: `${trip}/comments/{item_id}/reaction`, body: ({ emoji, on }) => ({ emoji, on }) },
  },
  checkIns: {
    list: `${trip}/check-ins`,
    one: `${trip}/check-ins/{item_id}`,
    idName: 'item_id',
    fromApi: checkInFromApi,
    toApi: checkInToApi,
    mark: { path: `${trip}/check-ins/{item_id}/ok` },
  },
}
const KINDS = Object.keys(ROUTES) as Kind[]

/** One change on the wire. What a change sends differs from an "add" only in naming its version. */
function bodyOf(change: AnyChange): object {
  const body = ROUTES[change.kind].toApi(change.item as never) as object
  if (change.do === 'add') return body
  // Only the words of a comment can change, never what it is about.
  const changed = change.kind === 'comments' ? { text: change.item.text } : body
  return { ...changed, basedOnVersion: change.basedOn }
}

/** What went wrong, sorted by what we should do about it. */
function answerFor(change: AnyChange, error: unknown): Answer {
  if (!(error instanceof ApiProblem)) return { is: 'later' } // no signal
  const { status, message } = error
  // Nobody signed in, too busy, or broken for now: the change itself is fine.
  if (status === 401 || status === 408 || status === 429 || status >= 500) return { is: 'later' }
  if (status === 409 && error.current) {
    const current = error.current as { version: number; deleted: boolean; changedBy?: string }
    const item = current.deleted ? null : ROUTES[change.kind].fromApi(error.current as never)
    return { is: 'clash', item, version: current.version, by: current.changedBy }
  }
  return { is: 'refused', why: message }
}

export function apiTripData(call: CallApi): TripDataServer {
  const send = async (change: AnyChange): Promise<TripItems[Kind] | null> => {
    const route = ROUTES[change.kind]
    const params = { trip_id: change.tripId, [route.idName]: change.id }
    const idempotencyKey = change.key
    if (change.do === 'remove') {
      const query = { basedOnVersion: String(change.basedOn) }
      await call('DELETE', route.one, undefined, { params, query, idempotencyKey })
      return null
    }
    const saved =
      change.do === 'mark' && change.mark && route.mark
        ? await call<Saved>('PUT', route.mark.path, route.mark.body?.(change.mark), { params })
        : change.do === 'add'
          ? await call<Saved>('POST', route.list, bodyOf(change), { params, idempotencyKey })
          : await call<Saved>('PUT', route.one, bodyOf(change), { params, idempotencyKey })
    // A very late retry can hear that someone deleted it since.
    return saved.deleted ? null : route.fromApi(saved as never)
  }

  return {
    load: async (tripId) => {
      const params = { trip_id: tripId }
      const lists = await Promise.all(
        KINDS.map(async (kind) => {
          const { list, fromApi } = ROUTES[kind]
          const found = await call<never[]>('GET', list, undefined, { params })
          return [kind, found.map((item) => fromApi(item))]
        }),
      )
      return Object.fromEntries(lists) as Lists
    },
    send: async (change) => {
      try {
        return { is: 'done', item: await send(change) }
      } catch (error) {
        return answerFor(change, error)
      }
    },
  }
}

/** Called once from main.tsx, after sign-in. With no API there are no trips to fill. */
export function startTripDataFromEnv(): void {
  const baseUrl = apiBaseUrlFromEnv()
  if (baseUrl !== null) connectTripData(apiTripData(createApi(baseUrl)))
}
