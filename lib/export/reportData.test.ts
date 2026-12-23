import { beforeEach, describe, expect, it } from 'vitest'
import { useTripStore } from '../../store/useTripStore'
import { buildReport, reportFileName } from './reportData'

beforeEach(() => {
  useTripStore.getState().resetToSeed()
  useTripStore.getState().setCurrentUser('utkarsh')
})

const table = (scope: Parameters<typeof buildReport>[0], title: string) =>
  buildReport(scope).tables.find((t) => t.title === title)

describe('report data', () => {
  it('gives every expense row a cell for every column', () => {
    const expenses = table('expenses', 'Expenses')!
    expect(expenses.rows.length).toBe(useTripStore.getState().expenses.length)
    for (const row of expenses.rows) expect(row.length).toBe(expenses.head.length)
  })

  it('writes money in rupees, not paise', () => {
    const expenses = table('expenses', 'Expenses')!
    const airbnb = expenses.rows.find((row) => String(row[1]).startsWith('Old Manali Airbnb'))!
    expect(airbnb[7]).toBe(12600)
  })

  it('marks estimates in the description', () => {
    const rows = table('expenses', 'Expenses')!.rows
    expect(rows.some((row) => String(row[1]).includes('(estimate)'))).toBe(true)
  })

  it('reports a per-person line for each traveller', () => {
    expect(table('expenses', 'Per person')!.rows.length).toBe(4)
  })

  it('says so plainly when nobody owes anything', () => {
    const store = useTripStore.getState()
    for (const expense of store.expenses) store.removeExpense(expense.id)
    expect(table('expenses', 'Settle up')!.rows[0][0]).toBe('Everyone is settled up')
  })

  it('covers all nine days and all nine bookings in the itinerary export', () => {
    expect(table('itinerary', 'Itinerary')!.rows.length).toBe(9)
    expect(table('itinerary', 'Bookings')!.rows.length).toBe(9)
  })

  it('includes checklists only in the full pack', () => {
    expect(table('expenses', 'Checklists')).toBeUndefined()
    expect(table('everything', 'Checklists')!.rows.length).toBe(52)
  })

  it('drops empty tables so the PDF has no blank sections', () => {
    expect(buildReport('expenses').tables.every((t) => t.rows.length > 0)).toBe(true)
  })

  it('carries comments through with their author and target', () => {
    const store = useTripStore.getState()
    store.setCurrentUser('ankit')
    store.addComment('day', 'day-3', 'Malana start feels early')
    const comments = table('everything', 'Comments')!
    expect(comments.rows).toContainEqual([
      expect.any(String),
      'Ankit Kumar',
      'Day 3',
      'Malana start feels early',
    ])
  })

  it('names files with the scope and the date', () => {
    expect(reportFileName('expenses', 'pdf')).toMatch(/^the-himalayan-expenses-\d{4}-\d{2}-\d{2}\.pdf$/)
  })
})
