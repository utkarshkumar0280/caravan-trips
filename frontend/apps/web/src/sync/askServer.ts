import { ApiProblem, createApi, type CallApi, type Schemas } from '../api/client'
import { apiBaseUrlFromEnv } from '../lib/apiBase'
import { connectAsk, type AskServer, type DraftExpense } from '../store/useAsk'
import { toISODate } from '../lib/dates'
import { splitFromApi } from './tripDataServer'
import type { ExpenseCategory } from '../types/trip'

/** Ask Caravan over HTTP. A small model on a laptop thinks for a minute, so we wait longer here. */
const PATIENCE_MS = 170_000

const draftFromApi = (r: Schemas['CreateExpenseRequest']): DraftExpense => ({
  date: r.date,
  desc: r.description,
  category: r.category as ExpenseCategory,
  amount: r.amount.amountMinor,
  paidBy: r.paidBy,
  split: splitFromApi(r.split),
  status: r.status,
  isPrivate: r.private || undefined,
})

export function apiAsk(call: CallApi): AskServer {
  return {
    state: async () => {
      const { on, leaves } = await call<Schemas['AiState']>('GET', '/api/ask')
      return { on, leaves: leaves ?? undefined }
    },
    ask: async (tripId, question, earlier, mayLeave) => {
      const body: Schemas['AskRequest'] = { question, earlier, mayLeave, today: toISODate() }
      try {
        const { text, lookedAt, draft, leftToday } = await call<Schemas['AskResponse']>(
          'POST',
          '/api/trips/{trip_id}/ask',
          body,
          { params: { trip_id: tripId }, patienceMs: PATIENCE_MS },
        )
        const made = draft && { expense: draftFromApi(draft.request), shares: draft.sharesMinor }
        return { ok: true, answer: { text, lookedAt, leftToday, draft: made ?? undefined } }
      } catch (error) {
        const why =
          error instanceof ApiProblem ? error.message : 'No answer came. Your signal may be gone.'
        return { ok: false, why }
      }
    },
  }
}

/** Called once from main.tsx. Without a server there is nobody to ask. */
export function startAskFromEnv(): void {
  const baseUrl = apiBaseUrlFromEnv()
  if (baseUrl !== null) connectAsk(apiAsk(createApi(baseUrl)))
}
