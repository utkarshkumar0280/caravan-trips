import { describe, expect, it } from 'vitest'
import { canSayOk, checkInNow, momentOf, statusOf, type PlannedCheckIn } from './checkIns'

const checkIn = (id: string, at: string, doneAt?: string): PlannedCheckIn => ({
  id,
  at,
  doneAt,
  date: at.slice(0, 10),
  time: at.slice(11, 16),
  zone: 'UTC',
  label: id,
  told: 0,
  createdAt: '',
})
const NOW = Date.parse('2027-06-02T21:00:00Z')

describe('check-ins', () => {
  it('knows which moment a local time is', () => {
    expect(momentOf('2027-06-02', '21:00', 'Asia/Kolkata')).toBe('2027-06-02T15:30:00.000Z')
    expect(momentOf('2027-06-02', '21:00', 'Asia/Bangkok')).toBe('2027-06-02T14:00:00.000Z')
    expect(momentOf('2027-06-02', '00:15', 'Pacific/Auckland')).toBe('2027-06-01T12:15:00.000Z')
    // London moves its clocks on 28 March 2027, at 01:00.
    expect(momentOf('2027-03-28', '00:30', 'Europe/London')).toBe('2027-03-28T00:30:00.000Z')
    expect(momentOf('2027-03-28', '09:00', 'Europe/London')).toBe('2027-03-28T08:00:00.000Z')
  })

  it('puts one you missed before one that is still to come', () => {
    const missed = checkIn('missed', '2027-06-02T20:00:00Z')
    const next = checkIn('next', '2027-06-03T20:00:00Z')
    expect(checkInNow([next, missed], NOW)?.id).toBe('missed')
    expect(checkInNow([next, { ...missed, doneAt: 'x' }], NOW)?.id).toBe('next')
    expect(checkInNow([{ ...missed, doneAt: 'x' }], NOW)).toBeNull()
  })

  it('counts as missed only after the 15 minutes', () => {
    expect(statusOf(checkIn('a', '2027-06-02T20:46:00Z'), NOW)).toBe('due')
    expect(statusOf(checkIn('a', '2027-06-02T20:45:00Z'), NOW)).toBe('missed')
  })

  it('lets you say OK from three hours before, not at breakfast for tonight', () => {
    expect(canSayOk(checkIn('a', '2027-06-03T00:00:00Z'), NOW)).toBe(true)
    expect(canSayOk(checkIn('a', '2027-06-03T00:01:00Z'), NOW)).toBe(false)
  })
})
