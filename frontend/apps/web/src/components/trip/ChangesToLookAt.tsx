import { GitCompareArrows, TriangleAlert } from 'lucide-react'
import { formatShortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import {
  dismissRefused,
  settleClash,
  type AnyChange,
  type Clash,
  type Kind,
  type TripItems,
} from '../../store/useTripData'
import type { TripMoney } from '../expenses/MoneyBook'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

/**
 * Changes that need a person (ADR-0025). A machine could pick a winner, but then
 * somebody's dinner quietly changes price. So we show both, and you choose.
 */
type NameOf = (memberId: string | undefined) => string

export function ChangesToLookAt({ money, nameOf }: { money: TripMoney; nameOf: NameOf }) {
  const { clashes, refused } = money
  if (clashes.length + refused.length === 0) return null

  return (
    <div className="space-y-3">
      {clashes.map((clash) => (
        <ClashCard key={clash.mine.key} clash={clash} nameOf={nameOf} />
      ))}
      {refused.map(({ change, why }) => (
        <Card
          key={change.key}
          role="alert"
          className="flex flex-wrap items-start gap-3 border-red-200 p-4 dark:border-red-900"
        >
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">We could not save {describe(change, nameOf)}</p>
            <p className="mt-0.5 text-slate-600 dark:text-slate-300">{why}</p>
          </div>
          <Button size="sm" onClick={() => dismissRefused(change.key)}>
            OK
          </Button>
        </Card>
      ))}
    </div>
  )
}

function ClashCard({ clash, nameOf }: { clash: Clash; nameOf: NameOf }) {
  const { mine, theirs } = clash
  const who = nameOf(clash.theirName)
  const title = theirs
    ? `${who} changed ${describe(mine, nameOf)} too`
    : `${who} deleted ${describe(mine, nameOf)}`

  return (
    <Card role="alert" className="border-amber-300 p-4 dark:border-amber-800">
      <div className="flex items-start gap-3">
        <GitCompareArrows size={18} className="mt-0.5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{title}</p>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            You both worked on it at the same time. Which one is right?
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Version
              title="Yours"
              lines={linesOf(mine.kind, mine.do === 'remove' ? null : mine.item, nameOf)}
            />
            <Version title={`From ${who}`} lines={linesOf(mine.kind, theirs, nameOf)} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={() => settleClash(clash, 'mine')}>
              Keep mine
            </Button>
            <Button size="sm" onClick={() => settleClash(clash, 'theirs')}>
              Keep the other one
            </Button>
          </div>
        </div>
      </div>
    </Card>
  )
}

function Version({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="rounded-lg bg-alpine-50 p-3 text-sm dark:bg-slate-800">
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{title}</p>
      {lines.map((line, i) => (
        <p key={i} className={i === 0 ? 'mt-1 font-medium' : 'text-slate-600 dark:text-slate-300'}>
          {line}
        </p>
      ))}
    </div>
  )
}

function describe(change: AnyChange, nameOf: NameOf): string {
  switch (change.kind) {
    case 'expenses':
      return `“${change.item.desc}”`
    case 'settlements':
      return `the payment from ${nameOf(change.item.from)} to ${nameOf(change.item.to)}`
    case 'plans':
    case 'bookings':
      return `“${change.item.title}”`
    case 'checklist':
      return `“${change.item.text}”`
    case 'comments':
      return 'your comment'
    case 'checkIns':
      return `your check-in “${change.item.label}”`
  }
}

/** The parts people argue about, a line each. */
function linesOf(kind: Kind, item: Clash['theirs'], nameOf: NameOf): string[] {
  if (!item) return ['Deleted']
  const lines = LINES[kind] as (item: never, nameOf: NameOf) => (string | undefined)[]
  return lines(item as never, nameOf).filter((line) => line !== undefined)
}

const LINES: {
  [K in Kind]: (item: TripItems[K], nameOf: NameOf) => (string | undefined)[]
} = {
  expenses: (e, nameOf) => {
    const { split } = e
    const between =
      split.mode === 'equal'
        ? split.participants
        : Object.keys(split.mode === 'weighted' ? split.weights : split.shares)
    const how = split.mode === 'equal' ? '' : split.mode === 'weighted' ? ', by shares' : ', exact'
    return [
      `${e.desc}, ${formatMoney(e.amount)}`,
      `${nameOf(e.paidBy)} paid on ${formatShortDate(e.date)}${e.status === 'planned' ? ' (planned)' : ''}`,
      `Between ${between.map(nameOf).join(', ')}${how}`,
      e.note,
    ]
  },
  settlements: (s) => [formatMoney(s.amount), formatShortDate(s.date)],
  plans: (p) => [
    p.title,
    `${formatShortDate(p.date)}${p.time ? ` at ${p.time}` : ''}`,
    p.place,
    p.note,
  ],
  bookings: (b, nameOf) => [
    `${b.title}, ${b.booked ? 'booked' : 'still to book'}`,
    `${formatShortDate(b.date)}${b.time ? ` at ${b.time}` : ''}`,
    `For ${b.who.map(nameOf).join(', ')}`,
    b.address,
    b.note,
  ],
  checklist: (c, nameOf) => [
    c.text,
    c.perPerson
      ? 'Everyone ticks their own'
      : c.assignee
        ? `${nameOf(c.assignee)}'s job`
        : undefined,
    c.due ? `By ${formatShortDate(c.due)}` : undefined,
    c.detail,
  ],
  checkIns: (c) => [c.label, `${formatShortDate(c.date)} at ${c.time}`],
  comments: (c) => [c.text],
}
