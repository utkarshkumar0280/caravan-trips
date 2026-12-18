import { describe, expect, it } from 'vitest'
import { checkInStatus, escalationSteps, markDone, missedCheckIns, nextCheckIn } from './checkIns'
import type { CheckIn, TrustedContact } from '../types/solo'

const at = (time: string) => `2026-12-27T${time}:00+05:30`
const noon: CheckIn = { id: 'noon', at: at('13:00'), label: 'After lunch' }
const night: CheckIn = { id: 'night', at: at('21:00'), label: 'Back at the stay' }

describe('checkInStatus', () => {
  it('is upcoming before the time, due inside the 15 minute grace, then missed', () => {
    expect(checkInStatus(noon, new Date(at('12:59')))).toBe('upcoming')
    expect(checkInStatus(noon, new Date(at('13:00')))).toBe('due')
    expect(checkInStatus(noon, new Date(at('13:15')))).toBe('due')
    expect(checkInStatus(noon, new Date(at('13:16')))).toBe('missed')
  })

  it('is done once you tap, even after the grace', () => {
    expect(checkInStatus({ ...noon, doneAt: at('14:00') }, new Date(at('15:00')))).toBe('done')
  })
})

describe('next and missed', () => {
  it('shows the earliest open check-in first, and lists missed ones apart', () => {
    expect(nextCheckIn([night, noon], new Date(at('13:10')))?.id).toBe('noon')
    expect(nextCheckIn([night, noon], new Date(at('13:45')))?.id).toBe('night')
    expect(missedCheckIns([night, noon], new Date(at('13:45'))).map((c) => c.id)).toEqual(['noon'])
  })

  it('marks one done without touching the old list', () => {
    const list = [noon, night]
    const next = markDone(list, 'noon', new Date(at('13:05')))
    expect(next[0].doneAt).toBeTruthy()
    expect(list[0].doneAt).toBeUndefined()
    expect(next[1]).toBe(night)
  })
})

describe('escalationSteps', () => {
  const mom: TrustedContact = { id: 'c1', name: 'Mom', relation: 'Mother', email: 'mom@example.com', seesPlan: true }

  it('reminds you twice before anyone else is told', () => {
    const steps = escalationSteps(noon, [mom])
    expect(steps.map((s) => s.who)).toEqual(['you', 'you', 'contacts'])
    expect(Date.parse(steps[2].at) - Date.parse(noon.at)).toBe(15 * 60_000)
    expect(steps[2].text).toContain('Caravan emails Mom')
  })

  it('says so when there is nobody to tell', () => {
    expect(escalationSteps(noon, [])[2].text).toContain('nobody yet')
  })
})
