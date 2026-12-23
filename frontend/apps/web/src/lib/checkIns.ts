/**
 * Check-ins and who gets told when you go quiet (DESIGN.md 6.6).
 *
 * You promise to tap "I'm OK" by a time. Miss it and Caravan reminds you
 * first, and only then emails your people. The whole gap is 15 minutes at
 * most: long enough that a slow queue or a tunnel does not panic anyone,
 * short enough to matter. Email only, and only to registered users.
 *
 * Plain functions with no React and no store, so the timeline is easy to test
 * and the backend can follow the same one (`caravan/domain/check_ins.py`).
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

/** You can say "I'm OK" from this long before. The server checks it too. */
export const EARLIEST_OK_HOURS = 3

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
      what: minutesAfter === 0 ? 'We email you a reminder' : 'We remind you again',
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

/** A check-in on your own trip. The time is the time in `zone`; `at` is that moment for everyone. */
export interface PlannedCheckIn extends CheckIn {
  version?: number
  createdAt: string
  date: string
  time: string
  zone: string
  /** When your people were told that you missed it, and how many. */
  toldAt?: string
  told: number
}

/** The one that matters now: one you missed, or else the next one to come. */
export function checkInNow(
  checkIns: readonly PlannedCheckIn[],
  now: number,
): PlannedCheckIn | null {
  const open = checkIns.filter((c) => !c.doneAt).sort((a, b) => a.at.localeCompare(b.at))
  // Someone may be looking for you, so the newest missed one comes before anything else.
  return open.findLast((c) => statusOf(c, now) === 'missed') ?? open[0] ?? null
}

export const canSayOk = (checkIn: CheckIn, now: number): boolean =>
  now >= Date.parse(checkIn.at) - EARLIEST_OK_HOURS * 3_600_000

/** Minutes that the clock in `zone` is ahead of UTC at this moment. */
function minutesAhead(at: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(at)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const there = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'))
  return Math.round((there - at) / 60_000)
}

/** The moment it is `time` on `date` in `zone`. JavaScript has no ready-made function for this. */
export function momentOf(date: string, time: string, zone: string): string {
  const asIfUtc = Date.parse(`${date}T${time}:00Z`)
  const first = asIfUtc - minutesAhead(asIfUtc, zone) * 60_000
  // On the day the clocks change, the first guess can be an hour off. Look again from there.
  return new Date(asIfUtc - minutesAhead(first, zone) * 60_000).toISOString()
}

export const deviceZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone
