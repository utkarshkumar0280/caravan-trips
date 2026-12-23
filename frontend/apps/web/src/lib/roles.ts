/**
 * Who can do what in a trip's crew (ADR-0020). It works like a WhatsApp group:
 *
 * 1. Whoever creates the trip is its first admin.
 * 2. Only an admin can add people. New people always join as crew.
 * 3. Only an admin can make a crew member an admin. A trip can have many
 *    admins, but only an admin can make another one.
 * 4. An admin can do everything the app lets a trip member do, including
 *    removing people and taking admin away from someone (Utkarsh, Dec 18).
 *    "Admin" means admin of this trip, never of the whole app.
 * 5. A trip always keeps at least one admin. The last admin cannot lose
 *    admin, and nobody can remove themselves here (leaving comes later).
 * 6. Anyone can add an expense. Only whoever added it, or an admin, can
 *    change or delete it (Utkarsh, Dec 23).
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
export function makeAdmin(
  roles: Roles,
  actorId: string | null | undefined,
  targetId: string,
): Roles {
  if (!canMakeAdmin(roles, actorId, targetId)) return roles
  return { ...roles, [targetId]: 'admin' }
}

/**
 * Rule 6: only whoever added a shared expense, or an admin, may change or delete it
 * (Utkarsh, Dec 23). Anyone may add one.
 */
export const canChangeExpense = (
  roles: Roles,
  actorId: string | null | undefined,
  addedBy: string | undefined,
): boolean => Boolean(actorId) && (actorId === addedBy || isAdmin(roles, actorId))

/** How many admins the trip has right now. */
export const adminCount = (roles: Roles): number =>
  Object.values(roles).filter((role) => role === 'admin').length

/**
 * Rule 4 and 5: an admin may take admin away from any admin, themselves
 * included ("step down"), as long as another admin is left afterwards.
 * The trip creator gets no special protection, just like WhatsApp.
 */
export function canRemoveAdmin(
  roles: Roles,
  actorId: string | null | undefined,
  targetId: string,
): boolean {
  return isAdmin(roles, actorId) && isAdmin(roles, targetId) && adminCount(roles) > 1
}

export function removeAdmin(
  roles: Roles,
  actorId: string | null | undefined,
  targetId: string,
): Roles {
  if (!canRemoveAdmin(roles, actorId, targetId)) return roles
  return { ...roles, [targetId]: 'crew' }
}

/**
 * Rule 4 and 5: an admin may remove anyone else who is still in the trip,
 * another admin included. The actor is an admin and stays, so the trip can
 * never end up with no admin this way. Removing yourself is not offered.
 */
export function canRemoveMember(
  roles: Roles,
  removed: readonly string[],
  actorId: string | null | undefined,
  targetId: string,
): boolean {
  return isAdmin(roles, actorId) && actorId !== targetId && !removed.includes(targetId)
}

/** Removed people lose admin too, so they come back as crew if added back. */
export function removeMember(
  roles: Roles,
  removed: readonly string[],
  actorId: string | null | undefined,
  targetId: string,
): { roles: Roles; removed: string[] } | null {
  if (!canRemoveMember(roles, removed, actorId, targetId)) return null
  return { roles: { ...roles, [targetId]: 'crew' }, removed: [...removed, targetId] }
}

/** Only an admin may bring a removed person back. They return as crew. */
export function canAddBack(
  roles: Roles,
  removed: readonly string[],
  actorId: string | null | undefined,
  targetId: string,
): boolean {
  return isAdmin(roles, actorId) && removed.includes(targetId)
}
