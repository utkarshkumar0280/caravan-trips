import { describe, expect, it } from 'vitest'
import type { Expense, Settlement } from '../types/trip'
import {
  allocate,
  computeShares,
  exactSplitError,
  netBalances,
  scopeOf,
  settleUp,
  totalPerPerson,
} from './split'

const CREW = ['utkarsh', 'ankit', 'aiiyan', 'pranay']

function expense(partial: Partial<Expense> & Pick<Expense, 'id' | 'amount' | 'paidBy' | 'split'>): Expense {
  return {
    date: '2026-12-21',
    desc: 'test',
    category: 'misc',
    status: 'paid',
    createdBy: 'utkarsh',
    createdAt: '2026-12-21T10:00:00+05:30',
    ...partial,
  }
}

const sum = (shares: Record<string, number>) => Object.values(shares).reduce((a, b) => a + b, 0)

describe('allocate', () => {
  it('splits an even amount exactly', () => {
    expect(allocate(40000, { a: 1, b: 1, c: 1, d: 1 })).toEqual({ a: 10000, b: 10000, c: 10000, d: 10000 })
  })

  it('never loses a paisa when the amount does not divide evenly', () => {
    const shares = allocate(100, { a: 1, b: 1, c: 1 })
    expect(sum(shares)).toBe(100)
    expect(Object.values(shares).sort()).toEqual([33, 33, 34])
  })

  it('respects weights', () => {
    expect(allocate(100000, { a: 3, b: 1 })).toEqual({ a: 75000, b: 25000 })
  })

  it('is deterministic for equal remainders', () => {
    expect(allocate(100, { a: 1, b: 1, c: 1 })).toEqual(allocate(100, { c: 1, b: 1, a: 1 }))
  })

  it('handles a single person', () => {
    expect(allocate(170185, { pranay: 1 })).toEqual({ pranay: 170185 })
  })

  it('handles zero', () => {
    expect(allocate(0, { a: 1, b: 1 })).toEqual({ a: 0, b: 0 })
  })

  it('returns nothing for an empty group', () => {
    expect(allocate(1000, {})).toEqual({})
  })

  it('rejects weights that add up to zero', () => {
    expect(() => allocate(1000, { a: 0, b: 0 })).toThrow(/more than zero/)
  })

  it('rejects negative weights', () => {
    expect(() => allocate(1000, { a: 3, b: -1 })).toThrow(/negative/)
  })

  it('keeps the total exact across many awkward splits', () => {
    for (let amount = 1; amount <= 500; amount += 1) {
      for (const size of [2, 3, 4, 7]) {
        const weights = Object.fromEntries(
          Array.from({ length: size }, (_, i) => [`p${i}`, 1]),
        )
        expect(sum(allocate(amount, weights))).toBe(amount)
      }
    }
  })
})

describe('computeShares', () => {
  it('splits the real flight three ways', () => {
    const shares = computeShares(3340000, {
      mode: 'equal',
      participants: ['utkarsh', 'ankit', 'aiiyan'],
    })
    expect(sum(shares)).toBe(3340000)
    // Rs 33,400 over three people is Rs 11,133.33 each, so one person carries a paisa more.
    expect(Object.values(shares).sort()).toEqual([1113333, 1113333, 1113334])
  })

  it('splits the Airbnb four ways evenly', () => {
    expect(computeShares(1260000, { mode: 'equal', participants: CREW })).toEqual({
      utkarsh: 315000,
      ankit: 315000,
      aiiyan: 315000,
      pranay: 315000,
    })
  })

  it('passes exact shares through unchanged', () => {
    const shares = { utkarsh: 50000, ankit: 70000 }
    expect(computeShares(120000, { mode: 'exact', shares })).toEqual(shares)
  })
})

describe('exactSplitError', () => {
  it('accepts shares that add up', () => {
    expect(exactSplitError(1000, { a: 600, b: 400 })).toBeNull()
  })

  it('reports a shortfall', () => {
    expect(exactSplitError(1000, { a: 600, b: 300 })).toMatch(/100 paise short/)
  })

  it('reports an overage', () => {
    expect(exactSplitError(1000, { a: 600, b: 500 })).toMatch(/100 paise over/)
  })
})

describe('scopeOf', () => {
  const make = (participants: string[]) =>
    expense({ id: 'x', amount: 1000, paidBy: participants[0], split: { mode: 'equal', participants } })

  it('calls a whole-crew expense common', () => {
    expect(scopeOf(make(CREW), 4)).toBe('common')
  })

  it('calls a three-person expense a subgroup', () => {
    expect(scopeOf(make(['utkarsh', 'ankit', 'aiiyan']), 4)).toBe('subgroup')
  })

  it('calls a one-person expense personal', () => {
    expect(scopeOf(make(['pranay']), 4)).toBe('personal')
  })
})

describe('netBalances', () => {
  const expenses: Expense[] = [
    expense({
      id: 'flight',
      amount: 3340000,
      paidBy: 'aiiyan',
      split: { mode: 'equal', participants: ['utkarsh', 'ankit', 'aiiyan'] },
    }),
    expense({
      id: 'airbnb',
      amount: 1260000,
      paidBy: 'utkarsh',
      split: { mode: 'equal', participants: CREW },
    }),
    expense({
      id: 'taxi-estimate',
      amount: 4200000,
      paidBy: 'utkarsh',
      status: 'planned',
      split: { mode: 'equal', participants: CREW },
    }),
  ]

  it('ignores planned expenses by default', () => {
    const net = netBalances(CREW, expenses, [])
    // The odd paisa on the flight goes to aiiyan, first alphabetically among equal remainders.
    expect(net.aiiyan).toBe(3340000 - 1113334 - 315000)
    expect(net.pranay).toBe(-315000)
    expect(sum(net)).toBe(0)
  })

  it('includes planned expenses when asked', () => {
    const net = netBalances(CREW, expenses, [], { includePlanned: true })
    expect(net.pranay).toBe(-315000 - 1050000)
    expect(sum(net)).toBe(0)
  })

  it('applies settlements', () => {
    const settlement: Settlement = {
      id: 's1',
      date: '2026-12-28',
      from: 'pranay',
      to: 'utkarsh',
      amount: 315000,
      createdAt: '2026-12-28T09:00:00+05:30',
    }
    const net = netBalances(CREW, expenses, [settlement])
    expect(net.pranay).toBe(0)
    expect(sum(net)).toBe(0)
  })

  it('zeroes out everyone once every transfer is recorded', () => {
    const net = netBalances(CREW, expenses, [])
    const settlements: Settlement[] = settleUp(net).map((transfer, i) => ({
      id: `s${i}`,
      date: '2026-12-28',
      createdAt: '2026-12-28T09:00:00+05:30',
      ...transfer,
    }))
    const after = netBalances(CREW, expenses, settlements)
    expect(Object.values(after).every((value) => value === 0)).toBe(true)
  })
})

describe('settleUp', () => {
  it('returns nothing when everyone is square', () => {
    expect(settleUp({ a: 0, b: 0 })).toEqual([])
  })

  it('moves money from debtors to creditors and balances out', () => {
    const transfers = settleUp({ a: 10000, b: 5000, c: -9000, d: -6000 })
    expect(sum(Object.fromEntries(transfers.map((t, i) => [i, t.amount])))).toBe(15000)
    expect(transfers.every((t) => t.amount > 0)).toBe(true)
  })

  it('needs at most one fewer transfer than there are people', () => {
    expect(settleUp({ a: 30000, b: -10000, c: -10000, d: -10000 }).length).toBeLessThanOrEqual(3)
  })

  it('never has someone pay themselves', () => {
    const transfers = settleUp({ a: 1234, b: -1234 })
    expect(transfers).toEqual([{ from: 'b', to: 'a', amount: 1234 }])
  })
})

describe('totalPerPerson', () => {
  it('separates what is spent from what is only planned', () => {
    const totals = totalPerPerson(CREW, [
      expense({ id: 'a', amount: 1260000, paidBy: 'utkarsh', split: { mode: 'equal', participants: CREW } }),
      expense({
        id: 'b',
        amount: 4200000,
        paidBy: 'utkarsh',
        status: 'planned',
        split: { mode: 'equal', participants: CREW },
      }),
    ])
    expect(totals.pranay).toEqual({ paid: 315000, planned: 1050000, total: 1365000 })
  })
})
