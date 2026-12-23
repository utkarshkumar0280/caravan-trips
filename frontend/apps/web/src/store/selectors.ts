import { useMemo } from 'react'
import type { Booking, Comment, Day, Expense, Place, Settlement, Traveller } from '../types/trip'
import {
  netBalances,
  scopeOf,
  settleUp,
  sumByCategory,
  totalPaidBy,
  totalPerPerson,
  type Transfer,
} from '../lib/split'
import { trip, useTripStore } from './useTripStore'

export const travellerIds = trip.travellers.map((t) => t.id)
const travellerById = new Map(trip.travellers.map((t) => [t.id, t]))
const placeById = new Map(trip.places.map((p) => [p.id, p]))
const dayById = new Map(trip.days.map((d) => [d.id, d]))
const bookingById = new Map(trip.bookings.map((b) => [b.id, b]))

export function getTraveller(id: string): Traveller {
  return (
    travellerById.get(id) ?? {
      id,
      name: id,
      shortName: id,
      initials: id.slice(0, 2).toUpperCase(),
      from: '',
      color: '#64748b',
    }
  )
}

export const getPlace = (id?: string | null): Place | undefined =>
  id ? placeById.get(id) : undefined
export const getDay = (id?: string | null): Day | undefined => (id ? dayById.get(id) : undefined)
export const getBooking = (id?: string | null): Booking | undefined =>
  id ? bookingById.get(id) : undefined

/**
 * The signed-in traveller's id. Pages only render behind RequireSignIn, so
 * the empty-string fallback is never seen; it just keeps the types honest.
 */
export function useSignedInId(): string {
  return useTripStore((s) => s.currentUserId) ?? ''
}

export function useCurrentUser(): Traveller {
  return getTraveller(useSignedInId())
}

export interface LedgerView {
  net: Record<string, number>
  netWithPlanned: Record<string, number>
  transfers: Transfer[]
  paidBy: Record<string, number>
  perPerson: Record<string, { paid: number; planned: number; total: number }>
  byCategory: Record<string, { paid: number; planned: number }>
  totalPaid: number
  totalPlanned: number
}

/** All the sums for one trip's money. The demo and your own trips use the same ones. */
export function ledgerOf(
  ids: string[],
  expenses: Expense[],
  settlements: Settlement[],
): LedgerView {
  const net = netBalances(ids, expenses, settlements)
  const byCategory = sumByCategory(expenses)
  const totals = Object.values(byCategory).reduce(
    (acc, bucket) => ({ paid: acc.paid + bucket.paid, planned: acc.planned + bucket.planned }),
    { paid: 0, planned: 0 },
  )
  return {
    net,
    netWithPlanned: netBalances(ids, expenses, settlements, { includePlanned: true }),
    transfers: settleUp(net),
    paidBy: totalPaidBy(ids, expenses),
    perPerson: totalPerPerson(ids, expenses),
    byCategory,
    totalPaid: totals.paid,
    totalPlanned: totals.planned,
  }
}

export function useLedger(): LedgerView {
  const expenses = useTripStore((s) => s.expenses)
  const settlements = useTripStore((s) => s.settlements)
  return useMemo(() => ledgerOf(travellerIds, expenses, settlements), [expenses, settlements])
}

export function useExpenseScope(expense: Expense) {
  return scopeOf(expense, trip.trip.crewSize)
}

export function useComments(targetType: Comment['targetType'], targetId: string): Comment[] {
  const comments = useTripStore((s) => s.comments)
  return useMemo(
    () =>
      comments
        .filter((c) => c.targetType === targetType && c.targetId === targetId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [comments, targetType, targetId],
  )
}

export function useCommentCount(targetType: Comment['targetType'], targetId: string): number {
  return useTripStore(
    (s) => s.comments.filter((c) => c.targetType === targetType && c.targetId === targetId).length,
  )
}

/** Human label for what a comment is attached to, used in the crew feed. */
export function commentTargetLabel(comment: Comment): string {
  switch (comment.targetType) {
    case 'general':
      return 'Crew wall'
    case 'day': {
      const day = getDay(comment.targetId)
      return day ? `Day ${day.dayNumber}: ${day.title}` : 'A day'
    }
    case 'booking':
      return getBooking(comment.targetId)?.title ?? 'A booking'
    case 'expense':
      return 'An expense'
    case 'checklist':
      return 'A checklist item'
  }
}

export interface ChecklistProgress {
  done: number
  total: number
}

/** Counts a per-person item once per traveller so the bar reflects real work. */
export function useChecklistProgress(filter?: (itemId: string) => boolean): ChecklistProgress {
  const checks = useTripStore((s) => s.checks)
  return useMemo(() => {
    let done = 0
    let total = 0
    for (const item of trip.checklists) {
      if (filter && !filter(item.id)) continue
      if (item.perPerson) {
        for (const id of travellerIds) {
          total += 1
          if (checks[`${item.id}::${id}`]?.done) done += 1
        }
      } else {
        total += 1
        if (checks[item.id]?.done) done += 1
      }
    }
    return { done, total }
  }, [checks, filter])
}
