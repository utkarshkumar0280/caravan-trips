import { create } from 'zustand'
import type { TripKind } from '../types/trip'
import type { CheckIn, SoloSpend, SpendCategory, TrustedContact } from '../types/solo'
import { SOLO_DEMO_NOW, soloTripSeed } from '../data/soloTrip'
import { markDone } from '../lib/checkIns'

/**
 * State for the solo demo screens.
 *
 * This is a PROTOTYPE store: it lives in memory and resets on reload, so the
 * demo always starts the same way. The group trip has the real store
 * (useTripStore, saved on the device and synced). When solo becomes real, it
 * moves into that same store, because a solo trip is just a trip with
 * kind 'solo' (ADR-0021). Nothing here talks to a server or sends a message.
 */

export type Pace = 'slow' | 'balanced' | 'packed'
export type StayStyle = 'dorm' | 'private-hostel' | 'hotel'

/** What the solo setup asks. The real app would hand this to the AI to draft a plan. */
export interface SoloSetup {
  destination: string
  startDate: string
  endDate: string
  pace: Pace
  stay: StayStyle
  wantsCompany: boolean
  dailyBudgetRupees: number
  contactName: string
  /** Alerts go by email only, to registered Caravan users (decided Dec 18). */
  contactEmail: string
  checkInTimes: ('morning' | 'evening')[]
}

/** The AI only drafts. Nothing changes until you press Confirm (ADR-0019). */
export type DraftState = 'waiting' | 'confirmed' | 'dismissed'

interface SoloState {
  kind: TripKind
  now: string
  checkIns: CheckIn[]
  contacts: TrustedContact[]
  spends: SoloSpend[]
  joined: string[]
  invited: string[]
  aiDraft: DraftState
  setup: SoloSetup | null

  checkIn: (id: string) => void
  /** Demo only: moves the clock past the grace period so you can see a missed check-in. */
  skipAheadMinutes: (minutes: number) => void
  toggleSeesPlan: (contactId: string) => void
  addSpend: (title: string, category: SpendCategory, amountPaise: number, soloExtraPaise: number) => void
  join: (meetupId: string) => void
  leave: (meetupId: string) => void
  confirmDraft: () => void
  dismissDraft: () => void
  saveSetup: (setup: SoloSetup) => void
  /** A solo trip becomes a group trip the moment you invite someone. You stay its admin. */
  inviteFriend: (name: string) => void
  resetDemo: () => void
}

const fresh = () => ({
  kind: 'solo' as TripKind,
  now: SOLO_DEMO_NOW,
  checkIns: soloTripSeed.checkIns.map((c) => ({ ...c })),
  contacts: soloTripSeed.contacts.map((c) => ({ ...c })),
  spends: soloTripSeed.spends.map((s) => ({ ...s })),
  joined: ['m1'],
  invited: [] as string[],
  aiDraft: 'waiting' as DraftState,
  setup: null as SoloSetup | null,
})

let spendCounter = 0

/** "2026-12-27" for a moment in time, as the calendar reads in India. */
export const isoDateInIndia = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(iso))

export const useSoloStore = create<SoloState>()((set, get) => ({
  ...fresh(),

  checkIn: (id) => set({ checkIns: markDone(get().checkIns, id, new Date(get().now)) }),

  skipAheadMinutes: (minutes) =>
    set({ now: new Date(Date.parse(get().now) + minutes * 60_000).toISOString() }),

  toggleSeesPlan: (contactId) =>
    set({
      contacts: get().contacts.map((c) => (c.id === contactId ? { ...c, seesPlan: !c.seesPlan } : c)),
    }),

  addSpend: (title, category, amountPaise, soloExtraPaise) => {
    const trimmed = title.trim()
    if (!trimmed || amountPaise <= 0) return
    spendCounter += 1
    const today = isoDateInIndia(get().now)
    set({
      spends: [
        ...get().spends,
        {
          id: `new-${spendCounter}`,
          date: today,
          title: trimmed,
          category,
          amount: amountPaise,
          soloExtra: soloExtraPaise > 0 ? Math.min(soloExtraPaise, amountPaise) : undefined,
        },
      ],
    })
  },

  join: (meetupId) => {
    if (!get().joined.includes(meetupId)) set({ joined: [...get().joined, meetupId] })
  },
  leave: (meetupId) => set({ joined: get().joined.filter((id) => id !== meetupId) }),

  confirmDraft: () => {
    get().join('m3')
    set({ aiDraft: 'confirmed' })
  },
  dismissDraft: () => set({ aiDraft: 'dismissed' }),

  saveSetup: (setup) => set({ setup }),

  inviteFriend: (name) => {
    const trimmed = name.trim()
    if (!trimmed) return
    set({ invited: [...get().invited, trimmed], kind: 'group' })
  },

  resetDemo: () => set(fresh()),
}))
