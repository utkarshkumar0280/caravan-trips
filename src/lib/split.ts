import type { Expense, Settlement, Split } from '../types/trip'

/**
 * Expense splitting in integer paise.
 *
 * Ported from the tested Python ledger used while planning the trip. The two
 * rules that matter: never divide money in floating point, and never let a
 * rounded split miss the total by a paisa.
 */

export type Shares = Record<string, number>

/**
 * Divides `total` by weight, giving leftover paise to the largest remainders.
 * Ties break on name so the same input always produces the same output.
 */
export function allocate(total: number, weights: Record<string, number>): Shares {
  const names = Object.keys(weights)
  if (names.length === 0) return {}

  const weightSum = names.reduce((sum, name) => sum + weights[name], 0)
  if (weightSum <= 0) {
    throw new Error('Split weights must add up to more than zero')
  }
  if (names.some((name) => weights[name] < 0)) {
    throw new Error('Split weights cannot be negative')
  }

  const exact: Record<string, number> = {}
  const shares: Shares = {}
  for (const name of names) {
    exact[name] = (total * weights[name]) / weightSum
    shares[name] = Math.floor(exact[name])
  }

  // Every share was rounded down, so the leftover is always 0 to names.length - 1.
  const leftover = total - names.reduce((sum, name) => sum + shares[name], 0)
  const byRemainder = [...names].sort(
    (a, b) => exact[b] - shares[b] - (exact[a] - shares[a]) || a.localeCompare(b),
  )
  for (let i = 0; i < leftover; i += 1) {
    shares[byRemainder[i % byRemainder.length]] += 1
  }

  return shares
}

/** Resolves an expense's split rule into exact paise per person. */
export function computeShares(amount: number, split: Split): Shares {
  switch (split.mode) {
    case 'equal': {
      if (split.participants.length === 0) return {}
      const weights: Record<string, number> = {}
      for (const id of split.participants) weights[id] = 1
      return allocate(amount, weights)
    }
    case 'weighted':
      return allocate(amount, split.weights)
    case 'exact':
      return { ...split.shares }
  }
}

export function expenseShares(expense: Expense): Shares {
  return computeShares(expense.amount, expense.split)
}

export function participantsOf(split: Split): string[] {
  switch (split.mode) {
    case 'equal':
      return [...split.participants]
    case 'weighted':
      return Object.keys(split.weights)
    case 'exact':
      return Object.keys(split.shares)
  }
}

/** An exact split is only valid when its parts add up to the total. */
export function exactSplitError(amount: number, shares: Shares): string | null {
  const sum = Object.values(shares).reduce((a, b) => a + b, 0)
  if (sum === amount) return null
  const diff = amount - sum
  return diff > 0 ? `${diff} paise short of the total` : `${-diff} paise over the total`
}

/** 4 of 4 people is a group cost; fewer is a subgroup; one is personal. */
export type ExpenseScope = 'common' | 'subgroup' | 'personal'

export function scopeOf(expense: Expense, crewSize: number): ExpenseScope {
  const count = participantsOf(expense.split).length
  if (count <= 1) return 'personal'
  return count >= crewSize ? 'common' : 'subgroup'
}

export interface BalanceOptions {
  /** Include `planned` expenses as well as `paid` ones. */
  includePlanned?: boolean
}

/**
 * Net position per person. Positive means the group owes them money.
 * Planned expenses are excluded by default: nobody owes for a guess.
 */
export function netBalances(
  travellerIds: string[],
  expenses: Expense[],
  settlements: Settlement[],
  options: BalanceOptions = {},
): Record<string, number> {
  const net: Record<string, number> = {}
  for (const id of travellerIds) net[id] = 0

  for (const expense of expenses) {
    if (!options.includePlanned && expense.status !== 'paid') continue
    net[expense.paidBy] = (net[expense.paidBy] ?? 0) + expense.amount
    const shares = expenseShares(expense)
    for (const [id, share] of Object.entries(shares)) {
      net[id] = (net[id] ?? 0) - share
    }
  }

  for (const settlement of settlements) {
    net[settlement.from] = (net[settlement.from] ?? 0) + settlement.amount
    net[settlement.to] = (net[settlement.to] ?? 0) - settlement.amount
  }

  return net
}

export interface Transfer {
  from: string
  to: string
  amount: number
}

/**
 * Greedy settle-up: repeatedly match the biggest debtor to the biggest
 * creditor. For a group this size that always gives the fewest transfers.
 */
export function settleUp(net: Record<string, number>): Transfer[] {
  const creditors = Object.entries(net)
    .filter(([, value]) => value > 0)
    .map(([id, value]) => ({ id, amount: value }))
    .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id))

  const debtors = Object.entries(net)
    .filter(([, value]) => value < 0)
    .map(([id, value]) => ({ id, amount: -value }))
    .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id))

  const transfers: Transfer[] = []
  let ci = 0
  let di = 0
  while (ci < creditors.length && di < debtors.length) {
    const amount = Math.min(creditors[ci].amount, debtors[di].amount)
    transfers.push({ from: debtors[di].id, to: creditors[ci].id, amount })
    creditors[ci].amount -= amount
    debtors[di].amount -= amount
    if (creditors[ci].amount === 0) ci += 1
    if (debtors[di].amount === 0) di += 1
  }

  return transfers
}

/** What each person's trip costs them, whether or not they paid for it. */
export function totalPerPerson(
  travellerIds: string[],
  expenses: Expense[],
): Record<string, { paid: number; planned: number; total: number }> {
  const result: Record<string, { paid: number; planned: number; total: number }> = {}
  for (const id of travellerIds) result[id] = { paid: 0, planned: 0, total: 0 }

  for (const expense of expenses) {
    const shares = expenseShares(expense)
    for (const [id, share] of Object.entries(shares)) {
      if (!result[id]) result[id] = { paid: 0, planned: 0, total: 0 }
      if (expense.status === 'paid') result[id].paid += share
      else result[id].planned += share
      result[id].total += share
    }
  }

  return result
}

/** What each person has actually laid out so far. */
export function totalPaidBy(
  travellerIds: string[],
  expenses: Expense[],
): Record<string, number> {
  const result: Record<string, number> = {}
  for (const id of travellerIds) result[id] = 0
  for (const expense of expenses) {
    if (expense.status !== 'paid') continue
    result[expense.paidBy] = (result[expense.paidBy] ?? 0) + expense.amount
  }
  return result
}

export function sumByCategory(expenses: Expense[]): Record<string, { paid: number; planned: number }> {
  const result: Record<string, { paid: number; planned: number }> = {}
  for (const expense of expenses) {
    const bucket = (result[expense.category] ??= { paid: 0, planned: 0 })
    if (expense.status === 'paid') bucket.paid += expense.amount
    else bucket.planned += expense.amount
  }
  return result
}
