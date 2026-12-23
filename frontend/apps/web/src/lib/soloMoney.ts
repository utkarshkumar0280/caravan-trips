/**
 * Money for one person. In a group trip the hard question is "who owes whom"
 * (lib/split.ts). Alone, nobody owes you anything, so the questions change:
 *
 * 1. How much can I still spend today, and for the rest of the trip?
 * 2. How much extra am I paying just for being alone (the "solo tax")?
 *
 * All amounts are integer paise, like everywhere else.
 */

/** The three things these sums need to know about a spend. */
export interface Spend {
  date: string
  amount: number
  soloExtra?: number
}

export function spentOn(spends: readonly Spend[], date: string): number {
  return spends.filter((s) => s.date === date).reduce((sum, s) => sum + s.amount, 0)
}

export function totalSpent(spends: readonly Spend[]): number {
  return spends.reduce((sum, s) => sum + s.amount, 0)
}

/** Paise paid only because you travel alone. */
export function soloTax(spends: readonly Spend[]): number {
  return spends.reduce((sum, s) => sum + (s.soloExtra ?? 0), 0)
}

/** Whole days from start to end, both included. 26 to 30 Dec is 5 days. */
export function tripDays(startDate: string, endDate: string): number {
  const ms = Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)
  return Math.max(1, Math.round(ms / 86_400_000) + 1)
}

export interface BudgetPicture {
  budget: number
  spent: number
  left: number
  /** What is left, shared over the days still to come (today included). */
  perDayFromNow: number
  todaySpent: number
  todayLeft: number
}

/**
 * The whole money picture on one card. `today` must be a trip date; days
 * before today count as used up.
 */
export function budgetPicture(
  dailyBudget: number,
  startDate: string,
  endDate: string,
  spends: readonly Spend[],
  today: string,
): BudgetPicture {
  const days = tripDays(startDate, endDate)
  const budget = dailyBudget * days
  const spent = totalSpent(spends)
  const left = budget - spent
  const daysLeft = Math.max(1, tripDays(today, endDate))
  const todaySpent = spentOn(spends, today)
  return {
    budget,
    spent,
    left,
    perDayFromNow: Math.floor((left + todaySpent) / daysLeft),
    todaySpent,
    todayLeft: dailyBudget - todaySpent,
  }
}
