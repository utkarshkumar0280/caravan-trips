/**
 * Data model for The Himalayan.
 *
 * Money is always an integer count of paise so splits add up exactly.
 * Dates are ISO `YYYY-MM-DD`; timestamps are full ISO strings.
 */

export const SCHEMA_VERSION = 1

export interface Traveller {
  id: string
  name: string
  shortName: string
  initials: string
  from: string
  /** Hex colour used for the avatar and charts. */
  color: string
  note?: string
}

export interface Place {
  id: string
  name: string
  lat: number
  lon: number
  kind: 'city' | 'village' | 'stay' | 'sight' | 'airport' | 'station' | 'pass'
  /** Altitude in metres, approximate. */
  altitude?: number
  blurb?: string
}

export interface Activity {
  time?: string
  title: string
  detail?: string
  placeId?: string
}

export interface TransportLeg {
  mode: 'flight' | 'train' | 'taxi' | 'walk' | 'trek'
  from: string
  to: string
  duration: string
  distanceKm?: number
  approxCost?: string
  note?: string
}

export interface FoodPick {
  title: string
  detail?: string
  approxCost?: string
}

export interface StayPlan {
  name: string
  area: string
  why: string
  status: 'booked' | 'to-book' | 'unknown'
  bookingId?: string
}

export interface Day {
  id: string
  dayNumber: number
  date: string
  weekday: string
  title: string
  theme: string
  /** Where the group sleeps that night, used to centre the map. */
  basePlaceId: string
  /** Ordered places touched that day; drawn as the day's route line. */
  placeIds: string[]
  morning: Activity[]
  afternoon: Activity[]
  evening: Activity[]
  transport: TransportLeg[]
  food: FoodPick[]
  stay?: StayPlan
  bookingNotes: string[]
  insiderTip: string
  planB: string
  warnings: string[]
  /** True for the two long driving days. */
  isDrivingDay?: boolean
}

export type BookingType = 'flight' | 'train' | 'stay' | 'taxi' | 'activity'
export type BookingStatus = 'booked' | 'to-book'

export interface BookingDetail {
  label: string
  value: string
}

export interface Booking {
  id: string
  type: BookingType
  title: string
  status: BookingStatus
  provider?: string
  /** ISO datetime, or date when the time is not fixed yet. */
  start: string
  end?: string
  from?: string
  to?: string
  travellerIds: string[]
  /** Paise. Null when the cost is not known yet. */
  amount?: number | null
  paidById?: string | null
  address?: string
  placeId?: string
  cancellation?: string
  details: BookingDetail[]
  /**
   * Key into `private.local.json`. PNRs and confirmation codes are never
   * committed; this is what the app looks up to show them locally.
   */
  refKey?: string
  note?: string
}

export interface ToBookItem {
  id: string
  title: string
  why: string
  deadline: string
  /** 1 is the most urgent. */
  priority: number
  bookingId?: string
}

export type ExpenseCategory =
  | 'stay'
  | 'taxi'
  | 'food'
  | 'fuel'
  | 'activity'
  | 'travel'
  | 'shopping'
  | 'misc'

export type ExpenseStatus = 'paid' | 'planned'

/**
 * How an expense divides between people. Shares are computed from this by
 * `src/lib/split.ts` rather than stored, so the engine stays the one source
 * of truth. `exact` is the exception: its paise are the input.
 */
export type Split =
  | { mode: 'equal'; participants: string[] }
  | { mode: 'weighted'; weights: Record<string, number> }
  | { mode: 'exact'; shares: Record<string, number> }

export interface Expense {
  id: string
  date: string
  dayId?: string | null
  desc: string
  category: ExpenseCategory
  /** Paise. */
  amount: number
  paidBy: string
  split: Split
  status: ExpenseStatus
  /** Rajiv's planning estimates, shown with an "estimate" tag. */
  isEstimate?: boolean
  note?: string
  createdBy: string
  createdAt: string

  /** From here down: only on your own trips, which the server keeps. */
  version?: number
  changedBy?: string
  changedAt?: string
  /** Only you can see it. */
  isPrivate?: boolean
  /** The part you paid only because you were alone, in paise. */
  soloExtra?: number
  /** Paid in another currency: what was paid, and the paise it came to at that rate. */
  foreign?: { amountMinor: number; currency: string; fxRate: string; cameTo: number }
}

export interface Settlement {
  id: string
  date: string
  from: string
  to: string
  /** Paise. */
  amount: number
  note?: string
  createdAt: string
  createdBy?: string
  version?: number
}

export type ChecklistGroupId = 'pre-trip' | 'bookings' | 'packing' | 'documents' | 'day'

export interface ChecklistItem {
  id: string
  group: ChecklistGroupId
  text: string
  detail?: string
  /** When true each traveller ticks their own copy. */
  perPerson: boolean
  assigneeId?: string | null
  dayId?: string | null
  dueDate?: string
}

export interface CheckState {
  done: boolean
  by: string
  at: string
}

export type CommentTarget = 'general' | 'day' | 'expense' | 'checklist' | 'booking'

export interface Comment {
  id: string
  targetType: CommentTarget
  /** Day id, expense id, etc. `general` for the crew wall. */
  targetId: string
  authorId: string
  text: string
  createdAt: string
  editedAt?: string
  /** Emoji to the traveller ids who reacted with it. */
  reactions: Record<string, string[]>
  /** Only on your own trips. */
  version?: number
}

export interface Budgets {
  /** Traveller id to their personal ceiling in paise. */
  perPerson: Record<string, number | null>
  /** Optional whole-group ceiling in paise. */
  group: number | null
}

export interface TripMeta {
  name: string
  tagline: string
  startDate: string
  endDate: string
  currency: string
  crewSize: number
  summary: string
  /** Traveller id of whoever created the trip. They are its first admin (ADR-0020). */
  createdBy: string
}

export interface TripData {
  schemaVersion: number
  trip: TripMeta
  travellers: Traveller[]
  places: Place[]
  days: Day[]
  bookings: Booking[]
  toBookFirst: ToBookItem[]
  checklists: ChecklistItem[]
  expenses: Expense[]
  settlements: Settlement[]
  budgets: Budgets
  hiddenCosts: string[]
  comments: Comment[]
}

/** Shape of the gitignored `src/data/private.local.json`. */
export type PrivateRefs = Record<string, BookingDetail[]>

/**
 * Someone an admin has added who has not joined yet. They always join as
 * crew (ADR-0020). Real invites, by link or phone number, come with onboarding.
 */
export interface Invite {
  id: string
  name: string
  invitedBy: string
  invitedAt: string
  role: 'crew'
}
