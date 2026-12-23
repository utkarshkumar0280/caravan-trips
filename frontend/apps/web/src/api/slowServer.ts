import { create } from 'zustand'

/**
 * Is the server taking unusually long? On the free plan it naps after a quiet
 * spell, and the first visitor waits about a minute. Saying so is kinder than a
 * button that seems broken.
 */
export const useSlowServer = create<{ waiting: number }>()(() => ({ waiting: 0 }))

const change = (by: number) => useSlowServer.setState((s) => ({ waiting: s.waiting + by }))

export async function noticeWhenSlow<T>(call: Promise<T>, afterMs = 4000): Promise<T> {
  let slow = false
  const timer = setTimeout(() => {
    slow = true
    change(1)
  }, afterMs)
  try {
    return await call
  } finally {
    clearTimeout(timer)
    if (slow) change(-1)
  }
}
