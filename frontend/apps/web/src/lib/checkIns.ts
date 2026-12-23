/**
 * Check-ins and who gets told when you go quiet (DESIGN.md 6.6).
 *
 * You promise to tap "I'm OK" by a time. Miss it and Caravan reminds you
 * first, and only then emails your people. The whole gap is 15 minutes at
 * most: long enough that a slow queue or a tunnel does not panic anyone,
 * short enough to matter. Email only, and only to registered users.
 *
 * Plain functions with no React and no store, so the timeline is easy to test
 * and the backend can copy it when it starts sending real emails.
 */

/** Minutes between missing a check-in and your people being told. */
export const GRACE_MINUTES = 15

/** When you are reminded, before anyone else hears anything. */
export const REMINDER_MINUTES = [0, 5] as const

export type CheckInStatus = 'done' | 'upcoming' | 'due' | 'missed'

export interface CheckIn {
  id: string
  /** ISO instant with an offset. */
  at: string
  label: string
  doneAt?: string
}

/** How close to the deadline counts as "due now" rather than "later". */
const DUE_WINDOW_MINUTES = 60

export function statusOf(checkIn: CheckIn, now: number): CheckInStatus {
  if (checkIn.doneAt) return 'done'
  const due = Date.parse(checkIn.at)
  if (now >= due + GRACE_MINUTES * 60_000) return 'missed'
  if (now >= due - DUE_WINDOW_MINUTES * 60_000) return 'due'
  return 'upcoming'
}

/** The next check-in you still have to make, or none when you are all clear. */
export function nextCheckIn(checkIns: readonly CheckIn[], now: number): CheckIn | null {
  const open = checkIns
    .filter((c) => !c.doneAt && statusOf(c, now) !== 'missed')
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  return open[0] ?? null
}

export interface TimelineEntry {
  minutesAfter: number
  who: 'you' | 'your people'
  what: string
}

/**
 * "If you go quiet": exactly who hears what, and when. Every screen that sets
 * up a check-in shows this, so nobody is surprised by an email.
 */
export function whatHappensIfYouGoQuiet(contactNames: readonly string[]): TimelineEntry[] {
  const told = contactNames.length ? contactNames.join(' and ') : 'the people you choose'
  return [
    ...REMINDER_MINUTES.map((minutesAfter) => ({
      minutesAfter,
      who: 'you' as const,
      what: minutesAfter === 0 ? 'We remind you on your phone' : 'We remind you again',
    })),
    {
      minutesAfter: GRACE_MINUTES,
      who: 'your people' as const,
      what: `We email ${told}`,
    },
  ]
}

/** Minutes until a check-in is due; negative once it is late. */
export function minutesUntil(checkIn: CheckIn, now: number): number {
  return Math.round((Date.parse(checkIn.at) - now) / 60_000)
}
