import { GitCompareArrows, TriangleAlert } from 'lucide-react'
import { formatShortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { dismissRefused, settleClash, type AnyChange, type Clash } from '../../store/useTripData'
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
              lines={linesOf(mine.do === 'remove' ? null : mine.item, nameOf)}
            />
            <Version title={`From ${who}`} lines={linesOf(theirs, nameOf)} />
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
  return change.kind === 'expenses'
    ? `“${change.item.desc}”`
    : `the payment from ${nameOf(change.item.from)} to ${nameOf(change.item.to)}`
}

/** The parts people argue about: how much, who paid, and between whom. */
function linesOf(item: Clash['theirs'], nameOf: NameOf): string[] {
  if (!item) return ['Deleted']
  if (!('desc' in item)) return [formatMoney(item.amount), formatShortDate(item.date)]
  const { split } = item
  const between =
    split.mode === 'equal'
      ? split.participants
      : Object.keys(split.mode === 'weighted' ? split.weights : split.shares)
  const how = split.mode === 'equal' ? '' : split.mode === 'weighted' ? ', by shares' : ', exact'
  return [
    `${item.desc}, ${formatMoney(item.amount)}`,
    `${nameOf(item.paidBy)} paid on ${formatShortDate(item.date)}${item.status === 'planned' ? ' (planned)' : ''}`,
    `Between ${between.map(nameOf).join(', ')}${how}`,
    ...(item.note ? [item.note] : []),
  ]
}
