import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect } from 'vitest'
import App from '../App'
import { createApi, type Schemas } from '../api/client'
import { momentOf } from '../lib/checkIns'
import { apiAsk } from '../sync/askServer'
import { apiAssistants } from '../sync/assistantsServer'
import { apiSignIn } from '../sync/signInServer'
import { apiTripData } from '../sync/tripDataServer'
import { apiTrips } from '../sync/tripsServer'
import { connectAsk, useAsk } from '../store/useAsk'
import { connectAssistants } from '../store/useAssistants'
import { connectSignIn, useAuthStore } from '../store/useAuthStore'
import { connectLive } from '../store/useLiveTrip'
import { connectTripData, useTripData } from '../store/useTripData'
import { connectTrips, useTripsStore } from '../store/useTripsStore'

/**
 * A small stand-in for the Python API, for what is inside a trip. It keeps the rules
 * that matter: a key makes one thing only, and a change must name the version it was
 * based on (ADR-0025). Ticks and reactions need no version (ADR-0026).
 */
export type ApiExpense = Schemas['ExpenseResponse']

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

/** What every saved thing carries, for one that Ankit added. */
export const saved = {
  version: 1,
  deleted: false,
  addedBy: 'm2',
  createdAt: '2027-06-02T15:00:00Z',
}

export function expense(changes: Partial<ApiExpense> = {}): ApiExpense {
  return {
    ...saved,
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
    ...changes,
  } as ApiExpense
}

type Item = Record<string, unknown> & { id: string; version: number; deleted: boolean }
type Marks = Record<string, string[]>
export interface Shelf {
  expenses: ApiExpense[]
  settlements: Schemas['SettlementResponse'][]
  plans: Schemas['PlanResponse'][]
  bookings: Schemas['BookingResponse'][]
  checklist: Schemas['ChecklistResponse'][]
  comments: Schemas['CommentResponse'][]
  'check-ins': Schemas['CheckInResponse'][]
}

/** What the server holds, and how it behaves. A test may change any of it at any time. */
export const world = {
  signal: true,
  you: 'm1',
  /** The key of every change that came in. */
  keys: [] as string[],
  shelf: {} as Shelf,
  /** Every request, in order. */
  asks: [] as string[],
  /** Someone took you out of the group trip. */
  removed: false,
  group: {} as Partial<Schemas['TripResponse']>,
  /** What is different about the solo trip. */
  solo: {} as Partial<Schemas['TripResponse']>,
  lookingOutFor: [] as Schemas['LookingOutFor'][],
  /** What a safety contact's link shows. */
  asked: {} as Schemas['SafetyPreview'],
  assistantKeys: [] as Schemas['KeyResponse'][],
  /** Is there an Ask Caravan, and what will it say? A number is an error. */
  ai: { on: false } as Schemas['AiState'],
  answers: [] as (Schemas['AskResponse'] | Promise<Schemas['AskResponse']> | number)[],
  questions: [] as Schemas['AskRequest'][],
}
let disconnect: () => void

const say = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status })

/** Every line the app opened, newest last. A test rings the bell itself. */
export class FakeLine extends EventTarget {
  static all: FakeLine[] = []
  static open = (url: string) => new FakeLine(url) as unknown as EventSource
  readyState = 1
  readonly url: string
  constructor(url: string) {
    super()
    this.url = url
    FakeLine.all.push(this)
  }
  close() {
    this.readyState = 2
  }
  say(event: 'look' | 'gone', what: string[] = []) {
    act(() => void this.dispatchEvent(new MessageEvent(event, { data: JSON.stringify({ what }) })))
  }
  breaks(forGood: boolean) {
    this.readyState = forGood ? 2 : 0
    act(() => void this.dispatchEvent(new Event('error')))
  }
}
/** The lines that are open now. */
export const lines = () => FakeLine.all.filter((l) => l.readyState !== 2)

export const server = (async (url: string, init: RequestInit) => {
  if (!world.signal) throw new TypeError('Failed to fetch')
  const { pathname: path, searchParams } = new URL(url, 'http://localhost')
  const body = init.body ? JSON.parse(init.body as string) : {}
  if (path === '/api/auth/me') return say(ME)
  world.asks.push(`${init.method} ${path}`)
  if (path === '/api/trips')
    return say([
      ...(world.removed ? [] : [{ ...group, ...world.group, you: world.you }]),
      { ...solo, ...world.solo },
    ])
  if (path === '/api/assistant-keys') {
    if (init.method === 'GET') return say(world.assistantKeys)
    if (world.assistantKeys.length >= 5) return say({ detail: 'You have 5 keys already.' }, 409)
    const key = {
      id: `k${world.assistantKeys.length}`,
      name: body.name,
      createdAt: saved.createdAt,
      expiresAt: '2027-09-01T00:00:00Z',
    }
    world.assistantKeys.push(key)
    return say({ key, secret: 'caravan_only-once' }, 201)
  }
  if (path.startsWith('/api/assistant-keys/')) {
    world.assistantKeys = world.assistantKeys.filter((k) => !path.endsWith(k.id))
    return say(null, 204)
  }
  if (path === '/api/ask') return say(world.ai)
  if (path.endsWith('/ask')) {
    world.questions.push(body)
    const answer = world.answers.shift()
    return answer instanceof Promise
      ? say(await answer)
      : typeof answer === 'number'
        ? say({ detail: "Caravan isn't answering just now." }, answer)
        : say(answer)
  }
  if (path === '/api/safety') return say(world.lookingOutFor)
  if (path === '/api/safety/look') return say(world.asked)
  if (path === '/api/safety/yes') return say((world.asked = { ...world.asked, state: 'yours' }))
  if (path === '/api/safety/stop') {
    world.lookingOutFor = []
    return say(null, 204)
  }
  if (path.endsWith('/my-setup')) {
    world.solo = { yourSetup: { ...solo.yourSetup, ...body } }
    return say({ ...solo, ...world.solo })
  }

  const [, , , , what, id, mark] = path.split('/')
  const list = world.shelf[what as keyof Shelf] as unknown as Item[]
  if (init.method === 'GET') return say(list.filter((i) => !i.deleted))
  const now = list.find((i) => i.id === id)!
  const put = (next: Item) => {
    list[list.indexOf(now)] = next
    return next
  }

  if (mark === 'ok') return say(put({ ...now, doneAt: new Date().toISOString() }))
  if (mark === 'tick') {
    const ticks = { ...(now.ticks as Record<string, string>) }
    if (body.done) ticks[world.you] = '2027-06-03T09:00:00Z'
    else delete ticks[world.you]
    return say(put({ ...now, ticks }))
  }
  if (mark === 'reaction') {
    const { emoji, on } = body as { emoji: string; on: boolean }
    const others = ((now.reactions as Marks)[emoji] ?? []).filter((who) => who !== world.you)
    const who = on ? [...others, world.you] : others
    return say(put({ ...now, reactions: { ...(now.reactions as Marks), [emoji]: who } }))
  }

  const key = (init.headers as Record<string, string>)['Idempotency-Key']
  expect(key).toBeTruthy()
  world.keys.push(key)
  if (init.method === 'POST') {
    const more = { ...saved, ticks: {}, reactions: {}, told: 0, addedBy: world.you }
    if (what === 'check-ins') body.due = momentOf(body.date, body.time, body.zone)
    const made = { ...(what === 'expenses' ? expense() : {}), ...more, ...body }
    list.push({ ...made, id: `${what}-${list.length + 1}`, version: 1 })
    return say(list.at(-1), 201)
  }
  const basedOn = body.basedOnVersion ?? Number(searchParams.get('basedOnVersion'))
  if (now.version !== basedOn)
    return say({ title: 'Someone changed this', detail: 'Look again.', current: now }, 409)
  const deleted = init.method === 'DELETE'
  const next = { ...now, ...body, version: now.version + 1, changedBy: world.you, deleted }
  put(next)
  return deleted ? say(null, 204) : say(next)
}) as typeof fetch

function connect(to: typeof fetch) {
  const api = createApi('', to)
  const offs = [
    connectSignIn(apiSignIn(api)),
    connectTrips(apiTrips(api)),
    connectTripData(apiTripData(api)),
    connectLive('', FakeLine.open),
    connectAsk(apiAsk(api)),
    connectAssistants(apiAssistants(api)),
  ]
  disconnect = () => offs.reverse().forEach((off) => off())
}

export function open(path: string, to: typeof fetch = server) {
  window.history.replaceState(null, '', path)
  connect(to)
  render(<App />)
}

export function freshServer(shelf: Partial<Shelf> = {}) {
  world.signal = true
  world.you = 'm1'
  world.keys = []
  world.solo = {}
  world.group = {}
  world.asks = []
  world.removed = false
  FakeLine.all = []
  world.lookingOutFor = []
  world.ai = { on: false }
  world.assistantKeys = []
  world.answers = []
  world.questions = []
  world.shelf = {
    expenses: [],
    settlements: [],
    plans: [],
    bookings: [],
    checklist: [],
    comments: [],
    'check-ins': [],
    ...shelf,
  }
}

export function closeApp() {
  act(() => {
    disconnect()
    useAuthStore.setState({ account: null, pending: null })
    useTripsStore.setState({ trips: [], cached: null })
    useAsk.setState({ mayLeave: {} })
    useTripData.setState({ books: {}, loaded: {}, stalled: false })
  })
}

export const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }))
export const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
export const backOnline = () => {
  world.signal = true
  act(() => void window.dispatchEvent(new Event('online')))
}
/** Coming back to the app asks the server what is new. */
export const lookAgain = () => act(() => void window.dispatchEvent(new Event('focus')))
