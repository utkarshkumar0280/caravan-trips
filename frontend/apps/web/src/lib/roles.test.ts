import { describe, expect, it } from 'vitest'
import { canAddMembers, canMakeAdmin, initialRoles, isAdmin, makeAdmin, roleOf } from './roles'

const crew = ['utkarsh', 'ankit', 'aiiyan', 'pranay']

describe('crew roles (ADR-0020)', () => {
  it('makes the creator the only admin at the start', () => {
    const roles = initialRoles(crew, 'utkarsh')
    expect(roles).toEqual({ utkarsh: 'admin', ankit: 'crew', aiiyan: 'crew', pranay: 'crew' })
  })

  it('treats anyone unknown, or nobody signed in, as crew', () => {
    const roles = initialRoles(crew, 'utkarsh')
    expect(roleOf(roles, 'stranger')).toBe('crew')
    expect(isAdmin(roles, null)).toBe(false)
  })

  it('lets only an admin add people', () => {
    const roles = initialRoles(crew, 'utkarsh')
    expect(canAddMembers(roles, 'utkarsh')).toBe(true)
    expect(canAddMembers(roles, 'ankit')).toBe(false)
    expect(canAddMembers(roles, null)).toBe(false)
  })

  it('lets an admin make a crew member an admin', () => {
    const roles = makeAdmin(initialRoles(crew, 'utkarsh'), 'utkarsh', 'ankit')
    expect(roles.ankit).toBe('admin')
    // A trip can have several admins, and a new admin can promote too.
    const more = makeAdmin(roles, 'ankit', 'pranay')
    expect(more.pranay).toBe('admin')
  })

  it('stops crew from promoting anyone, themselves included', () => {
    const roles = initialRoles(crew, 'utkarsh')
    expect(canMakeAdmin(roles, 'ankit', 'pranay')).toBe(false)
    expect(canMakeAdmin(roles, 'ankit', 'ankit')).toBe(false)
    expect(makeAdmin(roles, 'ankit', 'ankit')).toBe(roles)
  })

  it('does nothing when the person is already an admin', () => {
    const roles = initialRoles(crew, 'utkarsh')
    expect(canMakeAdmin(roles, 'utkarsh', 'utkarsh')).toBe(false)
    expect(makeAdmin(roles, 'utkarsh', 'utkarsh')).toBe(roles)
  })
})
