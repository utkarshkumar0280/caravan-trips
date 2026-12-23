import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { createApi } from '../api/client'
import { WakingUp } from '../components/ui/WakingUp'

describe('while the server wakes up', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('says so after four seconds, and stops when the answer comes', async () => {
    let answer: (response: Response) => void = () => undefined
    const api = createApi('', () => new Promise((resolve) => (answer = resolve)))
    render(<WakingUp />)
    const call = api('GET', '/api/trips')

    await act(() => vi.advanceTimersByTimeAsync(3900))
    expect(screen.queryByText(/waking up/)).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(screen.getByText(/waking up/)).toBeTruthy()

    await act(async () => {
      answer(new Response('[]', { status: 200 }))
      await call
    })
    expect(screen.queryByText(/waking up/)).toBeNull()
  })

  it('goes away when the call fails too', async () => {
    let fail: (error: Error) => void = () => undefined
    const api = createApi('', () => new Promise((_, reject) => (fail = reject)))
    render(<WakingUp />)
    const call = api('GET', '/api/trips').catch(() => 'failed')
    await act(() => vi.advanceTimersByTimeAsync(5000))
    await act(async () => {
      fail(new TypeError('Failed to fetch'))
      await call
    })
    expect(screen.queryByText(/waking up/)).toBeNull()
  })
})
