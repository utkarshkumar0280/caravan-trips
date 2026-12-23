/**
 * The solo demo everyone can look around with no account: five days in
 * Rishikesh (DESIGN.md section 1). Money is in paise, like everywhere else
 * (ADR-0001).
 */

export type Pace = 'slow' | 'balanced' | 'packed'
export type Sleep = 'dorm' | 'private' | 'hotel'
export type Company = 'meet' | 'alone'
export type CheckInWhen = 'morning' | 'night'

export interface TrustedContact {
  id: string
  name: string
  relation: string
  email: string
  /** Whether they see the plan, or only get told when you go quiet. */
  seesPlan: boolean
}

export interface SoloStyle {
  pace: Pace
  sleep: Sleep
  company: Company
  /** Paise per day. */
  dailyBudget: number
}

export interface SoloPlanItem {
  id: string
  at: string
  title: string
  note?: string
  /** Paise, when the item costs something. */
  cost?: number
}

export interface SoloTrip {
  destination: string
  country: string
  startDate: string
  endDate: string
  currency: string
  style: SoloStyle
  contacts: TrustedContact[]
  checkIn: CheckInWhen
  emergencyNumber: string
  stay: string
  today: SoloPlanItem[]
}

export const PACE_LABELS: Record<Pace, string> = {
  slow: 'Slow: one thing a day',
  balanced: 'Balanced: a couple of things',
  packed: 'Packed: see as much as I can',
}

export const SLEEP_LABELS: Record<Sleep, string> = {
  dorm: 'A hostel dorm',
  private: 'A private room in a hostel',
  hotel: 'A hotel room',
}

export const COMPANY_LABELS: Record<Company, string> = {
  meet: 'Happy to meet people',
  alone: 'Mostly on my own',
}

export const CHECK_IN_LABELS: Record<CheckInWhen, string> = {
  morning: 'In the morning',
  night: 'At night',
}

export const soloDemo: SoloTrip = {
  destination: 'Rishikesh',
  country: 'India',
  startDate: '2026-12-26',
  endDate: '2026-12-30',
  currency: 'INR',
  style: { pace: 'balanced', sleep: 'private', company: 'meet', dailyBudget: 180000 },
  checkIn: 'night',
  emergencyNumber: '112',
  stay: 'Zostel Rishikesh, Tapovan',
  contacts: [
    { id: 'mum', name: 'Mum', relation: 'Family', email: 'mum@example.com', seesPlan: true },
    { id: 'ankit', name: 'Ankit', relation: 'Friend', email: 'ankit@example.com', seesPlan: false },
  ],
  today: [
    {
      id: 'morning-ganga',
      at: '07:30',
      title: 'Ganga Aarti at Triveni Ghat',
      note: 'Quiet before the crowds. Ten minutes on foot from the hostel.',
    },
    {
      id: 'breakfast',
      at: '09:00',
      title: 'Breakfast at the Beatles Cafe',
      note: 'River view, slow service, worth it.',
      cost: 28000,
    },
    {
      id: 'walk',
      at: '11:30',
      title: 'Walk to Neer Garh waterfall',
      note: 'About an hour each way. Take water; the last stretch is steep.',
    },
    {
      id: 'dinner',
      at: '19:30',
      title: 'Communal dinner at the hostel',
      note: 'Run by the hostel, so you will not be eating alone.',
      cost: 35000,
    },
  ],
}
