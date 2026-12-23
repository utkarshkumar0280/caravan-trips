import { ExpensesView } from '../../components/expenses/ExpensesView'
import { useMoneyBook } from '../../components/expenses/MoneyBook'
import { Card, SectionHeader } from '../../components/ui/Card'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { formatMoney } from '../../lib/money'
import type { SavedTrip } from '../../store/useTripsStore'
import { TripFrame } from './TripFrame'

/** `/trips/:tripId/expenses`: the money of a real group trip, shared and never overwritten. */
export function TripExpenses({ trip }: { trip: SavedTrip }) {
  return (
    <TripFrame trip={trip}>
      {() => (
        <ExpensesView beforeChart={<YourShare estimate={trip.agreement?.perPersonEstimate} />} />
      )}
    </TripFrame>
  )
}

/** What the trip costs you, next to the rough figure in the money agreement. */
function YourShare({ estimate }: { estimate: number | null | undefined }) {
  const { ledger, me } = useMoneyBook()
  const share = ledger.perPerson[me] ?? { paid: 0, planned: 0, total: 0 }

  return (
    <Card className="p-5">
      <SectionHeader title="Your share" subtitle="Your part of everything, whoever paid for it." />
      <p className="font-display text-2xl font-bold">{formatMoney(share.total)}</p>
      <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
        {formatMoney(share.paid)} spent, {formatMoney(share.planned)} planned
        {estimate ? `. The agreement says about ${formatMoney(estimate)} each.` : '.'}
      </p>
      {estimate ? (
        <ProgressBar
          className="mt-3"
          value={share.paid}
          secondary={share.planned}
          max={estimate}
          tone={share.total > estimate ? 'bonfire' : 'alpine'}
        />
      ) : null}
    </Card>
  )
}
