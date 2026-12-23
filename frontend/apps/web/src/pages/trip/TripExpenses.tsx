import { ExpensesView } from '../../components/expenses/ExpensesView'
import { TripMoneyBook, useMoneyBook } from '../../components/expenses/MoneyBook'
import { ChangesToLookAt } from '../../components/trip/ChangesToLookAt'
import { WaitingChanges } from '../../components/trip/WaitingChanges'
import { Card, SectionHeader } from '../../components/ui/Card'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { formatMoney } from '../../lib/money'
import { useTripItems } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import { TripShell } from './TripShell'

/** `/trips/:tripId/expenses`: the money of a real group trip, shared and never overwritten. */
export function TripExpenses({ trip }: { trip: SavedTrip }) {
  const money = useTripItems(trip.id)
  const nameOf = (id: string | undefined) =>
    trip.members?.find((m) => m.id === id)?.name.split(' ')[0] ?? 'Someone'

  return (
    <TripShell trip={trip}>
      <ChangesToLookAt money={money} nameOf={nameOf} />
      <WaitingChanges money={money} />
      {money.known ? (
        <TripMoneyBook trip={trip} money={money}>
          <ExpensesView beforeChart={<YourShare estimate={trip.agreement?.perPersonEstimate} />} />
        </TripMoneyBook>
      ) : (
        <p role="status" className="py-16 text-center text-sm text-slate-400">
          {money.offline
            ? 'This trip has not been opened on this device before, so its expenses need a connection.'
            : 'Loading...'}
        </p>
      )}
    </TripShell>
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
