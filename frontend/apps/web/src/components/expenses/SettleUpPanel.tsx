import { useState } from 'react'
import { ArrowRight, HandCoins, PartyPopper, Undo2 } from 'lucide-react'
import { formatMoney } from '../../lib/money'
import { formatShortDate, toISODate } from '../../lib/dates'
import { PersonAvatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Badge, Card, SectionHeader } from '../ui/Card'
import { useMoneyBook } from './MoneyBook'

/** Who owes whom, in the fewest transfers, and a way to tick them off. */
export function SettleUpPanel() {
  const { people, inTrip, person, ledger, settlements, waiting, pay, undoPayment } = useMoneyBook()
  // Someone who left still shows while there is money between you.
  const shown = people.filter((p) => inTrip.includes(p.id) || ledger.net[p.id])
  const [justPaid, setJustPaid] = useState<string | null>(null)

  return (
    <Card className="p-5">
      <SectionHeader
        icon={<HandCoins size={18} />}
        title="Settle up"
        subtitle="Planned amounts are left out. Nobody owes for an estimate."
      />

      {ledger.transfers.length === 0 ? (
        <div className="flex items-center gap-3 rounded-lg bg-emerald-50 p-4 dark:bg-emerald-950/40">
          <PartyPopper size={20} className="text-emerald-600" />
          <div>
            <p className="text-sm font-medium text-emerald-900 dark:text-emerald-100">
              Everyone is square
            </p>
            <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
              Nobody owes anybody anything.
            </p>
          </div>
        </div>
      ) : (
        <ul className="space-y-2">
          {ledger.transfers.map((transfer) => {
            const key = `${transfer.from}-${transfer.to}-${transfer.amount}`
            return (
              <li
                key={key}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-alpine-100 p-3 dark:border-slate-800"
              >
                <PersonAvatar person={person(transfer.from)} size="sm" />
                <span className="text-sm font-medium">{person(transfer.from).shortName}</span>
                <ArrowRight size={14} className="text-slate-400" />
                <PersonAvatar person={person(transfer.to)} size="sm" />
                <span className="text-sm font-medium">{person(transfer.to).shortName}</span>
                <span className="ml-auto font-semibold">{formatMoney(transfer.amount)}</span>
                <Button
                  size="sm"
                  variant={justPaid === key ? 'primary' : 'secondary'}
                  onClick={() => {
                    pay({
                      date: toISODate(),
                      from: transfer.from,
                      to: transfer.to,
                      amount: transfer.amount,
                      note: 'Settled in the app',
                    })
                    setJustPaid(key)
                  }}
                >
                  Mark as paid
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {shown.map((traveller) => {
          const net = ledger.net[traveller.id] ?? 0
          return (
            <div
              key={traveller.id}
              className="flex items-center gap-2.5 rounded-lg bg-alpine-50 px-3 py-2 dark:bg-slate-800"
            >
              <PersonAvatar person={traveller} size="sm" />
              <span className="text-sm">{traveller.shortName}</span>
              <span
                className={
                  net > 0
                    ? 'ml-auto text-sm font-semibold text-emerald-700 dark:text-emerald-400'
                    : net < 0
                      ? 'ml-auto text-sm font-semibold text-bonfire-700 dark:text-bonfire-400'
                      : 'ml-auto text-sm font-medium text-slate-500'
                }
              >
                {net > 0
                  ? `is owed ${formatMoney(net)}`
                  : net < 0
                    ? `owes ${formatMoney(-net)}`
                    : 'square'}
              </span>
            </div>
          )
        })}
      </div>

      {settlements.length ? (
        <div className="mt-5 border-t border-alpine-100 pt-4 dark:border-slate-800">
          <p className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Payments recorded
          </p>
          <ul className="space-y-1.5">
            {settlements.map((settlement) => (
              <li key={settlement.id} className="flex items-center gap-2 text-sm">
                <span className="text-slate-500 dark:text-slate-400">
                  {formatShortDate(settlement.date)}
                </span>
                <span>
                  {person(settlement.from).shortName} paid {person(settlement.to).shortName}
                </span>
                <span className="font-medium">{formatMoney(settlement.amount)}</span>
                {waiting.has(settlement.id) ? <Badge tone="amber">Waiting to send</Badge> : null}
                <button
                  type="button"
                  onClick={() => undoPayment(settlement)}
                  className="ml-auto inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-600"
                >
                  <Undo2 size={12} /> Undo
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  )
}
