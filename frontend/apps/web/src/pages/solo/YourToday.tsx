import { CalendarCheck, Wallet } from 'lucide-react'
import { DayPlanList } from '../../components/plan/DayPlanList'
import { CheckInNow } from '../../components/safety/CheckInNow'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { Card, SectionHeader } from '../../components/ui/Card'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { daysUntil, formatFullDate, formatShortDate, toISODate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { spentOn } from '../../lib/soloMoney'
import type { SavedTrip } from '../../store/useTripsStore'
import { routes, soloPages } from '../../routes'
import { TripFrame, type TripItemsNow } from '../trip/TripFrame'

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
    >
      {(items) => {
        const paid = items.expenses.filter((e) => e.status === 'paid')
        const spent = spentOn(paid, day)
        return (
          <>
            <CheckIns trip={trip} items={items} />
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
          </>
        )
      }}
    </TripFrame>
  )
}

/** The next one, or the way to switch them on. Safety is the first thing on this page. */
function CheckIns({ trip, items }: { trip: SavedTrip; items: TripItemsNow }) {
  if (items.checkIns.length) return <CheckInNow trip={trip} items={items} />
  if (toISODate() > trip.endDate) return null
  return (
    <Card className="flex flex-wrap items-center gap-3 border-bonfire-200 bg-bonfire-50 p-5 dark:border-bonfire-900 dark:bg-bonfire-900/20">
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold">Check-ins are off</h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
          Switch them on, and your people get an email if you go quiet.
        </p>
      </div>
      <ButtonLink to={routes.tripSafety(trip.id)} variant="primary">
        Set up check-ins
      </ButtonLink>
    </Card>
  )
}
