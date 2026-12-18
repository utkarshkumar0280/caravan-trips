/**
 * Who can do what in a trip's crew (ADR-0020). It works like a WhatsApp group:
 *
 * 1. Whoever creates the trip is its first admin.
 * 2. Only an admin can add people. New people always join as crew.
 * 3. Only an admin can make a crew member an admin. A trip can have many
 *    admins, but only an admin can make another one.
 *
 * These are plain functions with no React and no store, so they are easy to
 * test and the backend can copy them line for line later.
 */

export type Role = 'admin' | 'crew'

/** Traveller id to their role. Anyone missing from the map counts as crew. */
export type Roles = Record<string, Role>

export const roleOf = (roles: Roles, id: string | null | undefined): Role =>
  id && roles[id] === 'admin' ? 'admin' : 'crew'

export const isAdmin = (roles: Roles, id: string | null | undefined): boolean =>
  roleOf(roles, id) === 'admin'

/** Rule 1: the creator starts as the only admin, everyone else as crew. */
export function initialRoles(memberIds: readonly string[], creatorId: string): Roles {
  const roles: Roles = {}
  for (const id of memberIds) roles[id] = id === creatorId ? 'admin' : 'crew'
  return roles
}

/** Rule 2: only an admin may add people. */
export const canAddMembers = (roles: Roles, actorId: string | null | undefined): boolean =>
  isAdmin(roles, actorId)

/** Rule 3: only an admin may promote, and only someone who is crew today. */
export function canMakeAdmin(
  roles: Roles,
  actorId: string | null | undefined,
  targetId: string,
): boolean {
  return isAdmin(roles, actorId) && actorId !== targetId && !isAdmin(roles, targetId)
}

/** Returns the new roles, or the same object if the rule says no. */
export function makeAdmin(roles: Roles, actorId: string | null | undefined, targetId: string): Roles {
  if (!canMakeAdmin(roles, actorId, targetId)) return roles
  return { ...roles, [targetId]: 'admin' }
}
