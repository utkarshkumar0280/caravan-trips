/** Money helpers. Every amount in the app is an integer count of paise. */

export const PAISE = 100

export function rupeesToPaise(rupees: number | string): number {
  const value = typeof rupees === 'string' ? Number(rupees) : rupees
  if (!Number.isFinite(value)) return 0
  return Math.round(value * PAISE)
}

export function paiseToRupees(paise: number): number {
  return paise / PAISE
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const inrPrecise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Rounds to whole rupees unless there are paise worth showing. */
export function formatMoney(paise: number): string {
  return paise % PAISE === 0 ? inr.format(paise / PAISE) : inrPrecise.format(paise / PAISE)
}

/** Compact form for dense cards: ₹1.2L, ₹42k, ₹850. */
export function formatMoneyShort(paise: number): string {
  const rupees = Math.round(paise / PAISE)
  const abs = Math.abs(rupees)
  const sign = rupees < 0 ? '-' : ''
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(abs >= 1000000 ? 0 : 1)}L`
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`
  return `${sign}₹${abs}`
}

/** Plain number for spreadsheet cells, in rupees. */
export function toSheetAmount(paise: number): number {
  return Math.round(paise) / PAISE
}
