import { trip, useTripStore } from '../../store/useTripStore'
import { getTraveller, travellerIds } from '../../store/selectors'
import type { Expense } from '../../types/trip'
import { category } from '../categories'
import { formatShortDate } from '../dates'
import { toSheetAmount } from '../money'
import {
  expenseShares,
  netBalances,
  participantsOf,
  scopeOf,
  settleUp,
  sumByCategory,
  totalPerPerson,
} from '../split'

/**
 * One snapshot of the trip, flattened into table rows. Both the PDF and the
 * Excel writer read from this so the two exports can never disagree.
 */
export interface Table {
  title: string
  head: string[]
  rows: (string | number)[][]
  /** Column indexes holding rupee amounts, for number formatting. */
  moneyColumns?: number[]
}

export interface Report {
  title: string
  subtitle: string
  generatedAt: string
  tables: Table[]
}

const scopeLabel = { common: 'Common', subgroup: 'Subgroup', personal: 'Personal' } as const

function names(ids: string[]): string {
  return ids.map((id) => getTraveller(id).shortName).join(', ')
}

function expenseRows(expenses: Expense[]): (string | number)[][] {
  return expenses
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((expense) => {
      const shares = expenseShares(expense)
      return [
        formatShortDate(expense.date),
        expense.desc + (expense.isEstimate ? ' (estimate)' : ''),
        category(expense.category).label,
        scopeLabel[scopeOf(expense, trip.trip.crewSize)],
        expense.status === 'paid' ? 'Paid' : 'Planned',
        getTraveller(expense.paidBy).shortName,
        names(participantsOf(expense.split)),
        toSheetAmount(expense.amount),
        ...travellerIds.map((id) => toSheetAmount(shares[id] ?? 0)),
      ]
    })
}

export function buildExpenseTables(): Table[] {
  const { expenses, settlements, budgets } = useTripStore.getState()
  const net = netBalances(travellerIds, expenses, settlements)
  const perPerson = totalPerPerson(travellerIds, expenses)
  const paidTotals = expenses
    .filter((e) => e.status === 'paid')
    .reduce<Record<string, number>>((acc, e) => {
      acc[e.paidBy] = (acc[e.paidBy] ?? 0) + e.amount
      return acc
    }, {})
  const byCategory = sumByCategory(expenses)
  const shortNames = travellerIds.map((id) => getTraveller(id).shortName)

  const tables: Table[] = [
    {
      title: 'Expenses',
      head: ['Date', 'What', 'Category', 'Scope', 'Status', 'Paid by', 'Split between', 'Amount', ...shortNames],
      rows: expenseRows(expenses),
      moneyColumns: [7, ...shortNames.map((_, i) => 8 + i)],
    },
    {
      title: 'By category',
      head: ['Category', 'Paid', 'Planned', 'Total'],
      rows: Object.entries(byCategory)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, bucket]) => [
          category(key as Expense['category']).label,
          toSheetAmount(bucket.paid),
          toSheetAmount(bucket.planned),
          toSheetAmount(bucket.paid + bucket.planned),
        ]),
      moneyColumns: [1, 2, 3],
    },
    {
      title: 'Per person',
      head: ['Traveller', 'Paid out', 'Their share (paid)', 'Their share (planned)', 'Trip cost', 'Budget', 'Net balance'],
      rows: travellerIds.map((id) => {
        const budget = budgets.perPerson[id]
        return [
          getTraveller(id).name,
          toSheetAmount(paidTotals[id] ?? 0),
          toSheetAmount(perPerson[id].paid),
          toSheetAmount(perPerson[id].planned),
          toSheetAmount(perPerson[id].total),
          budget == null ? 'not set' : toSheetAmount(budget),
          toSheetAmount(net[id]),
        ]
      }),
      moneyColumns: [1, 2, 3, 4, 6],
    },
    {
      title: 'Settle up',
      head: ['Who pays', 'Who receives', 'Amount'],
      rows: settleUp(net).map((transfer) => [
        getTraveller(transfer.from).name,
        getTraveller(transfer.to).name,
        toSheetAmount(transfer.amount),
      ]),
      moneyColumns: [2],
    },
  ]

  if (settlements.length) {
    tables.push({
      title: 'Payments already made',
      head: ['Date', 'From', 'To', 'Amount', 'Note'],
      rows: settlements.map((settlement) => [
        formatShortDate(settlement.date),
        getTraveller(settlement.from).name,
        getTraveller(settlement.to).name,
        toSheetAmount(settlement.amount),
        settlement.note ?? '',
      ]),
      moneyColumns: [3],
    })
  }

  if (tables[3].rows.length === 0) {
    tables[3].rows = [['Everyone is settled up', '', 0]]
  }

  return tables
}

export function buildItineraryTables(): Table[] {
  const rows = trip.days.map((day) => {
    const plan = [...day.morning, ...day.afternoon, ...day.evening]
      .map((a) => `${a.time ? `${a.time} ` : ''}${a.title}`)
      .join('\n')
    return [
      `Day ${day.dayNumber}`,
      `${day.weekday}, ${formatShortDate(day.date)}`,
      day.title,
      plan,
      day.transport.map((t) => `${t.from} to ${t.to} (${t.duration})`).join('\n'),
      day.stay ? `${day.stay.name} - ${day.stay.status}` : '',
      day.insiderTip,
      day.planB,
    ]
  })

  return [
    {
      title: 'Itinerary',
      head: ['Day', 'Date', 'Title', 'Plan', 'Transport', 'Stay', 'Insider tip', 'Plan B'],
      rows,
    },
    {
      title: 'Bookings',
      head: ['Type', 'What', 'Status', 'When', 'Who', 'Amount', 'Paid by'],
      rows: trip.bookings.map((booking) => [
        booking.type,
        booking.title,
        booking.status === 'booked' ? 'Booked' : 'To book',
        formatShortDate(booking.start),
        names(booking.travellerIds),
        booking.amount == null ? 'not known' : toSheetAmount(booking.amount),
        booking.paidById ? getTraveller(booking.paidById).shortName : '',
      ]),
      moneyColumns: [5],
    },
  ]
}

export function buildChecklistTable(): Table {
  const { checks } = useTripStore.getState()
  const rows: (string | number)[][] = []

  for (const item of trip.checklists) {
    const where = item.dayId
      ? `Day ${trip.days.find((d) => d.id === item.dayId)?.dayNumber ?? ''}`
      : item.group
    if (item.perPerson) {
      const done = travellerIds.filter((id) => checks[`${item.id}::${id}`]?.done)
      rows.push([
        where,
        item.text,
        'Per person',
        item.assigneeId ? getTraveller(item.assigneeId).shortName : '',
        done.length ? `${names(done)} (${done.length}/${travellerIds.length})` : 'nobody yet',
      ])
    } else {
      const state = checks[item.id]
      rows.push([
        where,
        item.text,
        'Shared',
        item.assigneeId ? getTraveller(item.assigneeId).shortName : '',
        state?.done ? `done by ${getTraveller(state.by).shortName}` : 'not done',
      ])
    }
  }

  return { title: 'Checklists', head: ['Group', 'Item', 'Type', 'Assigned', 'Status'], rows }
}

export function buildCommentsTable(): Table {
  const { comments } = useTripStore.getState()
  return {
    title: 'Comments',
    head: ['When', 'Who', 'About', 'Comment'],
    rows: comments
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((comment) => {
        const about =
          comment.targetType === 'day'
            ? `Day ${trip.days.find((d) => d.id === comment.targetId)?.dayNumber ?? ''}`
            : comment.targetType === 'booking'
              ? (trip.bookings.find((b) => b.id === comment.targetId)?.title ?? 'Booking')
              : comment.targetType === 'general'
                ? 'Crew wall'
                : comment.targetType
        return [
          formatShortDate(comment.createdAt),
          getTraveller(comment.authorId).name,
          about,
          comment.text,
        ]
      }),
  }
}

export type ReportScope = 'expenses' | 'itinerary' | 'everything'

export function buildReport(scope: ReportScope): Report {
  const tables: Table[] = []
  if (scope === 'expenses' || scope === 'everything') tables.push(...buildExpenseTables())
  if (scope === 'itinerary' || scope === 'everything') tables.push(...buildItineraryTables())
  if (scope === 'everything') tables.push(buildChecklistTable())
  tables.push(buildCommentsTable())

  const titles: Record<ReportScope, string> = {
    expenses: 'Expense report',
    itinerary: 'Itinerary',
    everything: 'Full trip pack',
  }

  return {
    title: `${trip.trip.name} - ${titles[scope]}`,
    subtitle: `${formatShortDate(trip.trip.startDate)} to ${formatShortDate(trip.trip.endDate)} 2026 · ${names(travellerIds)}`,
    generatedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
    tables: tables.filter((table) => table.rows.length > 0),
  }
}

export function reportFileName(scope: ReportScope, extension: string): string {
  const stamp = new Date().toISOString().slice(0, 10)
  return `the-himalayan-${scope}-${stamp}.${extension}`
}
