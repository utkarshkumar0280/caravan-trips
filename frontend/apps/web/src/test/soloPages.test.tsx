import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import App from '../App'
import { demoPlans } from '../data/soloTrip'
import { useAuthStore } from '../store/useAuthStore'
import { useTripsStore, type SavedTrip } from '../store/useTripsStore'

function open(path: string) {
  window.history.replaceState(null, '', path)
  render(<App />)
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

afterEach(() => {
  act(() => {
    useAuthStore.setState({ account: null })
    useTripsStore.setState({ trips: [] })
  })
})

describe('the solo demo pages', () => {
  it('opens every page from the menu, with no account', () => {
    open('/solo')
    for (const name of ['Safety', 'Money', 'Getting around', 'Meet people']) {
      fireEvent.click(screen.getByRole('link', { name }))
      expect(screen.getByRole('heading', { level: 1, name })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('link', { name: 'Today' }))
    expect(window.location.pathname).toBe('/solo')
  })

  it('shows a missed check-in once the 15 minutes are over, and one tap clears it everywhere', () => {
    open('/solo/safety')
    expect(screen.getByRole('heading', { name: 'Check-in due: tonight' })).toBeTruthy()
    click(/jump 50 minutes ahead/)
    expect(screen.getByRole('heading', { name: 'You missed a check-in: tonight' })).toBeTruthy()
    expect(screen.getByText(/Mum and Ankit would get an email now/)).toBeTruthy()

    click("I'm OK")
    fireEvent.click(screen.getByRole('link', { name: 'Today' }))
    expect(screen.getByRole('heading', { name: 'You are checked in' })).toBeTruthy()
  })

  it('puts the suggested taxi in the plan only when you confirm, and takes it out on undo', () => {
    open('/solo')
    expect(screen.queryByText('Shared taxi to Neer Garh')).toBeNull()
    click('Confirm')
    expect(screen.getByText('Shared taxi to Neer Garh')).toBeTruthy()
    expect(screen.getByText('₹750')).toBeTruthy() // breakfast, dinner and now the taxi
    click('Undo')
    expect(screen.queryByText('Shared taxi to Neer Garh')).toBeNull()

    click('Not now')
    expect(screen.getByText('Fine, your plan stays as it is.')).toBeTruthy()
    expect(screen.queryByText('Shared taxi to Neer Garh')).toBeNull()
  })

  it('offers someone signed in a trip, not another account', () => {
    act(() => useAuthStore.setState({ account: { name: 'Utkarsh', email: 'u@example.com' } }))
    open('/start/solo')
    expect(screen.queryByText('Create an account')).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Start planning' }))
    expect(window.location.pathname).toBe('/solo/setup')
  })

  it('counts a spend and its solo tax, and refuses more tax than spend', () => {
    open('/solo/money')
    expect(screen.getByText('₹1,025')).toBeTruthy()
    type('What was it?', 'Momos')
    type('Amount in rupees', '400')
    type('Extra because you were alone', '500')
    expect(screen.getByText('This cannot be more than the amount.')).toBeTruthy()
    type('Extra because you were alone', '50')
    click('Add spend')
    expect(screen.getByText('Momos')).toBeTruthy()
    expect(screen.getByText('₹1,075')).toBeTruthy()
  })

  it('only offers plans run by a hostel or a guide', () => {
    for (const plan of demoPlans) expect(plan.host).toMatch(/hostel|operator|guide/i)
    open('/solo/people')
    click('Join Beginner rafting group')
    expect(screen.getByText('You are in')).toBeTruthy()
  })
})

describe('the same pages on a real trip', () => {
  const kaza: SavedTrip = {
    id: 't9',
    kind: 'solo',
    name: 'Kaza on my own',
    destination: 'Kaza',
    startDate: '2027-06-01',
    endDate: '2027-06-05',
    currency: 'INR',
    style: { pace: 'slow', sleep: 'dorm', company: 'meet', dailyBudget: 200000 },
    contacts: [],
  }
  const openMine = (page: string, trip = kaza) => {
    act(() => {
      useAuthStore.setState({ account: { name: 'Utkarsh', email: 'u@example.com' } })
      useTripsStore.setState({ trips: [trip] })
    })
    open(`/trips/t9/${page}`)
  }

  it('never shows made-up fares, plans, numbers or check-ins', () => {
    for (const page of ['safety', 'money', 'getting-around', 'people']) {
      openMine(page)
      const main = within(screen.getByRole('main'))
      expect(main.queryByText(/Rishikesh|Haridwar|Tapovan|rafting|112|solo tax so far/i)).toBeNull()
      expect(screen.queryByRole('button', { name: "I'm OK" })).toBeNull()
      cleanup()
    }
  })

  it('works out the whole budget from your days', () => {
    openMine('money')
    expect(screen.getByText('₹10,000')).toBeTruthy()
    expect(screen.getByText(/₹2,000 a day for 5/)).toBeTruthy()
  })

  it('leads to the group home once a friend has joined', () => {
    openMine('money', { ...kaza, kind: 'group' })
    expect(window.location.pathname).toBe('/trips/t9')
  })

  it('keeps showing the trip you tried out as you move between pages', () => {
    act(() => {
      useTripsStore.setState({ trips: [kaza] })
    })
    open('/solo?trip=t9')
    fireEvent.click(screen.getByRole('link', { name: 'Money' }))
    expect(screen.getByText('₹10,000')).toBeTruthy()
  })
})
