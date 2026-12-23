import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'
import { useAuthStore } from '../store/useAuthStore'
import { useTripsStore } from '../store/useTripsStore'
import { useTripStore } from '../store/useTripStore'

function goTo(path: string) {
  window.history.replaceState(null, '', path)
}

function type(label: RegExp | string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function click(name: RegExp | string, role: 'button' | 'link' = 'button') {
  fireEvent.click(screen.getByRole(role, { name }))
}

/** Signs an account in without walking the whole email-link flow. */
function signedIn() {
  act(() => {
    useAuthStore.setState({ account: { name: 'Utkarsh', email: 'utkarsh@gmail.com' }, pending: null })
  })
}

beforeEach(() => {
  act(() => {
    useAuthStore.getState().signOut()
    useTripStore.getState().signOut()
    useTripsStore.setState({ trips: [] })
  })
  goTo('/')
})

describe('solo or group, the fork everything hangs off', () => {
  it('asks which kind, and only picks where you start', () => {
    goTo('/start')
    render(<App />)
    expect(screen.getByText('This only picks where you start. You can invite friends to a solo trip later.')).toBeTruthy()
  })

  it('leads to the solo start page, which offers the demo with no account', () => {
    goTo('/start')
    render(<App />)
    click(/A solo trip/, 'link')

    expect(screen.getByRole('heading', { name: 'Travelling on your own' })).toBeTruthy()
    click('Open the solo demo', 'link')
    expect(screen.getByRole('heading', { name: /Today in Rishikesh/ })).toBeTruthy()
  })

  it('leads to the group start page, which offers the demo trip', () => {
    goTo('/start')
    render(<App />)
    click(/A group trip/, 'link')

    expect(screen.getByRole('heading', { name: "Let's get you started" })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Continue as Utkarsh/ })).toBeTruthy()
  })
})

describe('the solo demo', () => {
  it('shows today, the check-in and what today costs', () => {
    goTo('/solo')
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Check-in due: tonight' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: "Today's plan" })).toBeTruthy()
    expect(screen.getByText('Ganga Aarti at Triveni Ghat')).toBeTruthy()
    // ₹280 breakfast plus ₹350 dinner.
    expect(screen.getByText('₹630')).toBeTruthy()
  })

  it('says exactly who hears what if you go quiet, and when', () => {
    goTo('/solo')
    render(<App />)

    expect(screen.getByText('If you go quiet')).toBeTruthy()
    expect(screen.getByText('We email Mum and Ankit')).toBeTruthy()
    expect(screen.getByText(/Never more than 15 minutes, and by email only/)).toBeTruthy()
  })

  it('checks you in', () => {
    goTo('/solo')
    render(<App />)
    click("I'm OK")

    expect(screen.getByRole('heading', { name: 'You are checked in' })).toBeTruthy()
    expect(screen.getByText(/Checked in\. Your people know you are fine\./)).toBeTruthy()
  })
})

describe('setting up a solo trip', () => {
  it('walks the four steps and saves the trip', () => {
    goTo('/solo/setup')
    render(<App />)

    // 1. Where and when
    expect(screen.getByRole('heading', { name: 'Where and when' })).toBeTruthy()
    type('Where are you going?', 'Rishikesh')
    type('First day', '2026-12-26')
    type('Last day', '2026-12-30')
    click('Continue')

    // 2. Your style
    expect(screen.getByRole('heading', { name: 'Your style' })).toBeTruthy()
    fireEvent.click(screen.getByLabelText(/Slow: one thing a day/))
    click('Continue')

    // 3. Who should know
    expect(screen.getByRole('heading', { name: 'Who should know you are safe?' })).toBeTruthy()
    type('Their name', 'Mum')
    type('Their email', 'mum@example.com')
    click('Add')
    expect(screen.getByText('mum@example.com')).toBeTruthy()
    click('Continue')

    // 4. Check and finish
    expect(screen.getByRole('heading', { name: 'Check and finish' })).toBeTruthy()
    expect(screen.getByText('Slow: one thing a day')).toBeTruthy()
    expect(screen.getByText(/telling Mum/)).toBeTruthy()
    click('Start my trip')

    const saved = useTripsStore.getState().trips
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({
      kind: 'solo',
      destination: 'Rishikesh',
      checkIn: 'night',
      style: { pace: 'slow' },
    })
    expect(screen.getByRole('heading', { name: /Today in Rishikesh/ })).toBeTruthy()
  })

  it('will not go on without a destination and sensible dates', () => {
    goTo('/solo/setup')
    render(<App />)
    expect(screen.getByRole('button', { name: /Continue/ }).hasAttribute('disabled')).toBe(true)

    type('Where are you going?', 'Rishikesh')
    type('First day', '2026-12-30')
    type('Last day', '2026-12-26')
    expect(screen.getByText('The last day comes before the first.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Continue/ }).hasAttribute('disabled')).toBe(true)
  })

  it('lets you skip the people who should know, and says so on the summary', () => {
    goTo('/solo/setup')
    render(<App />)
    type('Where are you going?', 'Rishikesh')
    type('First day', '2026-12-26')
    type('Last day', '2026-12-30')
    click('Continue')
    click('Continue')
    click('Skip for now')

    expect(screen.getByText('Nobody yet. You can add someone later.')).toBeTruthy()
  })
})

describe('creating a group trip', () => {
  it('needs an account', () => {
    goTo('/trips/new')
    render(<App />)
    expect(window.location.pathname).toBe('/signin')
  })

  it('walks basics, crew and the money agreement, then lists the trip', () => {
    signedIn()
    goTo('/trips/new')
    render(<App />)

    // 1. Basics
    type('Trip name', 'The Himalayan')
    type('Where are you going?', 'Kasol and Manali')
    type('First day', '2026-12-21')
    type('Last day', '2026-12-28')
    click('Continue')

    // 2. Add your crew. Everyone joins as crew, never as admin.
    expect(screen.getByRole('heading', { name: 'Add your crew' })).toBeTruthy()
    type('Their name', 'Ankit')
    click('Add')
    expect(screen.getByText('Joins as crew · has not joined yet')).toBeTruthy()
    click('Continue')

    // 3. Money agreement, before anyone books.
    expect(screen.getByRole('heading', { name: 'Agree on money' })).toBeTruthy()
    type('Rough spend per person', '15000')
    expect(screen.getByText('About ₹15,000 each.')).toBeTruthy()
    fireEvent.click(screen.getByLabelText(/The group covers it between them/))
    click('Create the trip')

    const saved = useTripsStore.getState().trips
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({
      kind: 'group',
      name: 'The Himalayan',
      invited: ['Ankit'],
    })
    expect(saved[0].agreement).toMatchObject({
      splitRule: 'shared-equal',
      perPersonEstimate: 1500000,
      dropoutRule: 'group-covers',
    })
    // The person who wrote it has agreed; the crew have not.
    expect(Object.keys(saved[0].agreement!.agreedBy)).toEqual(['utkarsh@gmail.com'])

    expect(screen.getByRole('heading', { name: 'Your trips' })).toBeTruthy()
    expect(screen.getByText(/Trip created\. You are its admin/)).toBeTruthy()
  })

  it('will not go on without a name and sensible dates', () => {
    signedIn()
    goTo('/trips/new')
    render(<App />)
    expect(screen.getByRole('button', { name: /Continue/ }).hasAttribute('disabled')).toBe(true)

    type('Trip name', 'The Himalayan')
    type('First day', '2026-12-28')
    type('Last day', '2026-12-21')
    expect(screen.getByText('The last day comes before the first.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Continue/ }).hasAttribute('disabled')).toBe(true)
  })

  it('can skip the money agreement, and then says so on the trip card', () => {
    signedIn()
    goTo('/trips/new')
    render(<App />)
    type('Trip name', 'The Himalayan')
    type('First day', '2026-12-21')
    type('Last day', '2026-12-28')
    click('Continue')
    click('Skip for now')
    click('Skip for now')

    expect(useTripsStore.getState().trips[0].agreement).toBeNull()
    expect(screen.getByText('No money agreement yet')).toBeTruthy()
  })
})

describe('My trips', () => {
  it('lists both kinds with the thing each one needs', () => {
    signedIn()
    act(() => {
      useTripsStore.getState().addTrip({
        kind: 'solo',
        name: 'Rishikesh on my own',
        destination: 'Rishikesh',
        startDate: '2026-12-26',
        endDate: '2026-12-30',
        currency: 'INR',
        contacts: [],
      })
    })
    goTo('/trips')
    render(<App />)

    expect(screen.getByText('Rishikesh on my own')).toBeTruthy()
    expect(screen.getByText('Solo')).toBeTruthy()
    expect(screen.getByText('Just you')).toBeTruthy()
    // No trusted contacts yet, so that is what it asks for.
    expect(screen.getByText('Nobody knows your plan yet')).toBeTruthy()
  })

  it('offers both ways to start when there is nothing yet', () => {
    signedIn()
    goTo('/trips')
    render(<App />)

    expect(screen.getByText('No trips yet')).toBeTruthy()
    click('New solo trip', 'link')
    expect(screen.getByRole('heading', { name: 'Where and when' })).toBeTruthy()
  })
})
