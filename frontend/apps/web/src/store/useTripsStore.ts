import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CheckInWhen, SoloStyle, TrustedContact } from '../data/soloTrip'
import type { TripKind } from '../lib/auth'
import { activeAdapter, createPersistStorage } from './storage'

/**
 * The trips this person has made, both kinds (DESIGN.md 4.1).
 *
 * A solo trip is a group of one (ADR-0021): same shape, `kind: 'solo'`, and
 * inviting a friend would only change `kind`. Saved on the device like
 * everything else (ADR-0003); the server takes over after the UI phase.
 */

const STORAGE_KEY = 'caravan-trips/my-trips'

export type SplitRule = 'shared-equal' | 'all-equal'
export type DropoutRule = 'they-pay' | 'group-covers' | 'only-if-replaced'

export const SPLIT_RULE_LABELS: Record<SplitRule, string> = {
  'shared-equal': 'Shared costs split equally, everyone pays their own extras',
  'all-equal': 'Everything split equally, extras included',
}

export const DROPOUT_RULE_LABELS: Record<DropoutRule, string> = {
  'they-pay': 'They still pay their share of anything booked',
  'group-covers': 'The group covers it between them',
  'only-if-replaced': 'Refunded only if someone takes their place',
}

/** What the crew agreed about money before anyone books (DESIGN.md 6.5). */
export interface MoneyAgreement {
  splitRule: SplitRule
  /** Paise, or null when nobody has guessed yet. */
  perPersonEstimate: number | null
  deposit: number | null
  depositDue: string
  /** The last day someone can drop out without paying their share. */
  optOutDate: string
  dropoutRule: DropoutRule
  /** Who has ticked "I agree", and when. Editing clears it. */
  agreedBy: Record<string, string>
  version: number
}

export interface SavedTrip {
  id: string
  kind: TripKind
  name: string
  destination: string
  startDate: string
  endDate: string
  currency: string
  createdAt: string

  /** Group trips: the people an admin invited, who have not joined yet. */
  invited?: string[]
  agreement?: MoneyAgreement | null

  /** Solo trips: how you travel, and who should know you are safe. */
  style?: SoloStyle
  contacts?: TrustedContact[]
  checkIn?: CheckInWhen
}

export type NewTrip = Omit<SavedTrip, 'id' | 'createdAt'>

interface TripsState {
  trips: SavedTrip[]
  /** Returns the new trip's id, so the caller can go straight to it. */
  addTrip: (trip: NewTrip) => string
  removeTrip: (id: string) => void
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10)
}

export const useTripsStore = create<TripsState>()(
  persist(
    (set) => ({
      trips: [],

      addTrip: (trip) => {
        const saved: SavedTrip = { ...trip, id: makeId(), createdAt: new Date().toISOString() }
        set((state) => ({ trips: [...state.trips, saved] }))
        return saved.id
      },

      removeTrip: (id) => set((state) => ({ trips: state.trips.filter((t) => t.id !== id) })),
    }),
    {
      name: STORAGE_KEY,
      storage: createPersistStorage(activeAdapter),
    },
  ),
)

/** A blank agreement, filled in while the trip is being created. */
export function emptyAgreement(): MoneyAgreement {
  return {
    splitRule: 'shared-equal',
    perPersonEstimate: null,
    deposit: null,
    depositDue: '',
    optOutDate: '',
    dropoutRule: 'they-pay',
    agreedBy: {},
    version: 1,
  }
}
