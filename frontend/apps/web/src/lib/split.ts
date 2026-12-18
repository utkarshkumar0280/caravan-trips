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
 * Sort order shared with the Python engine: plain UTF-16 code-unit order
 * (the server sorts with `utf16_key` to match). `localeCompare` is not used because it
 * depends on the browser's language and would let two machines disagree.
 */
export function byCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Divides `total` by weight with the largest-remainder rule (ADR-002).
 *
 * Every share starts as floor(total * weight / sum). The paise left over go
 * one each to the people with the largest remainders; ties go to the id that
 * sorts first. The maths is done in BigInt so nothing is ever a float, and the
 * result always adds up to `total` exactly. The same rule runs in Python and is
 * checked against the shared golden vectors in `test-vectors/`.
 */
export function allocate(total: number, weights: Record<string, number>): Shares {
  const names = Object.keys(weights).sort(byCodeUnits)
  if (names.length === 0) return {}
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error('The total must be a whole, non-negative number of minor units')
  }
  if (names.some((name) => !Number.isSafeInteger(weights[name]) || weights[name] < 0)) {
    throw new Error('Split weights must be whole numbers and cannot be negative')
  }

  const weightSum = names.reduce((sum, name) => sum + BigInt(weights[name]), 0n)
  if (weightSum <= 0n) {
    throw new Error('Split weights must add up to more than zero')
  }

  const big = BigInt(total)
  const shares: Shares = {}
  const remainders: Record<string, bigint> = {}
  let given = 0n
  for (const name of names) {
    const product = big * BigInt(weights[name])
    const share = product / weightSum
    remainders[name] = product % weightSum
    shares[name] = Number(share)
    given += share
  }

  // Every share was rounded down, so fewer than names.length paise are left.
  const leftover = Number(big - given)
  const byRemainder = [...names].sort((a, b) =>
    remainders[a] === remainders[b] ? byCodeUnits(a, b) : remainders[a] > remainders[b] ? -1 : 1,
  )
  for (let i = 0; i < leftover; i += 1) {
    shares[byRemainder[i]] += 1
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
    .sort((a, b) => b.amount - a.amount || byCodeUnits(a.id, b.id))

  const debtors = Object.entries(net)
    .filter(([, value]) => value < 0)
    .map(([id, value]) => ({ id, amount: -value }))
    .sort((a, b) => b.amount - a.amount || byCodeUnits(a.id, b.id))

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
