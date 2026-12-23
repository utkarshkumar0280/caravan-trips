import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { Crew } from '../pages/Crew'
import { useTripStore } from '../store/useTripStore'

/**
 * The dialog is tested through the Crew page, the screen that actually asks
 * "Are you sure?" today (ADR-0020).
 */
function renderCrewAsAdmin() {
  act(() => {
    useTripStore.getState().setCurrentUser('utkarsh')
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
})

describe('ConfirmDialog', () => {
  it('is a real dialog and takes focus', () => {
    renderCrewAsAdmin()
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])

    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Yes, remove' }))
  })

  it('cancels on Escape and changes nothing', () => {
    renderCrewAsAdmin()
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(useTripStore.getState().removed).toEqual([])
  })

  it('gives focus back to the button that opened it', () => {
    renderCrewAsAdmin()
    const trigger = screen.getAllByRole('button', { name: 'Remove' })[0]
    act(() => trigger.focus())
    fireEvent.click(trigger)
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(document.activeElement).toBe(trigger)
  })

  it('cancels on the Cancel button, and there is only one way out named that', () => {
    renderCrewAsAdmin()
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])

    // The backdrop is hidden from screen readers, so "Cancel" is unambiguous.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(useTripStore.getState().removed).toEqual([])
  })

  it('keeps Tab inside the dialog', () => {
    renderCrewAsAdmin()
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])

    const confirm = screen.getByRole('button', { name: 'Yes, remove' })
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    // Focus starts on the confirm button, the last stop, so Tab wraps round.
    expect(document.activeElement).toBe(confirm)
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(cancel)
    // And Shift+Tab off the first stop wraps the other way.
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(confirm)
  })
})
