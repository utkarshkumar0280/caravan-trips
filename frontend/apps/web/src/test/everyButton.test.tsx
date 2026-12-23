/**
 * Opens every page as a stranger, as a demo friend and as someone signed in, and
 * presses every button. A button that changes nothing at all fails the test. So a
 * button drawn before its feature is built cannot reach the app unnoticed.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import App from '../App'
import { createApi, type Schemas } from '../api/client'
import { apiAsk } from '../sync/askServer'
import { apiAssistants } from '../sync/assistantsServer'
import { apiSignIn } from '../sync/signInServer'
import { apiTripData } from '../sync/tripDataServer'
import { apiTrips } from '../sync/tripsServer'
import { connectAsk, useAsk, type Turn } from '../store/useAsk'
import { connectAssistants } from '../store/useAssistants'
import { connectSignIn, useAuthStore } from '../store/useAuthStore'
import { connectTripData, useTripData } from '../store/useTripData'
import { connectTrips, useTripsStore } from '../store/useTripsStore'
// Loaded on demand in the app. Here they are fetched first, so no page is still empty when we look.
import '../pages/Expenses'
import '../pages/Itinerary'
import '../pages/trip/TripExpenses'
import { useTripStore } from '../store/useTripStore'
import { useSoloDemo } from '../store/useSoloDemo'

const me = { id: 'a1', name: 'Utkarsh Kumar', email: 'utkarsh@gmail.com' }
const base = {
  homeCurrency: 'INR',
  startDate: '2027-06-01',
  endDate: '2027-06-08',
  createdBy: 'm1',
  you: 'm1',
  invites: [{ id: 'i1', name: 'Pranay', invitedBy: 'm1' }],
  destination: 'Kaza',
}
const people = [
  { id: 'm1', name: 'Utkarsh Kumar', role: 'admin' as const, removed: false },
  { id: 'm2', name: 'Ankit', role: 'crew' as const, removed: false },
  { id: 'm3', name: 'Vikas', role: 'crew' as const, removed: true },
  { id: 'm4', name: 'Suraj', role: 'admin' as const, removed: false },
]
const agreement: Schemas['AgreementResponse'] = {
  terms: { splitRule: 'shared-equal', dropoutRule: 'they-pay' },
  version: 1,
  changedBy: 'm4',
  changedAt: '2026-12-23T08:00:00Z',
  agreed: [],
}
const link = { code: 'c', expiresAt: '2099-01-01T00:00:00Z' }
const trips: Schemas['TripResponse'][] = [
  { ...base, id: 'g', kind: 'group', name: 'Spiti', members: people, agreement, joinLink: link },
  { ...base, id: 'n', kind: 'group', name: 'Bare', members: people.slice(0, 1), invites: [] },
  {
    ...base,
    id: 's',
    kind: 'solo',
    name: 'Alone',
    members: people.slice(0, 1),
    invites: [],
    yourSetup: {
      contacts: [
        { name: 'Mum', email: 'mum@example.com', relation: 'Mother', seesPlan: true, code: 'abc' },
      ],
      checkIn: 'night',
      style: { pace: 'slow', sleep: 'dorm', company: 'meet', dailyBudgetMinor: 200000 },
    },
  },
]
const dinner = {
  id: 'e1',
  description: 'Dinner',
  category: 'food',
  date: '2027-06-02',
  status: 'planned',
  paidBy: 'm1',
  original: { amountMinor: 80000, currency: 'INR' },
  amount: { amountMinor: 80000, currency: 'INR' },
  split: { mode: 'equal', participants: ['m1', 'm2'] },
  version: 1,
  addedBy: 'm1',
  createdAt: '2027-06-02T15:00:00Z',
}
const saved = { version: 1, deleted: false, addedBy: 'm1', createdAt: '2027-06-02T15:00:00Z' }
const reactions = { '👍': ['m2'] }
const checkIn = (id: string, due: Date) => ({
  ...saved,
  id,
  date: due.toISOString().slice(0, 10),
  time: due.toISOString().slice(11, 16),
  zone: 'UTC',
  label: id,
  due: due.toISOString(),
  told: 0,
})
const LISTS: Record<string, unknown[]> = {
  expenses: [dinner],
  settlements: [],
  plans: [{ ...saved, id: 'p1', date: '2027-06-01', kind: 'travel', title: 'Bus', time: '10:00' }],
  bookings: [
    {
      ...saved,
      id: 'b1',
      type: 'bus',
      title: 'Night bus',
      booked: false,
      date: '2027-06-01',
      who: ['m1'],
    },
    {
      ...saved,
      id: 'b2',
      type: 'stay',
      title: 'Hostel',
      booked: true,
      date: '2027-06-02',
      who: ['m1'],
    },
  ],
  checklist: [{ ...saved, id: 'c1', group: 'before', text: 'Taxi', perPerson: false, ticks: {} }],
  'check-ins': [
    checkIn('k1', new Date(Date.now() - 3_600_000)),
    checkIn('k2', new Date(Date.now() + 86_400_000)),
  ],
  comments: [
    { ...saved, id: 'w1', about: 'trip', text: 'Hello', reactions },
    { ...saved, id: 'w2', about: 'booking', aboutId: 'b1', text: 'Seats?', reactions },
  ],
}
let calls = 0
const api = (async (url: string, init: RequestInit) => {
  calls += 1
  const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  if (url === '/api/auth/me')
    return who === 'server' ? say(me) : say({ title: 'Not signed in' }, 401)
  if (url === '/api/trips' && init.method === 'GET') return say(trips)
  const [, trip, list] = url.match(/^\/api\/trips\/(\w+)\/([\w-]+)/) ?? []
  // The bare trip has nothing in it, so its "start here" buttons are pressed too.
  if (init.method === 'GET' && list in LISTS) return say(trip === 'n' ? [] : LISTS[list])
  if (url.endsWith('/ok'))
    return say({ ...(LISTS['check-ins'][0] as object), doneAt: dinner.createdAt })
  if (list in LISTS && init.body)
    return say({ ticks: {}, ...(LISTS[list][0] as object), ...JSON.parse(init.body as string) })
  if (url.startsWith('/api/assistant-keys')) {
    const key = {
      id: 'k',
      name: 'Claude',
      createdAt: saved.createdAt,
      expiresAt: '2099-01-01T00:00:00Z',
    }
    if (init.method === 'DELETE') return new Response(null, { status: 204 })
    return init.method === 'GET' ? say([key]) : say({ key, secret: 'caravan_x' }, 201)
  }
  if (url === '/api/ask') return say({ on: true })
  if (url.endsWith('/ask')) return say({ text: 'Hello.', lookedAt: ['plan'], leftToday: 9 })
  if (url === '/api/join/look')
    return say({
      tripName: 'Spiti',
      startDate: '2027-06-01',
      endDate: '2027-06-08',
      invitedBy: 'Ankit',
      people: 2,
      waitingFor: [{ id: 'i', name: 'Utkarsh', invitedBy: 'x' }],
    })
  if (url === '/api/safety')
    return say([{ code: 'c', traveller: 'Suraj', startDate: '2027-06-01', endDate: '2027-06-08' }])
  if (url === '/api/safety/stop') return new Response(null, { status: 204 })
  if (url.startsWith('/api/safety/'))
    return say({
      traveller: 'Suraj',
      startDate: '2027-06-01',
      endDate: '2027-06-08',
      seesPlan: true,
      state: url.endsWith('yes') ? 'yours' : 'open',
    })
  if (url.startsWith('/api/auth/links'))
    return say({ maskedEmail: 'u', testInbox: 'http://localhost:8025' }, 202)
  if (url.startsWith('/api/auth/session')) return new Response(null, { status: 204 })
  return say(trips[0])
}) as typeof fetch
let who: 'nobody' | 'demo' | 'server' = 'nobody'
let off = () => {}
const opened: string[] = []

/** What the Ask Caravan panel shows, for the visits that look inside it. */
let talk: { leaves?: 'google'; turns?: Turn[] } | null = null

async function open(path: string) {
  localStorage.clear()
  sessionStorage.clear()
  act(() => {
    useTripStore.getState().resetToSeed()
    if (who === 'demo') useTripStore.getState().setCurrentUser('utkarsh')
    else useTripStore.getState().signOut()
    useSoloDemo.getState().reset()
    useAuthStore.setState({ account: null, pending: null })
    useTripsStore.setState({ trips: [], cached: null })
    useTripData.setState({ books: {}, loaded: {}, stalled: false })
  })
  window.history.replaceState(null, '', path)
  const call = createApi('', api)
  const a = connectSignIn(apiSignIn(call))
  const b = connectTrips(apiTrips(call))
  const c = connectTripData(apiTripData(call))
  const d = connectAsk(apiAsk(call))
  const e = connectAssistants(apiAssistants(call))
  off = () => {
    e()
    d()
    c()
    b()
    a()
  }
  render(<App />)
  await act(() => new Promise((r) => setTimeout(r, 25)))
  const inside = talk
  if (inside)
    act(() =>
      useAsk.setState({
        open: true,
        leaves: inside.leaves ?? null,
        talks: { g: inside.turns ?? [], s: inside.turns ?? [] },
      }),
    )
}
const close = () => {
  act(() => off())
  cleanup()
}
const label = (b: Element) =>
  (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().slice(0, 60)
const state = () =>
  window.location.pathname +
  window.location.search +
  document.body.innerHTML +
  document.documentElement.className +
  calls +
  opened.length

const START = ['/welcome', '/start', '/start/solo', '/start/group', '/signup', '/signin']
const SOLO = [
  '/solo',
  '/solo/setup',
  '/solo/safety',
  '/solo/money',
  '/solo/getting-around',
  '/solo/people',
]
const DEMO = ['/', '/itinerary', '/expenses', '/checklists', '/crew', '/bookings']
const MINE = [
  '/trips/g/expenses',
  '/trips/g/plan',
  '/trips/g/bookings',
  '/trips/g/checklists',
  '/trips/g/safety',
  '/trips',
  '/trips/new',
  '/assistants',
  '/trips/g',
  '/trips/g/money-agreement',
  '/trips/n',
  '/trips/n/money-agreement',
  '/trips/n/plan',
  '/trips/n/bookings',
  '/trips/n/checklists',
  '/trips/n/safety',
  '/trips/s',
  '/trips/s/safety',
  '/trips/s/money',
  '/trips/s/getting-around',
  '/trips/s/people',
  '/trips/s/plan',
  '/trips/s/bookings',
  '/trips/s/checklists',
  '/trips/unknown',
]

const VISITS = [
  ...[...START, ...SOLO, '/auth/callback?token=x', '/join/c', '/safety/c'].map(
    (path) => ['nobody', path] as const,
  ),
  ...DEMO.map((path) => ['demo', path] as const),
  ...[...MINE, ...START, '/solo/people', '/join/c', '/safety/c'].map(
    (path) => ['server', path] as const,
  ),
]

/** These do their work where a test cannot see it, or have nothing to do yet. */
const FINE: Record<string, string> = {
  'Try the link again': 'reloads the page, which a test browser does not do',
  'Reset the demo': 'nothing to put back on a fresh demo',
}

/** A tab or filter that is already chosen may do nothing when it is pressed again. */
const isChosen = (b: Element) =>
  ['aria-pressed', 'aria-selected', 'aria-checked'].some((name) => b.getAttribute(name) === 'true')

beforeEach(() => {
  window.open = ((u: string) => {
    opened.push(u)
    return null
  }) as typeof window.open
  Object.assign(navigator, {
    clipboard: { writeText: async (text: string) => void opened.push(text) },
  })
  window.print = () => void opened.push('print')
})

afterEach(() => {
  talk = null
  close()
})

describe('every button does something', () => {
  const pressAll = async (path: string) => {
    await open(path)
    expect(document.querySelectorAll('a button, button a')).toHaveLength(0)

    const dead: string[] = []
    const count = document.querySelectorAll('button').length
    for (let i = 0; i < count; i += 1) {
      close()
      await open(path)
      const button = document.querySelectorAll('button')[i]
      if (!button || button.disabled || isChosen(button) || label(button) in FINE) continue
      const before = state()
      await act(async () => {
        fireEvent.click(button)
        await new Promise((r) => setTimeout(r, 15))
      })
      if (state() === before) dead.push(label(button))
    }
    expect(dead).toEqual([])
  }

  it.each(VISITS)('as %s on %s', { timeout: 30_000 }, async (person, path) => {
    who = person
    await pressAll(path)
  })

  const expense = { ...dinner, desc: 'Dinner', amount: 80000, category: 'food', status: 'paid' }
  const turns = [
    { id: '1', question: 'Hello?', problem: 'No answer.' },
    {
      id: '2',
      question: 'I paid 800',
      answer: {
        text: 'A draft.',
        lookedAt: ['bookings'],
        leftToday: 3,
        draft: { expense, shares: { m1: 40000, m2: 40000 } },
      },
    },
  ] as Turn[]
  it.each([
    ['on the first visit', '/trips/g', {}],
    ['when Google answers', '/trips/g', { leaves: 'google' }],
    ['with a draft', '/trips/g', { turns }],
    ['with a draft on a solo trip', '/trips/s', { turns }],
  ] as const)('in Ask Caravan %s', { timeout: 30_000 }, async (_, path, inside) => {
    who = 'server'
    talk = inside
    await pressAll(path)
  })
})

describe('every link leads somewhere', () => {
  it.each(['nobody', 'demo', 'server'] as const)('as %s', { timeout: 30_000 }, async (person) => {
    who = person
    const links = new Set<string>()
    for (const [visitor, path] of VISITS) {
      if (visitor !== person) continue
      await open(path)
      for (const a of document.querySelectorAll('a')) {
        const href = a.getAttribute('href') ?? ''
        if (href.startsWith('#')) expect(document.querySelector(href)).toBeTruthy()
        else if (href.startsWith('/')) links.add(href)
        else expect(href).toMatch(/^(https?:\/\/|tel:|mailto:.+@)/)
      }
      close()
    }
    const lost: string[] = []
    for (const href of links) {
      await open(href)
      // Demo pages send a stranger to the welcome page. Nothing public should link there.
      const at = window.location.pathname
      if (/Off the map/i.test(document.body.textContent ?? '')) lost.push(href)
      if (at === '/welcome' && href !== '/welcome') lost.push(`${href} went to ${at}`)
      close()
    }
    expect(lost).toEqual([])
  })
})
