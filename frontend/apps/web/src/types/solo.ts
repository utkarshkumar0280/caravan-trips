/**
 * The extra things a solo traveller needs (ADR-0021).
 *
 * A solo trip is still a normal trip (TripMeta with kind 'solo' and a crew of
 * one). Everything below is ADDED on top, and most of it is useful to groups
 * too: a group member who splits off for a day wants check-ins as well. So
 * these types never mention "solo" in their shape, only in their names.
 *
 * Money is integer paise, like the rest of the app. Times are full ISO strings
 * with an offset, so a check-in at 13:00 in Rishikesh means 13:00 IST.
 */

import type { TripKind } from './trip'

/** Someone who should know you are safe. Nothing is ever sent in the demo. */
export interface TrustedContact {
  id: string
  name: string
  relation: string
  /**
   * Alerts go by email only, and only to registered Caravan users (decided
   * Dec 18), so a contact is a person with an account. Made up in the demo.
   */
  email: string
  /** Can see your day plan and where you are staying. */
  seesPlan: boolean
}

/**
 * A promise to tap "I'm OK" by a certain time. If you miss it, Caravan reminds
 * you first and only then tells your contacts (see lib/checkIns.ts).
 */
export interface CheckIn {
  id: string
  at: string
  label: string
  doneAt?: string | null
}

export interface SoloDay {
  id: string
  date: string
  title: string
  stayName: string
  stayArea: string
  plan: { time: string; title: string; note?: string }[]
  /** Arrive before dark, solo-friendly cafe, and so on. */
  soloTip?: string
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
   * Paise you paid only because you were alone: a single room priced for two,
   * a whole taxi instead of a shared one. This is the "solo tax".
   */
  soloExtra?: number
}

/** A small, open plan that other travellers can join, like a walking tour. */
export interface MeetupIdea {
  id: string
  date: string
  time: string
  title: string
  host: string
  spotsLeft: number
  where: string
  /** Public place, run by a hostel or a guide, and so on. */
  safetyNote: string
}

export interface EmergencyCard {
  country: string
  emergencyNumber: string
  /** Your own details. Stored only on this device, never shared unless you choose. */
  insurer?: string
  policyHint?: string
  nearestHospitalHint: string
  stayAddressHint: string
}

export interface SoloTripData {
  kind: Extract<TripKind, 'solo'>
  name: string
  destination: string
  startDate: string
  endDate: string
  travellerId: string
  /** Paise per day. */
  dailyBudget: number
  contacts: TrustedContact[]
  checkIns: CheckIn[]
  days: SoloDay[]
  legs: TravelLeg[]
  spends: SoloSpend[]
  meetups: MeetupIdea[]
  emergency: EmergencyCard
}
