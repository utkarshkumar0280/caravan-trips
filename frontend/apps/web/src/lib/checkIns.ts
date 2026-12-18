/**
 * Safety check-ins, explained simply:
 *
 * You promise to tap "I'm OK" by a time, say 1 PM. Until 1 PM the check-in is
 * "upcoming". From 1 PM you have a short grace period (15 minutes) where it
 * is "due": Caravan nudges YOU, nobody else. Only if the grace period ends with
 * no tap is it "missed", and then your trusted contacts are told where you
 * were meant to be.
 *
 * Why the grace period: a phone in a bag or no signal on a trek is normal.
 * Scaring your mother because you were on a bus would make people turn the
 * feature off, and then it protects nobody. Utkarsh decided (Dec 18) that
 * contacts should know as close to instantly as possible, 15 minutes at most.
 *
 * Alerts go by email only (no SMS or WhatsApp), and only to email addresses of
 * registered Caravan users (decided Dec 18).
 *
 * Plain functions with no React, so the backend can copy them later (the real
 * alerts must be sent by a server, because a phone that is lost or flat
 * cannot send anything).
 */

import type { CheckIn, TrustedContact } from '../types/solo'

export const GRACE_MINUTES = 15

export type CheckInStatus = 'done' | 'upcoming' | 'due' | 'missed'

const MINUTE = 60_000

export function checkInStatus(
  checkIn: CheckIn,
  now: Date,
  graceMinutes: number = GRACE_MINUTES,
): CheckInStatus {
  if (checkIn.doneAt) return 'done'
  const at = Date.parse(checkIn.at)
  const t = now.getTime()
  if (t < at) return 'upcoming'
  if (t <= at + graceMinutes * MINUTE) return 'due'
  return 'missed'
}

const byTime = (a: CheckIn, b: CheckIn) => Date.parse(a.at) - Date.parse(b.at)

/** The check-in to show on top: the earliest one that is due, else the next upcoming one. */
export function nextCheckIn(checkIns: readonly CheckIn[], now: Date): CheckIn | undefined {
  const open = [...checkIns].sort(byTime).filter((c) => {
    const status = checkInStatus(c, now)
    return status === 'due' || status === 'upcoming'
  })
  return open[0]
}

export function missedCheckIns(checkIns: readonly CheckIn[], now: Date): CheckIn[] {
  return [...checkIns].sort(byTime).filter((c) => checkInStatus(c, now) === 'missed')
}

/** Marks one check-in as done. Returns a new list; the old one is untouched. */
export function markDone(checkIns: readonly CheckIn[], id: string, now: Date): CheckIn[] {
  return checkIns.map((c) => (c.id === id && !c.doneAt ? { ...c, doneAt: now.toISOString() } : c))
}

export interface EscalationStep {
  at: string
  who: 'you' | 'contacts'
  text: string
}

/**
 * What happens if a check-in is missed, step by step. The screens show this
 * list so nobody is surprised by who gets told, and when.
 */
export function escalationSteps(
  checkIn: CheckIn,
  contacts: readonly TrustedContact[],
  graceMinutes: number = GRACE_MINUTES,
): EscalationStep[] {
  const at = Date.parse(checkIn.at)
  const second = new Date(at + (graceMinutes / 3) * MINUTE).toISOString()
  const end = new Date(at + graceMinutes * MINUTE).toISOString()
  const names = contacts.map((c) => c.name)
  const who = names.length === 0 ? 'nobody yet (add a contact)' : names.join(' and ')
  return [
    { at: checkIn.at, who: 'you', text: 'A reminder on your phone: tap "I\'m OK".' },
    { at: second, who: 'you', text: 'A louder second reminder.' },
    {
      at: end,
      who: 'contacts',
      text: `Caravan emails ${who} that you missed a check-in, with your plan for today and where you are staying.`,
    },
  ]
}
