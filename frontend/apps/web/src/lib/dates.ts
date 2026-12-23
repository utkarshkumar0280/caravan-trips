const IST = 'Asia/Kolkata'

const dayMonth = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: IST })
const weekdayDayMonth = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: IST,
})
const fullDate = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: IST,
})
const timeOnly = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: IST,
})

export const formatDayMonth = (iso: string) => dayMonth.format(new Date(iso))
/** "Thu 24 Dec" - the form used everywhere a date appears next to a plan. */
export const formatShortDate = (iso: string) => weekdayDayMonth.format(new Date(iso))
export const formatFullDate = (iso: string) => fullDate.format(new Date(iso))
export const formatTime = (iso: string) => timeOnly.format(new Date(iso))

export function formatDateTime(iso: string): string {
  return `${formatShortDate(iso)}, ${formatTime(iso)}`
}

/** Whole days from now until `iso`. Negative once the date has passed. */
export function daysUntil(iso: string, from: Date = new Date()): number {
  const target = new Date(`${iso.slice(0, 10)}T00:00:00+05:30`).getTime()
  const today = new Date(`${toISODate(from)}T00:00:00+05:30`).getTime()
  return Math.round((target - today) / 86_400_000)
}

export function toISODate(date: Date = new Date()): string {
  // en-CA gives YYYY-MM-DD, and the IST timezone keeps "today" honest.
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(date)
}

export function relativeTime(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(iso).getTime()
  const minutes = Math.round(diffMs / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatShortDate(iso)
}

/** Every date from the first to the last, both included. */
export function datesBetween(first: string, last: string): string[] {
  const days: string[] = []
  for (let at = Date.parse(first); at <= Date.parse(last); at += 86_400_000)
    days.push(new Date(at).toISOString().slice(0, 10))
  return days
}

/** "2 Jun, 09:30 to 3 Jun, 06:00", with only the parts that are known. */
export function formatSpan(from: {
  date: string
  time?: string
  endDate?: string
  endTime?: string
}): string {
  const start = [formatShortDate(from.date), from.time].filter(Boolean).join(', ')
  const lastDay = from.endDate && from.endDate !== from.date ? formatShortDate(from.endDate) : ''
  const end = [lastDay, from.endTime].filter(Boolean).join(', ')
  return end ? `${start} to ${end}` : start
}
