import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '../App'
import { createApi, type Schemas } from '../api/client'
import { apiSignIn } from '../sync/signInServer'
import { apiTripData } from '../sync/tripDataServer'
import { apiTrips } from '../sync/tripsServer'
import { connectSignIn, useAuthStore } from '../store/useAuthStore'
import { connectTripData, useTripData } from '../store/useTripData'
import { connectTrips, useTripsStore } from '../store/useTripsStore'

/**
 * Expenses on your own trips, against a small stand-in for the Python API. It keeps
 * the two rules that matter: a key is only used once, and a change must name the
 * version it was based on (ADR-0025).
 */
type ApiExpense = Schemas['ExpenseResponse']
type ApiSettlement = Schemas['SettlementResponse']

const ME = { id: 'a1', name: 'Utkarsh Kumar', email: 'utkarsh@gmail.com' }
const UTKARSH = { id: 'm1', name: 'Utkarsh Kumar', role: 'admin', removed: false } as const
const ANKIT = { id: 'm2', name: 'Ankit Rao', role: 'crew', removed: false } as const

const group: Schemas['TripResponse'] = {
  id: 't1',
  kind: 'group',
  name: 'Spiti',
  destination: 'Kaza',
  homeCurrency: 'INR',
  startDate: '2027-06-01',
  endDate: '2027-06-08',
  createdBy: 'm1',
  you: 'm1',
  members: [UTKARSH, ANKIT],
  invites: [],
}
const solo: Schemas['TripResponse'] = {
  ...group,
  id: 's1',
  kind: 'solo',
  name: 'Alone',
  members: [UTKARSH],
  yourSetup: {
    contacts: [],
    checkIn: 'night',
    style: { pace: 'slow', sleep: 'dorm', company: 'meet', dailyBudgetMinor: 100000 },
  },
}

function expense(changes: Partial<ApiExpense> = {}): ApiExpense {
  return {
    id: 'e1',
    description: 'Dinner in Kaza',
    category: 'food',
    date: '2027-06-02',
    status: 'paid',
    paidBy: 'm2',
    original: { amountMinor: 80000, currency: 'INR' },
    amount: { amountMinor: 80000, currency: 'INR' },
    split: { mode: 'equal', participants: ['m1', 'm2'] },
    sharesMinor: { m1: 40000, m2: 40000 },
    private: false,
    version: 1,
    deleted: false,
    addedBy: 'm2',
    createdAt: '2027-06-02T15:00:00Z',
    ...changes,
  } as ApiExpense
}

let signal: boolean
let you: string
let expenses: ApiExpense[]
let settlements: ApiSettlement[]
let keys: string[]
let disconnect: () => void

const server = (async (url: string, init: RequestInit) => {
  if (!signal) throw new TypeError('Failed to fetch')
  const say = (body: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status })
  const { pathname: path, searchParams } = new URL(url, 'http://localhost')
  const body = init.body ? JSON.parse(init.body as string) : {}
  if (path === '/api/auth/me') return say(ME)
  if (path === '/api/trips') return say([{ ...group, you }, solo])

  const [, , , , what, id] = path.split('/')
  if (init.method === 'GET')
    return say((what === 'expenses' ? expenses : settlements).filter((i) => !i.deleted))
  const key = (init.headers as Record<string, string>)['Idempotency-Key']
  expect(key).toBeTruthy()
  keys.push(key)
  if (what === 'settlements' && init.method === 'POST') {
    const made = { ...body, id: `s${settlements.length + 1}`, version: 1, deleted: false }
    settlements.push({ ...made, addedBy: 'm1', createdAt: '2027-06-03T09:00:00Z' })
    return say(settlements.at(-1), 201)
  }
  if (init.method === 'POST') {
    expenses.push(expense({ ...body, id: `e${expenses.length + 1}`, addedBy: 'm1', version: 1 }))
    return say(expenses.at(-1), 201)
  }
  const list = (what === 'expenses' ? expenses : settlements) as ApiExpense[]
  const now = list.find((i) => i.id === id)!
  const basedOn = body.basedOnVersion ?? Number(searchParams.get('basedOnVersion'))
  if (now.version !== basedOn)
    return say({ title: 'Someone changed this', detail: 'Look again.', current: now }, 409)
  const next = { ...now, ...body, version: now.version + 1, changedBy: 'm1' }
  if (init.method === 'DELETE') next.deleted = true
  list[list.indexOf(now)] = next
  return init.method === 'DELETE' ? say(null, 204) : say(next)
}) as typeof fetch

async function open(path: string) {
  window.history.replaceState(null, '', path)
  const api = createApi('', server)
  const offs = [
    connectSignIn(apiSignIn(api)),
    connectTrips(apiTrips(api)),
    connectTripData(apiTripData(api)),
  ]
  disconnect = () => offs.reverse().forEach((off) => off())
  render(<App />)
}

const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }))
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const backOnline = () => {
  signal = true
  act(() => void window.dispatchEvent(new Event('online')))
}

beforeEach(() => {
  signal = true
  you = 'm1'
  expenses = [expense()]
  settlements = []
  keys = []
})

afterEach(() => {
  act(() => {
    disconnect()
    useAuthStore.setState({ account: null, pending: null })
    useTripsStore.setState({ trips: [], cached: null })
    useTripData.setState({ books: {}, loaded: {}, stalled: false })
  })
})

describe('expenses on a group trip', () => {
  it('shows them from the server, adds one, and moves the balances', async () => {
    await open('/trips/t1')
    fireEvent.click(await screen.findByRole('link', { name: 'Expenses' }))
    expect(await screen.findByText('Dinner in Kaza')).toBeTruthy()
    expect(screen.getByText('is owed ₹400')).toBeTruthy() // Ankit

    await press('Add expense')
    type('What was it for?', 'Taxi to Key')
    type(/^Amount/, '1000')
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)

    expect(await screen.findByText('Taxi to Key')).toBeTruthy()
    await waitFor(() => expect(expenses).toHaveLength(2))
    expect(expenses[1]).toMatchObject({
      description: 'Taxi to Key',
      amount: { amountMinor: 100000, currency: 'INR' },
      paidBy: 'm1',
      split: { mode: 'equal', participants: ['m1', 'm2'] },
      private: false,
    })
    expect(screen.queryByText('Waiting to send')).toBeNull()
    expect(screen.getByText('is owed ₹100')).toBeTruthy() // now it is Utkarsh
  })

  it('keeps an expense made with no signal, and sends it once when it is back', async () => {
    await open('/trips/t1/expenses')
    await screen.findByText('Dinner in Kaza')
    signal = false
    await press('Add expense')
    type('What was it for?', 'Tea')
    type(/^Amount/, '40')
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)

    expect(await screen.findByText('Waiting to send')).toBeTruthy()
    expect(screen.getByText(/1 change is saved on this device/)).toBeTruthy()
    expect(expenses).toHaveLength(1)

    backOnline()
    await waitFor(() => expect(expenses).toHaveLength(2))
    await waitFor(() => expect(screen.queryByText('Waiting to send')).toBeNull())
    expect(screen.getAllByText('Tea')).toHaveLength(1)
    expect(new Set(keys).size).toBe(1)
  })

  it('shows both when two people change one expense, and loses neither', async () => {
    await open('/trips/t1/expenses')
    fireEvent.click(await screen.findByText('Dinner in Kaza'))
    await press('Edit')
    type(/^Amount/, '900')
    // Ankit saves first, from another phone, while our form is still open.
    expenses[0] = expense({
      amount: { amountMinor: 85000, currency: 'INR' },
      version: 2,
      changedBy: 'm2',
    })
    act(() => void window.dispatchEvent(new Event('focus')))
    await screen.findAllByText('₹850')
    await press('Save changes')

    const card = within(await screen.findByRole('alert'))
    expect(card.getByText('Ankit changed “Dinner in Kaza” too')).toBeTruthy()
    expect(card.getByText('Dinner in Kaza, ₹900')).toBeTruthy()
    expect(card.getByText('Dinner in Kaza, ₹850')).toBeTruthy()
    expect(expenses[0].amount.amountMinor).toBe(85000)

    fireEvent.click(card.getByRole('button', { name: 'Keep mine' }))
    await waitFor(() => expect(expenses[0].amount.amountMinor).toBe(90000))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('lets crew change only what they added, and says who can change the rest', async () => {
    expenses = [
      expense({ addedBy: 'm1', description: 'Taxi' }),
      expense({ id: 'e2', description: 'Tea' }),
    ]
    you = 'm2'
    await open('/trips/t1/expenses')
    fireEvent.click(await screen.findByText('Taxi'))
    expect(screen.getByText(/Utkarsh added this. Only they or an admin can change/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    fireEvent.click(screen.getByText('Taxi'))
    fireEvent.click(screen.getByText('Tea')) // Ankit's own
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  it('asks before deleting, and hides it for everyone', async () => {
    await open('/trips/t1/expenses')
    fireEvent.click(await screen.findByText('Dinner in Kaza'))
    await press('Delete')
    await press('Delete it')
    await waitFor(() => expect(expenses[0].deleted).toBe(true))
    expect(screen.queryByText('Dinner in Kaza')).toBeNull()
  })

  it('keeps a private expense out of the split and the totals', async () => {
    await open('/trips/t1/expenses')
    await screen.findByText('Dinner in Kaza')
    await press('Add expense')
    type('What was it for?', 'A shawl for Mum')
    type(/^Amount/, '2000')
    fireEvent.click(screen.getByLabelText(/Only I can see this/))
    expect(screen.queryByLabelText('Who paid?')).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)

    expect(await screen.findByText('Only you see this')).toBeTruthy()
    await waitFor(() => expect(expenses[1]).toMatchObject({ private: true, paidBy: 'm1' }))
    expect(screen.getAllByText('₹800').length).toBeGreaterThan(0) // the trip's total did not move
    expect(screen.queryByText('₹2,800')).toBeNull()
  })

  it('records a payment between two people, and can undo it', async () => {
    await open('/trips/t1/expenses')
    await press('Mark as paid')
    expect(await screen.findByText('Everyone is square')).toBeTruthy()
    await waitFor(() =>
      expect(settlements[0]).toMatchObject({ from: 'm1', to: 'm2', amountMinor: 40000 }),
    )
    await press(/Undo/)
    await waitFor(() => expect(settlements[0].deleted).toBe(true))
    expect(screen.queryByText('Everyone is square')).toBeNull()
  })

  it('says why when the server refuses, instead of dropping it in silence', async () => {
    await open('/trips/t1/expenses')
    await screen.findByText('Dinner in Kaza')
    act(() => disconnect())
    const refusing = (async (url: string, init: RequestInit) =>
      init.method === 'POST'
        ? new Response(JSON.stringify({ title: 'No', detail: 'm2 is not on this trip' }), {
            status: 422,
          })
        : server(url, init)) as typeof fetch
    const api = createApi('', refusing)
    const off = connectTrips(apiTrips(api))
    const offData = connectTripData(apiTripData(api))
    disconnect = () => {
      offData()
      off()
    }
    await press('Add expense')
    type('What was it for?', 'Tea')
    type(/^Amount/, '40')
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)
    expect(await screen.findByText('We could not save “Tea”')).toBeTruthy()
    expect(screen.getByText('m2 is not on this trip')).toBeTruthy()
    await press('OK')
    expect(screen.queryByText('We could not save “Tea”')).toBeNull()
  })
})

describe('money on your own trip', () => {
  it('adds a private spend with its solo tax, and counts it', async () => {
    expenses = []
    await open('/trips/s1/money')
    expect(await screen.findByText(/Tickets you already bought count too/)).toBeTruthy()
    expect(screen.getAllByText('₹8,000').length).toBeGreaterThan(0) // 8 days of ₹1,000
    await press('Add spend')
    type('What was it for?', 'Room for two')
    type(/^Amount/, '1500')
    type('Extra because you were alone', '700')
    fireEvent.click(screen.getByRole('button', { name: 'Add expense' }))

    expect(await screen.findByText('Room for two')).toBeTruthy()
    expect(screen.getByText('₹6,500')).toBeTruthy()
    expect(screen.getByText('₹700')).toBeTruthy()
    await waitFor(() => expect(expenses[0]).toMatchObject({ private: true, soloExtraMinor: 70000 }))
  })
})
