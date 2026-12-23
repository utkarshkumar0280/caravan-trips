/**
 * What is planned on your own trips (ADR-0026). The demo's days in `trip.ts` are
 * richer, because somebody wrote them by hand. These are the shapes people fill in.
 *
 * Times are plain "HH:MM" where the trip is. A bus at 7:05 is at 7:05 for everyone.
 */
interface Tracked {
  id: string
  version?: number
  createdBy?: string
  createdAt: string
  changedBy?: string
}

export type PlanKind = 'activity' | 'food' | 'travel' | 'rest'

export interface Plan extends Tracked {
  date: string
  time?: string
  kind: PlanKind
  title: string
  place?: string
  note?: string
}

export type TicketType = 'flight' | 'train' | 'bus' | 'taxi' | 'stay' | 'activity'

/** A ticket or a bed. What it costs belongs in the expenses, so it is written down once. */
export interface Ticket extends Tracked {
  type: TicketType
  title: string
  booked: boolean
  date: string
  time?: string
  endDate?: string
  endTime?: string
  /** For something still to book: the day it should be done by. */
  bookBy?: string
  who: string[]
  provider?: string
  address?: string
  note?: string
}

export type CheckGroup = 'before' | 'packing' | 'documents' | 'on-the-trip'

export interface Check extends Tracked {
  group: CheckGroup
  text: string
  detail?: string
  /** Everybody ticks their own. Otherwise one tick does it for all. */
  perPerson: boolean
  assignee?: string
  due?: string
  /** Member id to when they ticked it. */
  ticks: Record<string, string>
}
