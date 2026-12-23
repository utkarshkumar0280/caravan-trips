import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { CommentThread } from '../../components/CommentThread'
import { DayPlanList, ticketsOn } from '../../components/plan/DayPlanList'
import { PlanForm } from '../../components/plan/PlanForm'
import { Button } from '../../components/ui/Button'
import { Card, SectionHeader } from '../../components/ui/Card'
import { cx } from '../../lib/cx'
import { datesBetween, formatFullDate, formatShortDate, toISODate } from '../../lib/dates'
import type { SavedTrip } from '../../store/useTripsStore'
import { TripFrame, type TripItemsNow } from './TripFrame'

/** `/trips/:tripId/plan`: what you do on each day (DESIGN.md 7.8). */
export function TripPlan({ trip }: { trip: SavedTrip }) {
  return (
    <TripFrame
      trip={trip}
      title="Plan"
      lead="Pick a day and fill it. Tickets from Bookings show up on their own day."
    >
      {(items) => <Days trip={trip} items={items} />}
    </TripFrame>
  )
}

function Days({ trip, items }: { trip: SavedTrip; items: TripItemsNow }) {
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  // A plan can sit outside the trip's dates, like a night before the flight. It must still show.
  const days = [
    ...new Set([...datesBetween(trip.startDate, trip.endDate), ...items.plans.map((p) => p.date)]),
  ].sort()
  const asked = params.get('day') ?? toISODate()
  const day = days.includes(asked) ? asked : trip.startDate
  const howMany = (date: string) =>
    items.plans.filter((p) => p.date === date).length + ticketsOn(items.bookings, date).length

  return (
    <>
      <div className="scroll-panel -mx-4 overflow-x-auto px-4 pb-1">
        <div className="flex min-w-max gap-2">
          {days.map((date) => {
            const count = howMany(date)
            return (
              <button
                key={date}
                type="button"
                aria-pressed={date === day}
                onClick={() => {
                  setAdding(false)
                  setParams({ day: date }, { replace: true })
                }}
                className={cx(
                  'rounded-card w-32 shrink-0 border px-3 py-2.5 text-left transition',
                  date === day
                    ? 'border-alpine-700 bg-alpine-800 text-white shadow-sm'
                    : 'border-alpine-100 bg-white hover:border-alpine-300 dark:border-slate-800 dark:bg-slate-900',
                )}
              >
                <span className="block text-sm font-medium">{formatShortDate(date)}</span>
                <span
                  className={cx(
                    'block text-[11px]',
                    date === day ? 'text-alpine-200' : 'text-slate-500 dark:text-slate-400',
                  )}
                >
                  {count === 0 ? 'Free' : `${count} ${count === 1 ? 'thing' : 'things'}`}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <Card className="p-5">
        <SectionHeader
          title={formatFullDate(day)}
          action={
            <Button
              size="sm"
              variant="primary"
              icon={<Plus size={14} />}
              onClick={() => setAdding(true)}
            >
              Add a plan
            </Button>
          }
        />
        {adding ? (
          <div className="rounded-card mb-4 border border-alpine-300 p-4 dark:border-alpine-700">
            <PlanForm key={day} tripId={trip.id} date={day} onDone={() => setAdding(false)} />
          </div>
        ) : null}
        <DayPlanList
          tripId={trip.id}
          date={day}
          plans={items.plans}
          tickets={items.bookings}
          waiting={items.waiting}
        />
        {trip.kind === 'group' ? (
          <div className="mt-5 border-t border-alpine-100 pt-4 dark:border-slate-800">
            <CommentThread
              key={day}
              targetType="day"
              targetId={day}
              collapsible
              placeholder="What do you think about this day?"
            />
          </div>
        ) : null}
      </Card>
    </>
  )
}
