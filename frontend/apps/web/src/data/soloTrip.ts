/**
 * The solo demo everyone can look around with no account: five days in
 * Rishikesh (DESIGN.md section 1). Money is in paise, like everywhere else
 * (ADR-0001).
 */

import type { CheckIn } from '../lib/checkIns'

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
  /** Real trips only: for the link you send them, and where alerts go once they said yes. */
  code?: string
  alertsGoTo?: string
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

/**
 * One way of getting from A to B, with what a fair price looks like. Knowing
 * the fair price before you land is the best defence against taxi scams.
 */
export interface TravelLeg {
  id: string
  date: string
  from: string
  to: string
  mode: 'train' | 'bus' | 'taxi' | 'auto' | 'walk' | 'flight'
  departs: string
  arrives: string
  /** Paise. A range, because nobody can promise one exact fare. */
  fairFareMin: number
  fairFareMax: number
  arrivalPlan: string[]
  watchOutFor?: string
}

export type SpendCategory = 'stay' | 'food' | 'transport' | 'activity' | 'other'

export interface SoloSpend {
  id: string
  date: string
  title: string
  category: SpendCategory
  /** Paise. */
  amount: number
  /**
   * Paise you paid only because you were alone: a room priced for two, a whole
   * taxi instead of a shared one. This is the "solo tax".
   */
  soloExtra?: number
}

/** A plan run by a hostel or a guide. Never by another traveller (Utkarsh, Dec 18). */
export interface HostedPlan {
  id: string
  date: string
  time: string
  title: string
  host: string
  spotsLeft: number
  where: string
  safetyNote: string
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

/** The taxi that Caravan suggests on the Today page. It joins the plan when you confirm. */
export const demoSharedTaxi: SoloPlanItem = {
  id: 'shared-taxi',
  at: '11:15',
  title: 'Shared taxi to Neer Garh',
  note: 'With two people from your hostel, so it is ₹120 instead of ₹420.',
  cost: 12000,
}

/**
 * The rest of the demo: its check-ins, rides, spends and hosted plans. Every fare
 * and price here is made up to show the screens. The demo pretends it is 8:30 in
 * the evening on day two, so a check-in is due.
 */
export const DEMO_TODAY = '2026-12-27'
export const DEMO_NOW = '2026-12-27T20:30:00+05:30'
export const DEMO_TONIGHT = 'night-27'

export const demoCheckIns: CheckIn[] = [
  {
    id: 'night-26',
    at: '2026-12-26T21:00:00+05:30',
    label: 'First night at the hostel',
    doneAt: '2026-12-26T20:42:00+05:30',
  },
  { id: DEMO_TONIGHT, at: '2026-12-27T21:00:00+05:30', label: 'Tonight' },
  { id: 'night-28', at: '2026-12-28T21:00:00+05:30', label: 'After rafting' },
  { id: 'night-29', at: '2026-12-29T21:00:00+05:30', label: 'Last night' },
]

export const demoSpends: SoloSpend[] = [
  { id: 's1', date: '2026-12-26', title: 'Train ticket', category: 'transport', amount: 85000 },
  {
    id: 's2',
    date: '2026-12-26',
    title: 'Taxi to Tapovan',
    category: 'transport',
    amount: 85000,
    soloExtra: 42500,
  },
  {
    id: 's3',
    date: '2026-12-26',
    title: 'Private room, night 1',
    category: 'stay',
    amount: 120000,
    soloExtra: 60000,
  },
  { id: 's4', date: '2026-12-27', title: 'Breakfast', category: 'food', amount: 28000 },
  { id: 's5', date: '2026-12-27', title: 'Hostel dinner', category: 'food', amount: 35000 },
]

export const demoLegs: TravelLeg[] = [
  {
    id: 'leg1',
    date: '2026-12-26',
    from: 'New Delhi',
    to: 'Haridwar',
    mode: 'train',
    departs: '06:45',
    arrives: '11:30',
    fairFareMin: 50000,
    fairFareMax: 120000,
    arrivalPlan: [
      'Keep your bag locked to the rack while you sleep',
      'Get down at Haridwar, not the stop before',
    ],
  },
  {
    id: 'leg2',
    date: '2026-12-26',
    from: 'Haridwar station',
    to: 'Tapovan, Rishikesh',
    mode: 'taxi',
    departs: '11:45',
    arrives: '12:45',
    fairFareMin: 70000,
    fairFareMax: 100000,
    arrivalPlan: [
      'Walk out of the main exit to the prepaid taxi booth',
      'Agree the fare before the bag goes in the boot',
    ],
    watchOutFor: 'Drivers saying your hostel is closed or full. Call the hostel yourself.',
  },
  {
    id: 'leg3',
    date: '2026-12-27',
    from: 'Tapovan',
    to: 'Neer Garh trailhead',
    mode: 'auto',
    departs: '11:00',
    arrives: '11:20',
    fairFareMin: 15000,
    fairFareMax: 25000,
    arrivalPlan: ['Ask the hostel desk if others are going, and share the auto'],
  },
  {
    id: 'leg4',
    date: '2026-12-30',
    from: 'Tapovan',
    to: 'Dehradun airport',
    mode: 'taxi',
    departs: '09:00',
    arrives: '10:15',
    fairFareMin: 100000,
    fairFareMax: 150000,
    arrivalPlan: ['Book the night before through the hostel desk'],
  },
]

export const demoPlans: HostedPlan[] = [
  {
    id: 'm1',
    date: '2026-12-28',
    time: '07:00',
    title: 'Beginner rafting group',
    host: 'Licensed rafting operator',
    spotsLeft: 2,
    where: 'Operator office, Tapovan',
    safetyNote: 'Licensed guide and life jackets. You pay the operator, not a person.',
  },
  {
    id: 'm2',
    date: '2026-12-28',
    time: '17:30',
    title: 'Evening aarti walk to the ghats',
    host: 'Your hostel',
    spotsLeft: 4,
    where: 'Hostel reception',
    safetyNote: 'Run by the hostel. Public place, back by 8 PM.',
  },
  {
    id: 'm3',
    date: '2026-12-29',
    time: '15:00',
    title: 'Shared taxi to the cafe street',
    host: 'Your hostel',
    spotsLeft: 2,
    where: 'Hostel reception',
    safetyNote: 'The hostel books the taxi and splits the fare.',
  },
  {
    id: 'm4',
    date: '2026-12-29',
    time: '19:00',
    title: 'Dinner at one long table',
    host: 'Your hostel',
    spotsLeft: 6,
    where: 'Hostel kitchen',
    safetyNote: 'For anyone eating alone. Leave whenever you like.',
  },
]
