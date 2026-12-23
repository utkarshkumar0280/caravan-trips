import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { allocate, settleUp } from './split'
import { convertMinor } from './fx'
import {
  canAddBack,
  canAddMembers,
  canChangeExpense,
  canMakeAdmin,
  canRemoveAdmin,
  canRemoveMember,
  type Roles,
} from './roles'

/**
 * The same JSON files are read by the Python tests in backend/tests/domain. If either
 * side changes the maths, one of the two test suites goes red.
 */
function load<T>(name: string): { cases: T[] } {
  const dir = process.env.TEST_VECTORS_DIR
  if (!dir) throw new Error('TEST_VECTORS_DIR is set in vitest.config.ts')
  return JSON.parse(readFileSync(join(dir, name), 'utf8')) as { cases: T[] }
}

interface AllocationCase {
  name: string
  totalMinor: number
  weights: Record<string, number>
  expectedShares: Record<string, number>
}

interface SettleUpCase {
  name: string
  net: Record<string, number>
  expectedTransfers: { from: string; to: string; amountMinor: number }[]
}

interface FxCase {
  name: string
  amountMinor: number
  from: string
  to: string
  rate: string
  expectedMinor: number
}

interface RolesCase {
  name: string
  roles: Roles
  removed: string[]
  actor: string | null
  target: string
  can: Record<string, boolean>
}

describe('golden vectors shared with the Python engine', () => {
  it.each(load<AllocationCase>('allocation.json').cases)('allocation: $name', (c) => {
    expect(allocate(c.totalMinor, c.weights)).toEqual(c.expectedShares)
  })

  it.each(load<SettleUpCase>('settle-up.json').cases)('settle-up: $name', (c) => {
    const transfers = settleUp(c.net).map((t) => ({
      from: t.from,
      to: t.to,
      amountMinor: t.amount,
    }))
    expect(transfers).toEqual(c.expectedTransfers)
  })

  it.each(load<FxCase>('fx-conversion.json').cases)('fx: $name', (c) => {
    expect(convertMinor(c.amountMinor, c.from, c.to, c.rate)).toBe(c.expectedMinor)
  })

  it.each(load<RolesCase>('roles.json').cases)('crew roles: $name', (c) => {
    const answers: Record<string, boolean> = {
      addMembers: canAddMembers(c.roles, c.actor),
      makeAdmin: canMakeAdmin(c.roles, c.actor, c.target),
      removeAdmin: canRemoveAdmin(c.roles, c.actor, c.target),
      removeMember: canRemoveMember(c.roles, c.removed, c.actor, c.target),
      changeTheirExpense: canChangeExpense(c.roles, c.actor, c.target),
      addBack: canAddBack(c.roles, c.removed, c.actor, c.target),
    }
    for (const [question, expected] of Object.entries(c.can)) {
      expect(answers[question], question).toBe(expected)
    }
  })
})
