import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import App from '../App'
import { AppLayout } from '../components/layout/AppLayout'
import { Crew } from '../pages/Crew'
import { useTripStore } from '../store/useTripStore'

function renderCrewAs(travellerId: string) {
  act(() => {
    useTripStore.getState().setCurrentUser(travellerId)
  })
  return render(
    <MemoryRouter initialEntries={['/crew']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="*" element={<Crew />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  act(() => {
    useTripStore.getState().resetToSeed()
    useTripStore.getState().signOut()
  })
  window.history.replaceState(null, '', '/')
})

describe('signed out by default', () => {
  it('opens on the Get started page with nobody signed in', () => {
    render(<App />)
    expect(useTripStore.getState().currentUserId).toBeNull()
    expect(screen.getByRole('heading', { name: /Plan the trip together/ })).toBeTruthy()
    expect(window.location.pathname).toBe('/welcome')
  })

  it('goes from Get started to the demo trip', () => {
    render(<App />)
    fireEvent.click(screen.getAllByRole('link', { name: /Get started/ })[0])
    expect(screen.getByRole('heading', { name: "Let's get you started" })).toBeTruthy()
    // Onboarding is not built yet, so its button is switched off.
    expect(screen.getByRole('button', { name: 'Create an account' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Continue as Ankit/ }))
    expect(useTripStore.getState().currentUserId).toBe('ankit')
    expect(screen.getByText(/Book these first/)).toBeTruthy()
  })

  it('sends a signed-out visitor from a trip page to Get started', () => {
    window.history.replaceState(null, '', '/crew')
    render(<App />)
    expect(window.location.pathname).toBe('/welcome')
  })

  it('signs out from the traveller menu', () => {
    act(() => {
      useTripStore.getState().setCurrentUser('pranay')
    })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { expanded: false, name: /Pranay/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(useTripStore.getState().currentUserId).toBeNull()
    expect(screen.getByRole('heading', { name: /Plan the trip together/ })).toBeTruthy()
  })
})

describe('admin and crew on the crew page (ADR-0020)', () => {
  it('hides add and promote from crew members', () => {
    renderCrewAs('ankit')
    expect(screen.getByText(/Only admins can add people or make admins. Ask Utkarsh/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Make admin' })).toBeNull()
    expect(screen.queryByPlaceholderText('Their name')).toBeNull()
  })

  it('lets the admin make a crew member an admin, after a confirm', () => {
    renderCrewAs('utkarsh')
    // Three crew members, three buttons. Nobody can "make admin" an admin.
    expect(screen.getAllByRole('button', { name: 'Make admin' }).length).toBe(3)
    fireEvent.click(screen.getAllByRole('button', { name: 'Make admin' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Yes, make admin' }))
    expect(useTripStore.getState().roles.ankit).toBe('admin')
    expect(screen.getAllByRole('button', { name: 'Make admin' }).length).toBe(2)
  })

  it('lets the admin add someone, who joins as crew', () => {
    renderCrewAs('utkarsh')
    fireEvent.change(screen.getByPlaceholderText('Their name'), { target: { value: 'Rohit' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    const invite = useTripStore.getState().invites.at(-1)
    expect(invite).toMatchObject({ name: 'Rohit', invitedBy: 'utkarsh', role: 'crew' })
    expect(screen.getByText('Rohit')).toBeTruthy()
  })

  it('refuses add and promote from crew even if called directly', () => {
    act(() => {
      useTripStore.getState().setCurrentUser('aiiyan')
    })
    expect(useTripStore.getState().addMember('Rohit')).toBe(false)
    expect(useTripStore.getState().promoteToAdmin('aiiyan')).toBe(false)
    expect(useTripStore.getState().invites).toEqual([])
  })
})

describe('old saved data', () => {
  it('never signs anyone in from a save made before sign-in existed', () => {
    const merge = useTripStore.persist.getOptions().merge!
    const merged = merge({ currentUserId: 'ankit', theme: 'dark' }, useTripStore.getState())
    expect(merged.currentUserId).toBeNull()
    expect(merged.theme).toBe('dark')
  })
})
