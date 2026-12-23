import { create } from 'zustand'
import {
  DEMO_NOW,
  DEMO_TODAY,
  demoCheckIns,
  demoSpends,
  soloDemo,
  type SoloSpend,
  type TrustedContact,
} from '../data/soloTrip'
import type { CheckIn } from '../lib/checkIns'

/**
 * What you do in the solo demo. It lives in memory and starts again on reload,
 * so the demo always looks the same. Nothing here is sent to anyone.
 */
interface SoloDemoState {
  /** The demo has its own clock, so you can jump ahead and see a missed check-in. */
  now: string
  checkIns: CheckIn[]
  contacts: TrustedContact[]
  spends: SoloSpend[]
  /** Hosted plans you joined. */
  joined: string[]
  /** What you said to the suggestion on the Today page. */
  suggestion: 'open' | 'confirmed' | 'dismissed'

  checkIn: (id: string) => void
  jumpAhead: (minutes: number) => void
  setContacts: (contacts: TrustedContact[]) => void
  addSpend: (spend: Omit<SoloSpend, 'id' | 'date'>) => void
  toggleJoined: (planId: string) => void
  answerSuggestion: (answer: SoloDemoState['suggestion']) => void
  reset: () => void
}

const fresh = () => ({
  now: DEMO_NOW,
  checkIns: demoCheckIns,
  contacts: soloDemo.contacts,
  spends: demoSpends,
  joined: [] as string[],
  suggestion: 'open' as const,
})

export const useSoloDemo = create<SoloDemoState>()((set) => ({
  ...fresh(),

  checkIn: (id) =>
    set((s) => ({ checkIns: s.checkIns.map((c) => (c.id === id ? { ...c, doneAt: s.now } : c)) })),
  jumpAhead: (minutes) =>
    set((s) => ({ now: new Date(Date.parse(s.now) + minutes * 60_000).toISOString() })),
  setContacts: (contacts) => set({ contacts }),
  addSpend: (spend) =>
    set((s) => ({
      spends: [...s.spends, { ...spend, id: `new-${s.spends.length}`, date: DEMO_TODAY }],
    })),
  toggleJoined: (planId) =>
    set((s) => ({
      joined: s.joined.includes(planId)
        ? s.joined.filter((id) => id !== planId)
        : [...s.joined, planId],
    })),
  answerSuggestion: (suggestion) => set({ suggestion }),
  reset: () => set(fresh()),
}))
