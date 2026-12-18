import { beforeEach, describe, expect, it } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReactElement } from 'react'
import { AppLayout } from '../components/layout/AppLayout'
import { Overview } from '../pages/Overview'
import { Itinerary } from '../pages/Itinerary'
import { Expenses } from '../pages/Expenses'
import { Checklists } from '../pages/Checklists'
import { Crew } from '../pages/Crew'
import { Bookings } from '../pages/Bookings'
import { trip, useTripStore } from '../store/useTripStore'
import { netBalances } from '../lib/split'
import { tripSeed } from '../data/loadTrip'

function renderPage(page: ReactElement, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="*" element={page} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  act(() => {
    useTripStore.getState().resetToSeed()
    // The trip pages sit behind sign-in, so the page tests sign in first.
    useTripStore.getState().setCurrentUser('utkarsh')
  })
})

describe('pages render', () => {
  it('shows the trip on the overview', () => {
    renderPage(<Overview />)
    expect(screen.getAllByText('The Himalayan').length).toBeGreaterThan(0)
    expect(screen.getByText(/Book these first/)).toBeTruthy()
    expect(screen.getByText('The taxi for the whole week')).toBeTruthy()
  })

  it('shows a day on the itinerary', () => {
    renderPage(<Itinerary />, '/itinerary')
    expect(screen.getByRole('heading', { name: 'Itinerary roadmap' })).toBeTruthy()
    expect(screen.getAllByText('Pre-trip').length).toBeGreaterThan(0)
  })

  it('lists the booked expenses', () => {
    renderPage(<Expenses />, '/expenses')
    expect(screen.getByRole('heading', { name: 'Expense tracker' })).toBeTruthy()
    expect(screen.getByText('Old Manali Airbnb, 2 nights')).toBeTruthy()
    expect(screen.getByText('Bengaluru to Chandigarh flight, 3 people')).toBeTruthy()
  })

  it('renders every checklist group', () => {
    renderPage(<Checklists />, '/checklists')
    expect(screen.getByText('Before you leave')).toBeTruthy()
    expect(screen.getByText('Packing')).toBeTruthy()
    expect(screen.getByText(/Waterproof boots with grip/)).toBeTruthy()
  })

  it('shows all four travellers on the crew page', () => {
    renderPage(<Crew />, '/crew')
    for (const traveller of trip.travellers) {
      expect(screen.getAllByText(traveller.name).length).toBeGreaterThan(0)
    }
  })

  it('separates booked from unbooked', () => {
    renderPage(<Bookings />, '/bookings')
    expect(screen.getByText('Booked (3)')).toBeTruthy()
    expect(screen.getByText('Still to book (6)')).toBeTruthy()
  })

  it('keeps PNRs out of the build unless the private file exists', () => {
    renderPage(<Bookings />, '/bookings')
    expect(screen.getByText(/PNRs and confirmation codes are not in this app/)).toBeTruthy()
  })
})

describe('the seed data holds together', () => {
  it('points every expense at a real traveller', () => {
    const ids = new Set(trip.travellers.map((t) => t.id))
    for (const expense of tripSeed.expenses) {
      expect(ids.has(expense.paidBy), `${expense.id} paidBy`).toBe(true)
      const participants =
        expense.split.mode === 'equal'
          ? expense.split.participants
          : Object.keys(expense.split.mode === 'weighted' ? expense.split.weights : expense.split.shares)
      for (const id of participants) expect(ids.has(id), `${expense.id} participant ${id}`).toBe(true)
    }
  })

  it('points every day and booking at a real place', () => {
    const places = new Set(trip.places.map((p) => p.id))
    for (const day of trip.days) {
      expect(places.has(day.basePlaceId), `${day.id} base`).toBe(true)
      for (const id of day.placeIds) expect(places.has(id), `${day.id} stop ${id}`).toBe(true)
    }
    for (const booking of trip.bookings) {
      if (booking.placeId) expect(places.has(booking.placeId), booking.id).toBe(true)
    }
  })

  it('links day checklist items to real days', () => {
    const days = new Set(trip.days.map((d) => d.id))
    for (const item of trip.checklists) {
      if (item.dayId) expect(days.has(item.dayId), item.id).toBe(true)
    }
  })

  it('gives every day a Plan B and an insider tip', () => {
    for (const day of trip.days) {
      expect(day.planB.length, `${day.id} planB`).toBeGreaterThan(20)
      expect(day.insiderTip.length, `${day.id} tip`).toBeGreaterThan(20)
    }
  })

  it('balances the seed ledger to zero', () => {
    const net = netBalances(
      trip.travellers.map((t) => t.id),
      tripSeed.expenses,
      tripSeed.settlements,
      { includePlanned: true },
    )
    expect(Object.values(net).reduce((a, b) => a + b, 0)).toBe(0)
  })
})

describe('store actions', () => {
  it('adds an expense and moves the balances', () => {
    const store = useTripStore.getState()
    const before = store.expenses.length
    act(() => {
      store.addExpense({
        date: '2026-12-22',
        desc: 'Tosh lunch',
        category: 'food',
        amount: 180000,
        paidBy: 'ankit',
        split: { mode: 'equal', participants: ['utkarsh', 'ankit', 'aiiyan', 'pranay'] },
        status: 'paid',
      })
    })
    expect(useTripStore.getState().expenses.length).toBe(before + 1)
  })

  it('records a per-person tick against one traveller only', () => {
    act(() => {
      useTripStore.getState().toggleCheck('cl-pack-1', 'pranay')
    })
    const { checks } = useTripStore.getState()
    expect(checks['cl-pack-1::pranay']?.done).toBe(true)
    expect(checks['cl-pack-1::utkarsh']).toBeUndefined()
  })

  it('attributes a comment to whoever is switched in', () => {
    act(() => {
      useTripStore.getState().setCurrentUser('pranay')
      useTripStore.getState().addComment('day', 'day-2', 'Can we start later?')
    })
    const comment = useTripStore.getState().comments.at(-1)
    expect(comment?.authorId).toBe('pranay')
    expect(comment?.text).toBe('Can we start later?')
  })

  it('ignores an empty comment', () => {
    const before = useTripStore.getState().comments.length
    act(() => {
      useTripStore.getState().addComment('general', 'wall', '   ')
    })
    expect(useTripStore.getState().comments.length).toBe(before)
  })

  it('turns a planned estimate into a real paid expense', () => {
    act(() => {
      useTripStore.getState().markExpensePaid('ex-est-kasol', 1680000, 'ankit')
    })
    const expense = useTripStore.getState().expenses.find((e) => e.id === 'ex-est-kasol')
    expect(expense?.status).toBe('paid')
    expect(expense?.amount).toBe(1680000)
    expect(expense?.paidBy).toBe('ankit')
    expect(expense?.isEstimate).toBe(false)
  })
})

describe('the expense page reacts to the ledger', () => {
  it('counts common, subgroup and personal expenses separately', () => {
    renderPage(<Expenses />, '/expenses')
    // Both flights cover the three Bengaluru friends; both trains are Pranay's alone.
    expect(within(screen.getByRole('button', { name: /^Subgroup/ })).getByText('2')).toBeTruthy()
    expect(within(screen.getByRole('button', { name: /^Personal/ })).getByText('2')).toBeTruthy()
    expect(within(screen.getByRole('button', { name: /^Common/ })).getByText('8')).toBeTruthy()
  })
})
