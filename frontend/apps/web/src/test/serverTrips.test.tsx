import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '../App'
import { createApi, type Schemas } from '../api/client'
import { apiSignIn } from '../sync/signInServer'
import { apiTripData } from '../sync/tripDataServer'
import { apiTrips } from '../sync/tripsServer'
import { connectTripData, useTripData } from '../store/useTripData'
import { connectSignIn, useAuthStore } from '../store/useAuthStore'
import { connectTrips, useTripsStore } from '../store/useTripsStore'

/**
 * Making and joining trips with a server (ADR-0021, 0023, 0024). The stand-in
 * answers with the JSON the Python API sends, and the compiler checks its shape.
 */
type Trip = Schemas['TripResponse']
type Answer = { status: number; body?: unknown } | 'no signal'

const ME = { id: 'a1', name: 'Utkarsh Kumar', email: 'utkarsh@gmail.com' }
const TERMS: Schemas['AgreementTermsDto'] = {
  splitRule: 'shared-equal',
  dropoutRule: 'they-pay',
  perPersonEstimateMinor: 1500000,
}

function spiti(changes: Partial<Trip> = {}): Trip {
  return {
    id: 't1',
    kind: 'group',
    name: 'Spiti',
    destination: 'Kaza',
    homeCurrency: 'INR',
    startDate: '2027-06-01',
    endDate: '2027-06-08',
    createdBy: 'm1',
    you: 'm1',
    members: [{ id: 'm1', name: 'Utkarsh Kumar', role: 'admin', removed: false }],
    invites: [],
    joinLink: { code: 'secret-code', expiresAt: '2099-01-01T00:00:00Z' },
    ...changes,
  }
}

const agreementOf = (
  version: number,
  agreed: string[],
  terms = TERMS,
): Schemas['AgreementResponse'] => ({
  terms,
  version,
  changedBy: 'm2',
  changedAt: '2026-12-23T08:00:00Z',
  agreed: agreed.map((memberId) => ({ memberId, at: '2026-12-23T08:00:00Z' })),
})

const ANKIT = { id: 'm2', name: 'Ankit', role: 'admin', removed: false } as const

let answers: Record<string, Answer>
let asked: { what: string; body: unknown; key: string | undefined }[]
let disconnect: () => void = () => undefined

const pretendFetch = (async (url: string, init: RequestInit) => {
  const what = `${init.method} ${url}`
  const headers = init.headers as Record<string, string>
  asked.push({
    what,
    body: init.body ? JSON.parse(init.body as string) : undefined,
    key: headers['Idempotency-Key'],
  })
  const answer = answers[what]
  if (answer === undefined) throw new Error(`The test did not expect ${what}`)
  if (answer === 'no signal') throw new TypeError('Failed to fetch')
  return new Response(JSON.stringify(answer.body), { status: answer.status })
}) as typeof fetch

const ok = (body: unknown): Answer => ({ status: 200, body })
const sent = (what: string) => asked.filter((a) => a.what === what)

function open(path: string) {
  window.history.replaceState(null, '', path)
  const api = createApi('', pretendFetch)
  const signedOff = connectSignIn(apiSignIn(api))
  const tripsOff = connectTrips(apiTrips(api))
  const dataOff = connectTripData(apiTripData(api))
  disconnect = () => {
    dataOff()
    tripsOff()
    signedOff()
  }
  render(<App />)
}

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (name: string | RegExp) => fireEvent.click(await button(name))
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  asked = []
  answers = { 'GET /api/auth/me': ok(ME), 'GET /api/trips': ok([spiti()]) }
})

afterEach(() => {
  act(() => {
    disconnect()
    useAuthStore.setState({ account: null, pending: null })
    useTripsStore.setState({ trips: [], cached: null })
    useTripData.setState({ books: {}, loaded: {}, stalled: false })
  })
})

describe('your trips, from the server', () => {
  it('lists them, and a card opens its own trip', async () => {
    open('/trips')
    fireEvent.click(await screen.findByText('Spiti'))
    expect(window.location.pathname).toBe('/trips/t1')
    expect(await screen.findByRole('heading', { name: 'Members and admins' })).toBeTruthy()
  })

  it('keeps showing them with no signal, and says so', async () => {
    open('/trips')
    await screen.findByText('Spiti')
    answers['GET /api/trips'] = 'no signal'
    act(() => void window.dispatchEvent(new Event('focus')))
    expect(await screen.findByText(/may be out of date/)).toBeTruthy()
    expect(screen.getByText('Spiti')).toBeTruthy()
  })

  it("never shows one person's trips to the next person on the same phone", async () => {
    act(() => {
      useTripsStore.setState({
        cached: {
          owner: 'someone@else.com',
          trips: [
            {
              id: 'x',
              kind: 'solo',
              name: 'Their secret trip',
              destination: '',
              startDate: '2027-01-01',
              endDate: '2027-01-02',
              currency: 'INR',
            },
          ],
        },
      })
    })
    answers['GET /api/trips'] = 'no signal'
    open('/trips')
    expect(await screen.findByText(/may be out of date/)).toBeTruthy()
    expect(screen.queryByText('Their secret trip')).toBeNull()
  })

  it('forgets them when you sign out', async () => {
    open('/trips')
    await screen.findByText('Spiti')
    answers['DELETE /api/auth/session'] = ok(null)
    await press('Sign out')
    await waitFor(() => expect(useTripsStore.getState().cached).toBeNull())
  })

  it('says so when a trip is not yours', async () => {
    open('/trips/nope')
    expect(await screen.findByText('We could not find that trip')).toBeTruthy()
  })
})

describe('creating a trip on the server', () => {
  async function fillIn() {
    await screen.findByRole('heading', { name: 'Start a group trip' })
    type('Trip name', 'Spiti')
    type('First day', '2027-06-01')
    type('Last day', '2027-06-08')
    await press('Continue')
    type('Their name', 'Ankit')
    await press('Add')
    await press('Continue')
    type('Rough spend per person', '15000')
  }

  it('sends the names and the agreement, and a lost answer never makes two trips', async () => {
    answers['POST /api/trips'] = 'no signal'
    open('/trips/new')
    await fillIn()
    await press('Create the trip')
    expect(await screen.findByText(/We could not reach Caravan/)).toBeTruthy()

    answers['POST /api/trips'] = { status: 201, body: spiti() }
    await press('Create the trip')
    expect(await screen.findByText(/Trip created/)).toBeTruthy()

    const [first, second] = sent('POST /api/trips')
    expect(first.body).toMatchObject({ name: 'Spiti', invites: ['Ankit'], agreement: TERMS })
    expect(first.key).toBeTruthy()
    expect(second.key).toBe(first.key)
  })

  it('stops an opt-out date after the trip before it is sent', async () => {
    open('/trips/new')
    await fillIn()
    type('Opt-out date', '2027-07-01')
    expect(screen.getByRole('alert').textContent).toMatch(/before the trip ends/)
    expect((await button('Create the trip')).hasAttribute('disabled')).toBe(true)
  })

  it('saves a solo trip with your people, and says that check-ins are still off', async () => {
    const solo = spiti({
      kind: 'solo',
      name: 'Kaza on my own',
      joinLink: undefined,
      yourSetup: {
        contacts: [{ name: 'Mum', email: 'mum@example.com', relation: '', seesPlan: true }],
        checkIn: 'night',
      },
    })
    answers['POST /api/trips'] = { status: 201, body: solo }
    for (const list of [
      'expenses',
      'settlements',
      'plans',
      'bookings',
      'checklist',
      'comments',
      'check-ins',
    ])
      answers[`GET /api/trips/t1/${list}`] = ok([])
    open('/solo/setup')
    await screen.findByRole('heading', { name: 'Where and when' })
    type('Where are you going?', 'Kaza')
    type('First day', '2027-06-01')
    type('Last day', '2027-06-08')
    await press('Continue')
    await press('Continue')
    type('Their name', 'Mum')
    type('Their email', 'mum@example.com')
    await press('Add')
    await press('Continue')
    await press('Start my trip')

    expect(await screen.findByRole('heading', { name: /^Kaza in \d+ days$/ })).toBeTruthy()
    expect(sent('POST /api/trips')[0].body).toMatchObject({
      kind: 'solo',
      yourSetup: { contacts: [{ name: 'Mum', email: 'mum@example.com' }] },
    })
    expect(await screen.findByText('Check-ins are off', { selector: 'h2' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: "I'm OK" })).toBeNull()
    expect(screen.queryByText('Ganga Aarti at Triveni Ghat')).toBeNull()

    // Your people can change later, and the rest of your setup goes along untouched.
    answers['PUT /api/trips/t1/my-setup'] = ok({
      ...solo,
      yourSetup: { ...solo.yourSetup, contacts: [] },
    })
    fireEvent.click(screen.getByRole('link', { name: 'Safety' }))
    await press('Remove Mum')
    await waitFor(() => expect(screen.queryByText('mum@example.com')).toBeNull())
    expect(sent('PUT /api/trips/t1/my-setup')[0].body).toMatchObject({
      checkIn: 'night',
      contacts: [],
    })

    // A solo trip has no link until you ask for one.
    fireEvent.click(screen.getByRole('link', { name: 'Meet people' }))
    answers['POST /api/trips/t1/join-link'] = ok({ ...solo, joinLink: spiti().joinLink })
    await press('Make an invite link')
    const link = await screen.findByLabelText<HTMLInputElement>('Invite link')
    expect(link.value).toMatch(/\/join\/secret-code$/)
  })
})

describe('the crew of a real trip', () => {
  it('lets an admin remove someone, and shows what the server says', async () => {
    const both = [spiti().members[0], { ...ANKIT, role: 'crew' as const }]
    answers['GET /api/trips'] = ok([spiti({ members: both })])
    answers['DELETE /api/trips/t1/members/m2'] = ok(
      spiti({ members: [both[0], { ...both[1], removed: true }], joinLink: undefined }),
    )
    open('/trips/t1')
    await press('Remove')
    await press('Yes, remove')
    expect(await screen.findByText('Removed from the trip')).toBeTruthy()
    // The old link stopped too, so there is a new one to make.
    expect(await button('Make an invite link')).toBeTruthy()
  })

  it('shows crew no link and no buttons', async () => {
    answers['GET /api/trips'] = ok([
      spiti({
        you: 'm3',
        joinLink: undefined,
        members: [ANKIT, { id: 'm3', name: 'Utkarsh Kumar', role: 'crew', removed: false }],
      }),
    ])
    open('/trips/t1')
    expect(await screen.findByText(/Only admins can add or remove people.*Ask Ankit/)).toBeTruthy()
    expect(screen.queryByText('Invite with a link')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull()
  })

  it('says why when the server refuses', async () => {
    answers['POST /api/trips/t1/invites'] = {
      status: 403,
      body: { title: 'You cannot do this', detail: 'Ask an admin of this trip: Ankit.' },
    }
    open('/trips/t1')
    fireEvent.change(await screen.findByPlaceholderText('Their name'), {
      target: { value: 'Pranay' },
    })
    await press('Add')
    expect((await screen.findByRole('alert')).textContent).toBe('Ask an admin of this trip: Ankit.')
  })
})

describe('the money agreement', () => {
  const withAgreement = (version: number, agreed: string[], terms = TERMS) =>
    spiti({ members: [spiti().members[0], ANKIT], agreement: agreementOf(version, agreed, terms) })

  it('asks you to read it, and ticks exactly the version you read', async () => {
    answers['GET /api/trips'] = ok([withAgreement(3, ['m2'])])
    answers['POST /api/trips/t1/agreement/agree'] = ok(withAgreement(3, ['m2', 'm1']))
    open('/trips')
    expect(await screen.findByText('You have not agreed on money yet')).toBeTruthy()
    fireEvent.click(screen.getByText('Spiti'))
    fireEvent.click(screen.getByRole('link', { name: 'Read and agree' }))
    expect(screen.getByText('₹15,000')).toBeTruthy()
    await press('I agree')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'I agree' })).toBeNull())
    expect(sent('POST /api/trips/t1/agreement/agree')[0].body).toEqual({ version: 3 })
  })

  it('shows the new words when they changed under you', async () => {
    answers['GET /api/trips'] = ok([withAgreement(1, ['m2'])])
    open('/trips/t1/money-agreement')
    await button('I agree')

    const dearer = { ...TERMS, perPersonEstimateMinor: 2000000 }
    answers['POST /api/trips/t1/agreement/agree'] = {
      status: 409,
      body: { title: 'The agreement changed', detail: 'Please read it again.' },
    }
    answers['GET /api/trips'] = ok([withAgreement(2, ['m2'], dearer)])
    await press('I agree')
    expect(await screen.findByText('₹20,000')).toBeTruthy()
    expect(await button('I agree')).toBeTruthy() // still waiting for a tick on the new one
  })

  it('warns an admin that a change asks everyone again', async () => {
    answers['GET /api/trips'] = ok([withAgreement(1, ['m1', 'm2'])])
    answers['PUT /api/trips/t1/agreement'] = ok(withAgreement(2, ['m1']))
    open('/trips/t1/money-agreement')
    await press('Edit agreement')
    expect(screen.getByText('Saving asks everyone to agree again.')).toBeTruthy()
    type('Deposit', '5000')
    type('Deposit due by', '2027-05-01')
    await press('Save the agreement')
    const list = (await screen.findByRole('heading', { name: 'Who has agreed' })).closest(
      '.rounded-card',
    ) as HTMLElement
    expect(await within(list).findByText('Not yet')).toBeTruthy()
    expect(sent('PUT /api/trips/t1/agreement')[0].body).toMatchObject({
      basedOnVersion: 1,
      terms: { depositMinor: 500000, depositDue: '2027-05-01', perPersonEstimateMinor: 1500000 },
    })
  })
})

describe('opening an invite link', () => {
  const preview: Schemas['InvitePreview'] = {
    tripName: 'Spiti',
    destination: 'Kaza',
    startDate: '2027-06-01',
    endDate: '2027-06-08',
    invitedBy: 'Ankit',
    people: 2,
    waitingFor: [],
  }

  it('shows the trip before signing in, and brings you back to it afterwards', async () => {
    answers['GET /api/auth/me'] = { status: 401, body: {} }
    answers['POST /api/join/look'] = ok(preview)
    answers['POST /api/auth/links'] = {
      status: 202,
      body: { maskedEmail: '', worksForMinutes: 15, resendAfterSeconds: 30 },
    }
    open('/join/secret-code')
    expect(await screen.findByRole('heading', { name: 'Join Spiti' })).toBeTruthy()
    expect(screen.getByText(/Ankit invited you/)).toBeTruthy()
    expect(sent('POST /api/join')).toEqual([])

    fireEvent.click(screen.getByRole('link', { name: 'Create an account to join' }))
    // Changing their mind halfway must not lose the invite.
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))
    type('Your email', 'utkarsh@gmail.com')
    await press('Email me a sign-in link')
    act(() => disconnect())
    cleanup() // the email opens in a new tab

    answers['POST /api/auth/session'] = ok({ account: ME, isNew: true, kind: 'group' })
    open('/auth/callback?token=t')
    expect(await button('Join trip')).toBeTruthy()
    expect(window.location.pathname).toBe('/join/secret-code')
  })

  it('knows your name was already added, joins, and opens the trip', async () => {
    answers['GET /api/trips'] = ok([])
    answers['POST /api/join/look'] = ok({
      ...preview,
      waitingFor: [
        { id: 'i1', name: 'Pranay', invitedBy: 'm2' },
        { id: 'i2', name: 'Utkarsh', invitedBy: 'm2' },
      ],
    })
    answers['POST /api/join'] = ok(spiti({ joinLink: undefined }))
    open('/join/secret-code')
    const mine = await screen.findByLabelText<HTMLInputElement>('Yes, I am Utkarsh')
    expect(mine.checked).toBe(true)
    await press('Join trip')
    expect(await screen.findByRole('heading', { name: 'Spiti' })).toBeTruthy()
    expect(window.location.pathname).toBe('/trips/t1')
    expect(sent('POST /api/join')[0].body).toEqual({ code: 'secret-code', inviteId: 'i2' })
  })

  it('explains a link that stopped working, and does not blame it for no signal', async () => {
    answers['POST /api/join/look'] = 'no signal'
    open('/join/old')
    expect(await screen.findByRole('heading', { name: 'We could not reach Caravan' })).toBeTruthy()
    answers['POST /api/join/look'] = { status: 410, body: { title: 'This invite no longer works' } }
    await press('Try again')
    expect(await screen.findByRole('heading', { name: 'This invite no longer works' })).toBeTruthy()
  })
})
