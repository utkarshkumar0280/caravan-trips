import { ApiProblem, createApi, type CallApi, type Schemas } from '../api/client'
import { apiBaseUrlFromEnv } from '../lib/apiBase'
import {
  connectTripData,
  type AnyChange,
  type Answer,
  type TripDataServer,
} from '../store/useTripData'
import type { Expense, ExpenseCategory, ExpenseStatus, Settlement, Split } from '../types/trip'

/** Expenses and payments, between the API's shapes and the ones the screens use. */

type ApiExpense = Schemas['ExpenseResponse']
type ApiSettlement = Schemas['SettlementResponse']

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
    foreign: e.fxRate ? { ...e.original, fxRate: e.fxRate, cameTo: e.amount.amountMinor } : undefined,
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

/** What went wrong, sorted by what we should do about it. */
function answerFor(change: AnyChange, error: unknown): Answer {
  if (!(error instanceof ApiProblem)) return { is: 'later' } // no signal
  const { status, message } = error
  // Nobody signed in, too busy, or broken for now: the change itself is fine.
  if (status === 401 || status === 408 || status === 429 || status >= 500) return { is: 'later' }
  if (status === 409 && error.current) {
    const current = error.current as { version: number; deleted: boolean; changedBy?: string }
    const item = current.deleted
      ? null
      : change.kind === 'expenses'
        ? expenseFromApi(error.current as ApiExpense)
        : settlementFromApi(error.current as ApiSettlement)
    return { is: 'clash', item, version: current.version, by: current.changedBy }
  }
  return { is: 'refused', why: message }
}

export function apiTripData(call: CallApi): TripDataServer {
  const send = async (change: AnyChange): Promise<Expense | Settlement | null> => {
    const trip = { trip_id: change.tripId }
    const idempotencyKey = change.key
    const basedOnVersion = String(change.basedOn)
    if (change.kind === 'settlements') {
      if (change.do === 'remove') {
        await call('DELETE', '/api/trips/{trip_id}/settlements/{settlement_id}', undefined, {
          params: { ...trip, settlement_id: change.id },
          query: { basedOnVersion },
          idempotencyKey,
        })
        return null
      }
      const saved = await call<ApiSettlement>(
        'POST',
        '/api/trips/{trip_id}/settlements',
        settlementToApi(change.item),
        { params: trip, idempotencyKey },
      )
      return saved.deleted ? null : settlementFromApi(saved)
    }

    const one = '/api/trips/{trip_id}/expenses/{expense_id}'
    const params = { ...trip, expense_id: change.id }
    if (change.do === 'remove') {
      await call('DELETE', one, undefined, { params, query: { basedOnVersion }, idempotencyKey })
      return null
    }
    const body = expenseToApi(change.item)
    const saved =
      change.do === 'add'
        ? await call<ApiExpense>('POST', '/api/trips/{trip_id}/expenses', body, {
            params: trip,
            idempotencyKey,
          })
        : await call<ApiExpense>(
            'PUT',
            one,
            {
              ...body,
              basedOnVersion: change.basedOn,
            } satisfies Schemas['ChangeExpenseRequest'],
            { params, idempotencyKey },
          )
    // A very late retry can hear that someone deleted it since.
    return saved.deleted ? null : expenseFromApi(saved)
  }

  return {
    load: async (tripId) => {
      const params = { trip_id: tripId }
      const [expenses, settlements] = await Promise.all([
        call<ApiExpense[]>('GET', '/api/trips/{trip_id}/expenses', undefined, { params }),
        call<ApiSettlement[]>('GET', '/api/trips/{trip_id}/settlements', undefined, { params }),
      ])
      return {
        expenses: expenses.map(expenseFromApi),
        settlements: settlements.map(settlementFromApi),
      }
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
