import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CheckInWhen, SoloStyle, TrustedContact } from '../data/soloTrip'
import type { TripKind } from '../lib/auth'
import type { Role } from '../lib/roles'
import type { TripsServer } from '../sync/tripsServer'
import { activeAdapter, createPersistStorage, loadedFromDevice } from './storage'
import { useAuthStore } from './useAuthStore'

/**
 * The trips this person is in, both kinds (DESIGN.md 4.1).
 *
 * A solo trip is a group of one (ADR-0021): same shape, `kind: 'solo'`, and
 * when a friend joins only `kind` changes. It works in two ways:
 *
 * - **With the API** (`connectTrips` was called) and someone signed in: the
 *   server owns the trips, and `cached` is a copy so they open with no signal.
 * - **Otherwise**: `trips` lives on this device only, for trying things out.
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
  /** Who has ticked "I agree", and when. Editing clears it. Keyed by member id on the server. */
  agreedBy: Record<string, string>
  version: number
  /** Who wrote this version, and when. Only the server knows. */
  changedBy?: string
  changedAt?: string
}

/** The part of the agreement people read and edit, without the ticks. */
export type AgreementTerms = Pick<
  MoneyAgreement,
  'splitRule' | 'perPersonEstimate' | 'deposit' | 'depositDue' | 'optOutDate' | 'dropoutRule'
>

export interface TripMember {
  id: string
  name: string
  role: Role
  removed: boolean
}

export interface SavedTrip {
  id: string
  kind: TripKind
  name: string
  destination: string
  startDate: string
  endDate: string
  currency: string
  createdAt?: string

  /** Group trips: the people an admin invited, who have not joined yet. */
  invited?: string[]
  agreement?: MoneyAgreement | null

  /** Solo trips: how you travel, and who should know you are safe. */
  style?: SoloStyle
  contacts?: TrustedContact[]
  checkIn?: CheckInWhen

  /** From here down: only on trips the server owns. */
  you?: string
  createdBy?: string
  members?: TripMember[]
  invites?: { id: string; name: string; invitedBy: string }[]
  /** The link that lets friends in. Admins only, and null when it is switched off. */
  joinLink?: { code: string; expiresAt: string } | null
}

export type NewTrip = Pick<
  SavedTrip,
  | 'kind'
  | 'name'
  | 'destination'
  | 'startDate'
  | 'endDate'
  | 'currency'
  | 'invited'
  | 'agreement'
  | 'style'
  | 'contacts'
  | 'checkIn'
>

export type TripResult = { ok: true; trip: SavedTrip } | { ok: false; problem: string }

interface TripsState {
  /** Trips that live on this device only. */
  trips: SavedTrip[]
  /** The server's trips, as we last saw them, and whose they are. */
  cached: { owner: string; trips: SavedTrip[] } | null
  status: 'on-device' | 'loading' | 'ready' | 'offline'
  /** Save a new trip. `done` hears the saved trip, or what went wrong in words for the person. */
  addTrip: (trip: NewTrip, done?: (result: TripResult) => void) => void
  removeTrip: (id: string) => void
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10)
}

let server: TripsServer | null = null
/** Goes up with every change, so a slow list from before it cannot undo it on screen. */
let changes = 0

export const useTripsStore = create<TripsState>()(
  persist(
    (set) => ({
      trips: [],
      cached: null,
      status: 'on-device',

      addTrip: (trip, done) => {
        if (server && useAuthStore.getState().account) {
          void changeTrip((s) => s.create(trip)).then(done)
          return
        }
        const saved: SavedTrip = { ...trip, id: makeId(), createdAt: new Date().toISOString() }
        set((state) => ({ trips: [...state.trips, saved] }))
        done?.({ ok: true, trip: saved })
      },

      removeTrip: (id) => set((state) => ({ trips: state.trips.filter((t) => t.id !== id) })),
    }),
    {
      name: STORAGE_KEY,
      storage: createPersistStorage<Pick<TripsState, 'trips' | 'cached'>>(activeAdapter),
      partialize: ({ trips, cached }) => ({ trips, cached }),
    },
  ),
)

const NONE: SavedTrip[] = []

/** The trips to show: the server's when there is one, this device's when there is not. */
export function useTrips(): SavedTrip[] {
  return useTripsStore((s) => (s.status === 'on-device' ? s.trips : (s.cached?.trips ?? NONE)))
}

/**
 * Do something to a trip on the server, then show the trip as the server now
 * has it. Nothing changes on screen before the server says yes: these are the
 * rules about people and money, where guessing wrong would be worse than waiting.
 */
export async function changeTrip(
  work: (server: TripsServer) => Promise<SavedTrip>,
): Promise<TripResult> {
  if (!server) return { ok: false, problem: 'This needs the Caravan server, which is not set up.' }
  try {
    const trip = await work(server)
    changes += 1
    useTripsStore.setState(({ cached }) => {
      if (!cached) return {}
      const others = cached.trips.filter((t) => t.id !== trip.id)
      const trips = [...others, trip].sort((a, b) => a.startDate.localeCompare(b.startDate))
      return { cached: { ...cached, trips } }
    })
    return { ok: true, trip }
  } catch (error) {
    // Someone else may have changed the trip. Fetch what is true now.
    void refreshTrips()
    const offline = error instanceof TypeError
    return {
      ok: false,
      problem: offline
        ? 'We could not reach Caravan. Check your connection and try again.'
        : (error as Error).message,
    }
  }
}

/** Ask the server for this person's trips. With no signal, the copy we have stays. */
export async function refreshTrips(): Promise<void> {
  const from = server
  const { account, checking } = useAuthStore.getState()
  if (!from || (!account && checking)) return
  await loadedFromDevice(useTripsStore)
  const owner = account?.email
  // Someone else's trips must never show, not even for a blink.
  if (useTripsStore.getState().cached?.owner !== owner)
    useTripsStore.setState({ cached: null, status: 'loading' })
  if (!owner) return
  const before = changes
  try {
    const trips = await from.mine()
    if (server !== from || useAuthStore.getState().account?.email !== owner) return
    if (changes !== before) return void (await refreshTrips())
    useTripsStore.setState({ cached: { owner, trips }, status: 'ready' })
  } catch {
    if (server === from) useTripsStore.setState({ status: 'offline' })
  }
}

/** Let the server own the trips. Returns "disconnect". Call it after `connectSignIn`. */
export function connectTrips(next: TripsServer): () => void {
  server = next
  useTripsStore.setState({ status: 'loading' })
  void refreshTrips()
  const stop = useAuthStore.subscribe((now, before) => {
    if (now.account?.email !== before.account?.email || now.checking !== before.checking)
      void refreshTrips()
  })
  // A friend may have joined while this tab was in the background. Live updates
  // (step 9 of the build plan) will make this instant.
  const refresh = () => void refreshTrips()
  globalThis.addEventListener?.('online', refresh)
  globalThis.addEventListener?.('focus', refresh)
  return () => {
    stop()
    globalThis.removeEventListener?.('online', refresh)
    globalThis.removeEventListener?.('focus', refresh)
    server = null
    useTripsStore.setState({ status: 'on-device', cached: null })
  }
}

/** For the join page, which looks at a trip you are not in yet. */
export const lookAtInvite = (code: string) =>
  server ? server.look(code) : Promise.reject(new Error('This link only works in the real app.'))

/** For the safety contact's pages. They may not be in any trip themselves. */
export const askServer = <T>(work: (server: TripsServer) => Promise<T>): Promise<T> =>
  server ? work(server) : Promise.reject(new Error('This only works in the real app.'))

/** Everyone who should agree about money: those in the trip, and those still on their way. */
export function peopleIn(trip: SavedTrip): number {
  const inIt = trip.members ? trip.members.filter((m) => !m.removed).length : 1
  return inIt + (trip.invited?.length ?? 0)
}

export function stillToAgree(trip: SavedTrip): number {
  return trip.agreement ? peopleIn(trip) - Object.keys(trip.agreement.agreedBy).length : 0
}

export function isTripAdmin(trip: SavedTrip): boolean {
  return trip.members?.some((m) => m.id === trip.you && m.role === 'admin') ?? false
}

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
