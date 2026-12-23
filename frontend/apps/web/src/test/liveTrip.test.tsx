import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { makeLine } from '../lib/liveLine'
import {
  closeApp,
  expense,
  FakeLine,
  freshServer,
  lines,
  open,
  press,
  saved,
  type,
  world,
} from './tripServer'

/** What a friend does shows up by itself (ADR-0011). The server's side is tested in Python. */
const plan = (id: string, title: string, more: object = {}) =>
  ({ ...saved, id, title, kind: 'activity', date: '2027-06-01', ...more }) as never

async function theLine() {
  await waitFor(() => expect(lines()).toHaveLength(1))
  return lines()[0]
}
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

beforeEach(() => freshServer())
afterEach(() => {
  closeApp()
  vi.useRealTimers()
})

describe('a friend changes something while you look', () => {
  it('shows their new plan, and fetches only the plans', async () => {
    open('/trips/t1/plan')
    const line = await theLine()
    expect(line.url).toBe('/api/trips/t1/live')
    await settled()
    world.asks = []

    world.shelf.plans.push(plan('p1', 'Key Monastery'))
    line.say('look', ['plans'])
    expect(await screen.findByText('Key Monastery')).toBeTruthy()
    expect(world.asks).toEqual(['GET /api/trips/t1/plans'])
  })

  it('looks at everything once the line is open, because nobody told us what we missed', async () => {
    open('/trips/t1/plan')
    const line = await theLine()
    await settled()
    world.shelf.plans.push(plan('p1', 'Key Monastery'))
    line.say('look', ['everything'])
    expect(await screen.findByText('Key Monastery')).toBeTruthy()
  })

  it('makes one round of ten quick changes', async () => {
    open('/trips/t1/plan')
    const line = await theLine()
    await settled()
    world.asks = []
    for (let i = 0; i < 10; i += 1) line.say('look', ['plans'])
    await settled()
    expect(world.asks.length).toBeLessThanOrEqual(2)
  })

  it('never saves over what they did while your form was open', async () => {
    world.shelf.expenses = [expense({ id: 'e1', addedBy: 'm1', description: 'Dinner' })]
    open('/trips/t1/expenses')
    const line = await theLine()
    fireEvent.click(await screen.findByText('Dinner'))
    await press('Edit')
    type(/^Amount/, '700')

    world.shelf.expenses[0] = { ...world.shelf.expenses[0], version: 2, changedBy: 'm2' }
    line.say('look', ['expenses'])
    await settled()
    await press('Save changes')
    expect(await screen.findByRole('button', { name: 'Keep mine' })).toBeTruthy()
    expect(world.shelf.expenses[0].version).toBe(2)
  })

  it('takes you out of the trip when an admin does', async () => {
    open('/trips/t1/plan')
    const line = await theLine()
    await settled()
    world.removed = true
    line.say('gone')
    expect(await screen.findByText('We could not find that trip')).toBeTruthy()
    expect(lines()).toHaveLength(0)
  })
})

describe('the line itself', () => {
  it('stays open from page to page, and closes when you leave the trip', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    open('/trips/t1/plan')
    const line = await theLine()
    fireEvent.click(await screen.findByRole('link', { name: 'Bookings' }))
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(lines()).toEqual([line])

    fireEvent.click(screen.getAllByRole('link', { name: 'Your trips' })[0])
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(lines()).toEqual([])
  })

  it('waits for the browser after a hiccup, and calls again itself after a real no', () => {
    vi.useFakeTimers()
    const ears = { look: vi.fn(), gone: vi.fn() }
    const line = makeLine('/live', FakeLine.open, ears)
    const letGo = line.hold()
    FakeLine.all[0].breaks(false)
    vi.advanceTimersByTime(60_000)
    expect(FakeLine.all).toHaveLength(1)

    FakeLine.all[0].breaks(true)
    vi.advanceTimersByTime(29_000)
    expect(FakeLine.all).toHaveLength(1)
    vi.advanceTimersByTime(2_000)
    expect(FakeLine.all).toHaveLength(2)

    // Nobody looks at a tab in the background, so it hangs up, and calls when you are back.
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(31_000)
    expect(lines()).toHaveLength(0)
    visible.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(lines()).toHaveLength(1)
    visible.mockRestore()

    letGo()
    vi.advanceTimersByTime(4_000)
    expect(lines()).toHaveLength(0)
    line.close()
  })
})
