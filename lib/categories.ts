import type { ExpenseCategory } from '../types/trip'

export const CATEGORIES: { id: ExpenseCategory; label: string; color: string; emoji: string }[] = [
  { id: 'stay', label: 'Stay', color: '#246494', emoji: '🏔️' },
  { id: 'taxi', label: 'Taxi', color: '#f96412', emoji: '🚙' },
  { id: 'food', label: 'Food', color: '#059669', emoji: '🍜' },
  { id: 'fuel', label: 'Fuel', color: '#b45309', emoji: '⛽' },
  { id: 'activity', label: 'Activity', color: '#7c3aed', emoji: '🎿' },
  { id: 'travel', label: 'Travel', color: '#0891b2', emoji: '✈️' },
  { id: 'shopping', label: 'Shopping', color: '#db2777', emoji: '🛍️' },
  { id: 'misc', label: 'Misc', color: '#64748b', emoji: '📦' },
]

const byId = new Map(CATEGORIES.map((category) => [category.id, category]))

export function category(id: ExpenseCategory) {
  return byId.get(id) ?? CATEGORIES[CATEGORIES.length - 1]
}
