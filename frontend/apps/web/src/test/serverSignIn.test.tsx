import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../App'
import { createApi } from '../api/client'
import { apiSignIn } from '../sync/signInServer'
import { connectSignIn, onSignedIn, useAuthStore } from '../store/useAuthStore'
import { useTripStore } from '../store/useTripStore'

/**
 * The same sign-in screens, this time talking to a server (ADR-0022). The
 * server here is a stand-in that answers with exactly the JSON the Python API
 * sends; its shape is checked against api-spec/openapi.json by the compiler.
 */
type Answer = { status: number; body?: unknown } | 'no signal'

const ME = { id: 'a1', name: 'Utkarsh Kumar', email: 'utkarsh@gmail.com' }
const NOBODY: Answer = {
  status: 401,
  body: { title: 'Not signed in', detail: 'Please sign in first.' },
}

let answers: Record<string, Answer>
let asked: { what: string; body: unknown }[]
let disconnect: () => void = () => undefined

const pretendFetch = (async (url: string, init: RequestInit) => {
  const what = `${init.method} ${url}`
  asked.push({ what, body: init.body ? JSON.parse(init.body as string) : undefined })
  const answer = answers[what]
  if (answer === undefined) throw new Error(`The test did not expect ${what}`)
  if (answer === 'no signal') throw new TypeError('Failed to fetch')
  return new Response(answer.status === 204 ? null : JSON.stringify(answer.body), {
    status: answer.status,
  })
}) as typeof fetch

function open(path: string) {
  window.history.replaceState(null, '', path)
  disconnect = connectSignIn(apiSignIn(createApi('', pretendFetch)))
  render(<App />)
}

beforeEach(() => {
  asked = []
  answers = {
    'GET /api/auth/me': NOBODY,
    'POST /api/auth/links': {
      status: 202,
      body: { maskedEmail: 'u•••@gmail.com', worksForMinutes: 15, resendAfterSeconds: 30 },
    },
    'POST /api/auth/session': { status: 200, body: { account: ME, isNew: false, kind: null } },
    'DELETE /api/auth/session': { status: 204 },
  }
  act(() => useTripStore.getState().signOut())
})

afterEach(() => {
  act(() => {
    disconnect()
    useAuthStore.setState({ account: null, pending: null, sendProblem: null })
  })
})

async function askForALink() {
  fireEvent.change(await screen.findByLabelText('Your email'), {
    target: { value: 'Utkarsh@gmail.com' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
}

describe('signing in with the real server', () => {
  it('asks the server to send the email, and never shows a link on the screen', async () => {
    open('/signin')
    await askForALink()

    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Sign me in' })).toBeNull()
    expect(asked).toContainEqual({
      what: 'POST /api/auth/links',
      body: { email: 'utkarsh@gmail.com', name: null, kind: null },
    })
  })

  it('opens their own inbox when the email is real', async () => {
    open('/signin')
    await askForALink()

    const gmail = await screen.findByRole('link', { name: 'Open Gmail' })
    expect(gmail.getAttribute('href')).toBe('https://mail.google.com/mail/')
    expect(screen.queryByText(/on your own computer/)).toBeNull()
  })

  it('says where the email is when a laptop only pretends to send it', async () => {
    answers['POST /api/auth/links'] = {
      status: 202,
      body: { maskedEmail: 'u***@gmail.com', testInbox: 'http://localhost:8025' },
    }
    open('/signin')
    await askForALink()

    const inbox = await screen.findByRole('link', { name: 'Open the test inbox' })
    expect(inbox.getAttribute('href')).toBe('http://localhost:8025')
    expect(screen.queryByRole('link', { name: 'Open Gmail' })).toBeNull()
    expect(screen.getByText(/no real email goes out/)).toBeTruthy()
  })

  it('says so when the email could not be sent', async () => {
    answers['POST /api/auth/links'] = {
      status: 429,
      body: {
        title: 'Too many links',
        detail: 'You have asked for a few links already.',
        retryAfterSeconds: 60,
      },
    }
    open('/signin')
    await askForALink()

    expect(await screen.findByRole('heading', { name: 'We could not send your link' })).toBeTruthy()
    expect(screen.getByText('You have asked for a few links already.')).toBeTruthy()
  })

  it('opens the link in a new tab and still goes where they were heading', async () => {
    // Tab one: turned away from creating a trip, so they ask for a link.
    open('/trips/new')
    await askForALink()
    await screen.findByRole('heading', { name: 'Check your email' })
    act(() => disconnect())
    document.body.innerHTML = ''

    // Tab two: the email opens a fresh page that knows nothing about tab one.
    act(() => useAuthStore.setState({ pending: null }))
    open('/auth/callback?token=from-the-email')
    expect(await screen.findByRole('heading', { name: 'Start a group trip' })).toBeTruthy()
    expect(asked).toContainEqual({
      what: 'POST /api/auth/session',
      body: { token: 'from-the-email' },
    })
  })

  it.each([
    ['This link has expired', 'This link has expired'],
    ['This link no longer works', 'This link no longer works'],
  ])('explains "%s"', async (title, heading) => {
    answers['POST /api/auth/session'] = { status: 410, body: { title, detail: '' } }
    open('/auth/callback?token=old')
    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy()
  })

  it('does not blame the link when there is no signal', async () => {
    answers['POST /api/auth/session'] = 'no signal'
    open('/auth/callback?token=good')
    expect(await screen.findByRole('heading', { name: 'We could not reach Caravan' })).toBeTruthy()
  })

  it('tells waiting work that someone signed in', async () => {
    const heard = vi.fn()
    const stop = onSignedIn(heard)
    open('/auth/callback?token=good')
    await waitFor(() => expect(heard).toHaveBeenCalledTimes(1))
    stop()
  })
})

describe('staying signed in', () => {
  it('waits for the server before turning anyone away', async () => {
    answers['GET /api/auth/me'] = { status: 200, body: ME }
    open('/trips')
    expect(screen.getByRole('status').textContent).toBe('Loading...')
    expect(await screen.findByRole('heading', { name: 'Your trips' })).toBeTruthy()
  })

  it('opens with no signal for the person who was here last', async () => {
    localStorage.setItem('caravan-trips/last-account', JSON.stringify(ME))
    answers['GET /api/auth/me'] = 'no signal'
    open('/trips')
    expect(await screen.findByRole('heading', { name: 'Your trips' })).toBeTruthy()
  })

  it('sends them to sign in when the server says the session is over', async () => {
    localStorage.setItem('caravan-trips/last-account', JSON.stringify(ME))
    open('/trips')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy()
    expect(localStorage.getItem('caravan-trips/last-account')).toBeNull()
  })

  it('signs out with no signal, and tells the server the next time it can', async () => {
    answers['GET /api/auth/me'] = { status: 200, body: ME }
    answers['DELETE /api/auth/session'] = 'no signal'
    open('/trips')
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy()

    // The connection comes back. The server must hear "sign out" before "who am I?",
    // or the old cookie would sign them straight back in.
    asked = []
    answers['DELETE /api/auth/session'] = { status: 204 }
    answers['GET /api/auth/me'] = NOBODY
    act(() => void window.dispatchEvent(new Event('online')))
    await waitFor(() =>
      expect(asked.map((a) => a.what)).toEqual(['DELETE /api/auth/session', 'GET /api/auth/me']),
    )
    expect(useAuthStore.getState().account).toBeNull()
  })
})
