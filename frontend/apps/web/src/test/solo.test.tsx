import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'
import { useSoloStore } from '../store/useSoloStore'
import { useTripStore } from '../store/useTripStore'

beforeEach(() => {
  act(() => {
    useSoloStore.getState().resetDemo()
    useTripStore.getState().resetToSeed()
    useTripStore.getState().signOut()
  })
  window.history.replaceState(null, '', '/')
})

function openSoloDemo() {
  render(<App />)
  fireEvent.click(screen.getAllByRole('link', { name: /Get started/ })[0])
  fireEvent.click(screen.getByRole('link', { name: /A solo trip/ }))
  expect(screen.getByRole('heading', { name: 'Travelling on your own' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /Open the solo demo/ }))
  expect(window.location.pathname).toBe('/solo')
}

describe('solo or group choice (ADR-0021)', () => {
  it('asks solo or group after Get started, and the solo way needs no sign-in', () => {
    openSoloDemo()
    expect(useTripStore.getState().currentUserId).toBeNull()
  })

  it('says a real solo trip needs an account, and keeps a demo to try (decided Dec 18)', () => {
    render(<App />)
    fireEvent.click(screen.getAllByRole('link', { name: /Get started/ })[0])
    fireEvent.click(screen.getByRole('link', { name: /A solo trip/ }))
    const create = screen.getByRole('button', { name: /Create an account/ }) as HTMLButtonElement
    expect(create.disabled).toBe(true)
    expect(screen.getByRole('button', { name: /Open the solo demo/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Try the setup without an account/ }))
    expect(window.location.pathname).toBe('/solo/setup')
  })

  it('keeps the group way going to the demo sign-in', () => {
    render(<App />)
    fireEvent.click(screen.getAllByRole('link', { name: /Get started/ })[0])
    fireEvent.click(screen.getByRole('link', { name: /A group trip/ }))
    expect(screen.getByRole('heading', { name: "Let's get you started" })).toBeTruthy()
  })
})

describe('solo demo', () => {
  it('checks in from Today', () => {
    openSoloDemo()
    const before = useSoloStore.getState().checkIns.filter((c) => c.doneAt).length
    fireEvent.click(screen.getAllByRole('button', { name: "I'm OK" })[0])
    expect(useSoloStore.getState().checkIns.filter((c) => c.doneAt).length).toBe(before + 1)
  })

  it('shows a missed check-in after the grace time, and clears it with one tap', () => {
    openSoloDemo()
    fireEvent.click(screen.getAllByRole('link', { name: 'Safety' })[0])
    fireEvent.click(screen.getByRole('button', { name: /jump 20 minutes ahead/ }))
    expect(screen.getByText(/You missed a check-in/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: "I'm OK, tell them" }))
    expect(screen.queryByText(/You missed a check-in/)).toBeNull()
  })

  it('changes nothing from the AI idea until you press Confirm (ADR-0019)', () => {
    openSoloDemo()
    expect(useSoloStore.getState().joined).not.toContain('m3')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(useSoloStore.getState().joined).toContain('m3')
    expect(useSoloStore.getState().aiDraft).toBe('confirmed')
  })

  it('adds a spend with its solo tax', () => {
    openSoloDemo()
    fireEvent.click(screen.getAllByRole('link', { name: 'Money' })[0])
    fireEvent.change(screen.getByLabelText('What was it?'), { target: { value: 'Dinner' } })
    fireEvent.change(screen.getByLabelText('Amount, ₹'), { target: { value: '400' } })
    fireEvent.change(screen.getByLabelText(/Extra because you were alone/), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add spend' }))
    expect(useSoloStore.getState().spends.at(-1)).toMatchObject({ title: 'Dinner', amount: 40_000, soloExtra: 5_000 })
  })

  it('turns the trip into a group trip when you invite a friend', () => {
    openSoloDemo()
    fireEvent.click(screen.getAllByRole('link', { name: 'Meet people' })[0])
    fireEvent.change(screen.getByLabelText("Friend's name"), { target: { value: 'Ankit' } })
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }))
    expect(useSoloStore.getState().kind).toBe('group')
    expect(screen.getByText(/This is now a group trip with Ankit/)).toBeTruthy()
  })
})
