import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'
import { issueLink } from '../lib/auth'
import { useAuthStore } from '../store/useAuthStore'
import { useTripStore } from '../store/useTripStore'

function goTo(path: string) {
  window.history.replaceState(null, '', path)
}

function type(label: RegExp | string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

/** Fills in the sign-up form and asks for a link. */
function signUpAs(name: string, email: string, kind: 'solo' | 'group' = 'group') {
  goTo(`/signup?kind=${kind}`)
  render(<App />)
  type('Your name', name)
  type('Your email', email)
  fireEvent.click(screen.getByRole('button', { name: 'Email me a link' }))
}

/** Asks for a sign-in link as someone who already has an account. */
function signInAs(email: string) {
  goTo('/signin')
  render(<App />)
  type('Your email', email)
  fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
}

beforeEach(() => {
  act(() => {
    useAuthStore.getState().signOut()
    useTripStore.getState().signOut()
  })
  goTo('/')
})

afterEach(() => {
  vi.useRealTimers()
})

describe('asking for a sign-in link', () => {
  it('takes a new account to Check your email, with the address masked', () => {
    signUpAs('Utkarsh Kumar', 'utkarsh@gmail.com')

    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy()
    expect(screen.getByText(/u•••@gmail\.com/)).toBeTruthy()
    expect(screen.getByText(/works for 15 minutes/)).toBeTruthy()
    // The address itself is never printed in full.
    expect(screen.queryByText(/utkarsh@gmail\.com/)).toBeNull()
  })

  it('says the same thing whether or not the address has an account', () => {
    // Only the masked address differs, so compare the wording around it.
    const wording = () => screen.getByText(/It works for/).textContent?.replace(/\S+@\S+/, 'EMAIL')

    signUpAs('Utkarsh Kumar', 'utkarsh@gmail.com')
    const forTheKnownAddress = wording()

    cleanup()
    act(() => {
      useAuthStore.getState().signOut()
    })
    goTo('/signin')
    render(<App />)
    type('Your email', 'nobody-here@gmail.com')
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))

    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy()
    expect(wording()).toBe(forTheKnownAddress)
  })

  it('points out a typo without sending anything', () => {
    goTo('/signin')
    render(<App />)
    type('Your email', 'utkarsh@gmail')
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))

    expect(screen.getByText('That does not look like an email address.')).toBeTruthy()
    expect(useAuthStore.getState().pending).toBeNull()
  })

  it('asks for a name before it sends anything', () => {
    goTo('/signup')
    render(<App />)
    type('Your email', 'utkarsh@gmail.com')
    fireEvent.click(screen.getByRole('button', { name: 'Email me a link' }))

    expect(screen.getByText('Tell us what to call you.')).toBeTruthy()
    expect(useAuthStore.getState().pending).toBeNull()
  })
})

describe('sending the link again', () => {
  it('waits 30 seconds, counting down', () => {
    vi.useFakeTimers()
    signUpAs('Utkarsh Kumar', 'utkarsh@gmail.com')

    const waiting = screen.getByRole('button', { name: 'Send it again in 30s' })
    expect(waiting.hasAttribute('disabled')).toBe(true)

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByRole('button', { name: 'Send it again' }).hasAttribute('disabled')).toBe(false)
  })
})

describe('clicking the link', () => {
  it('signs a returning person in and lands them on their trips', () => {
    signInAs('utkarsh@gmail.com')
    fireEvent.click(screen.getByRole('link', { name: 'Sign me in' }))

    expect(useAuthStore.getState().account).toEqual({
      name: 'utkarsh',
      email: 'utkarsh@gmail.com',
    })
    expect(window.location.pathname).toBe('/trips')
    expect(screen.getByRole('heading', { name: 'Your trips' })).toBeTruthy()
    expect(screen.getByText(/Signed in as utkarsh@gmail\.com/)).toBeTruthy()
  })

  it('takes a brand new group account into creating a trip', () => {
    signUpAs('Utkarsh Kumar', 'utkarsh@gmail.com', 'group')
    fireEvent.click(screen.getByRole('link', { name: 'Sign me in' }))

    expect(useAuthStore.getState().account).toEqual({
      name: 'Utkarsh Kumar',
      email: 'utkarsh@gmail.com',
    })
    expect(window.location.pathname).toBe('/trips/new')
    expect(screen.getByRole('heading', { name: 'Start a group trip' })).toBeTruthy()
  })

  it('goes all the way from "A group trip" to creating one', () => {
    goTo('/start')
    render(<App />)
    fireEvent.click(screen.getByRole('link', { name: /A group trip/ }))
    fireEvent.click(screen.getByRole('link', { name: 'Create an account' }))
    type('Your name', 'Utkarsh Kumar')
    type('Your email', 'utkarsh@gmail.com')
    fireEvent.click(screen.getByRole('button', { name: 'Email me a link' }))
    fireEvent.click(screen.getByRole('link', { name: 'Sign me in' }))

    expect(window.location.pathname).toBe('/trips/new')
  })

  it('takes a brand new solo account into the solo setup', () => {
    signUpAs('Utkarsh Kumar', 'utkarsh@gmail.com', 'solo')
    fireEvent.click(screen.getByRole('link', { name: 'Sign me in' }))

    expect(window.location.pathname).toBe('/solo/setup')
    expect(screen.getByRole('heading', { name: 'Where and when' })).toBeTruthy()
  })

  it('works once, so the same link cannot sign you in twice', () => {
    const link = issueLink('utkarsh@gmail.com', 'Utkarsh Kumar', Date.now())
    act(() => {
      useAuthStore.setState({ pending: link })
    })
    expect(useAuthStore.getState().consumeToken(link.token).ok).toBe(true)

    act(() => {
      useAuthStore.getState().signOut()
    })
    goTo(`/auth/callback?token=${link.token}`)
    render(<App />)
    expect(screen.getByRole('heading', { name: 'This link no longer works' })).toBeTruthy()
    expect(useAuthStore.getState().account).toBeNull()
  })

  it('explains an expired link and offers a new one', () => {
    const stale = { ...issueLink('utkarsh@gmail.com', 'Utkarsh', Date.now()), expiresAt: Date.now() - 1 }
    act(() => {
      useAuthStore.setState({ pending: stale })
    })
    goTo(`/auth/callback?token=${stale.token}`)
    render(<App />)

    expect(screen.getByRole('heading', { name: 'This link has expired' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Send a new link' }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
  })
})

describe('pages that need an account', () => {
  it('sends a signed-out visitor from Your trips to Sign in', () => {
    goTo('/trips')
    render(<App />)
    expect(window.location.pathname).toBe('/signin')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
  })

  it('takes them on to where they were heading once the link works', () => {
    goTo('/trips')
    render(<App />)
    type('Your email', 'utkarsh@gmail.com')
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
    fireEvent.click(screen.getByRole('link', { name: 'Sign me in' }))

    expect(window.location.pathname).toBe('/trips')
  })

  it('starts again when there is no link waiting', () => {
    goTo('/signin/check-email')
    render(<App />)
    expect(window.location.pathname).toBe('/signin')
  })

  it('signs out from Your trips', () => {
    signInAs('utkarsh@gmail.com')
    fireEvent.click(screen.getByRole('link', { name: 'Sign me in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(useAuthStore.getState().account).toBeNull()
    expect(window.location.pathname).toBe('/signin')
  })
})

describe('the demo trip and real accounts stay apart', () => {
  it('leaves the demo sign-in alone when an account signs in', () => {
    signInAs('utkarsh@gmail.com')
    fireEvent.click(screen.getByRole('link', { name: 'Sign me in' }))

    expect(useAuthStore.getState().account).not.toBeNull()
    // Signing in for real does not put you in the demo trip.
    expect(useTripStore.getState().currentUserId).toBeNull()
  })

  it('offers Create an account on the group start page', () => {
    goTo('/start/group')
    render(<App />)
    fireEvent.click(screen.getByRole('link', { name: 'Create an account' }))
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeTruthy()
  })
})
