import { CalendarCheck, Wallet } from 'lucide-react'
import { DayPlanList } from '../../components/plan/DayPlanList'
import { AlertsNotOnYet } from '../../components/solo/CheckInCard'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { Card, SectionHeader } from '../../components/ui/Card'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { daysUntil, formatFullDate, formatShortDate, toISODate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { spentOn } from '../../lib/soloMoney'
import type { SavedTrip } from '../../store/useTripsStore'
import { routes, soloPages } from '../../routes'
import { TripFrame } from '../trip/TripFrame'

/** Today on a real solo trip. Before it starts this is the first day, and after it the last. */
export function YourToday({ trip }: { trip: SavedTrip }) {
  const now = toISODate()
  const soon = daysUntil(trip.startDate)
  const over = now > trip.endDate
  const day = soon > 0 ? trip.startDate : over ? trip.endDate : now
  const [title, plan] =
    soon > 0
      ? [
          `${trip.destination} in ${soon} ${soon === 1 ? 'day' : 'days'}`,
          'The plan for your first day',
        ]
      : over
        ? [`${trip.destination}, done`, 'The plan for your last day']
        : [`Today in ${trip.destination}`, "Today's plan"]
  const budget = trip.style?.dailyBudget ?? 0

  return (
    <TripFrame
      trip={trip}
      title={title}
      lead={`${formatShortDate(trip.startDate)} to ${formatShortDate(trip.endDate)}, on your own`}
      first={<AlertsNotOnYet contacts={trip.contacts ?? []} />}
    >
      {(items) => {
        const paid = items.expenses.filter((e) => e.status === 'paid')
        const spent = spentOn(paid, day)
        return (
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <Card className="p-5">
              <SectionHeader
                title={plan}
                subtitle={formatFullDate(day)}
                icon={<CalendarCheck size={18} />}
                action={
                  <ButtonLink to={`${routes.tripPlan(trip.id)}?day=${day}`} size="sm">
                    Open the plan
                  </ButtonLink>
                }
              />
              <DayPlanList
                tripId={trip.id}
                date={day}
                plans={items.plans}
                tickets={items.bookings}
                waiting={items.waiting}
              />
            </Card>
            <Card className="p-5">
              <SectionHeader
                title={day === now ? 'Money today' : 'Money that day'}
                icon={<Wallet size={18} />}
                action={
                  <ButtonLink to={`${routes.trip(trip.id)}/${soloPages.money}`} size="sm">
                    Add a spend
                  </ButtonLink>
                }
              />
              <p className="font-display text-2xl font-bold">{formatMoney(spent)}</p>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                of {formatMoney(budget)} for the day
              </p>
              <ProgressBar value={spent} max={budget} tone="bonfire" className="mt-3" />
            </Card>
          </div>
        )
      }}
    </TripFrame>
  )
}
