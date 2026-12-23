import { describe, expect, it } from 'vitest'
import { budgetPicture, soloTax, spentOn, totalSpent, tripDays } from './soloMoney'
import type { SoloSpend } from '../data/soloTrip'

const spends: SoloSpend[] = [
  {
    id: 'a',
    date: '2026-12-26',
    title: 'Room',
    category: 'stay',
    amount: 200_000,
    soloExtra: 80_000,
  },
  { id: 'b', date: '2026-12-27', title: 'Lunch', category: 'food', amount: 30_000 },
  {
    id: 'c',
    date: '2026-12-27',
    title: 'Taxi',
    category: 'transport',
    amount: 50_000,
    soloExtra: 25_000,
  },
]

describe('solo money', () => {
  it('counts trip days with both ends included', () => {
    expect(tripDays('2026-12-26', '2026-12-30')).toBe(5)
    expect(tripDays('2026-12-30', '2026-12-30')).toBe(1)
  })

  it('adds up spends, one day, and the solo tax', () => {
    expect(totalSpent(spends)).toBe(280_000)
    expect(spentOn(spends, '2026-12-27')).toBe(80_000)
    expect(soloTax(spends)).toBe(105_000)
  })

  it('spreads what is left over the days left, counting today', () => {
    const money = budgetPicture(300_000, '2026-12-26', '2026-12-30', spends, '2026-12-27')
    expect(money.budget).toBe(1_500_000)
    expect(money.left).toBe(1_220_000)
    // 4 days left (27 to 30). Today's spends go back in, so today is not counted twice.
    expect(money.perDayFromNow).toBe(Math.floor((1_220_000 + 80_000) / 4))
    expect(money.todayLeft).toBe(220_000)
  })
})
