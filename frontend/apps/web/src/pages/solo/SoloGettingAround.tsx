import type { ReactNode } from 'react'
import {
  Bus,
  Car,
  Footprints,
  Map,
  Plane,
  Train,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { SoloLayout } from '../../components/layout/SoloLayout'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { Badge, Card, EmptyState } from '../../components/ui/Card'
import { demoLegs, type TravelLeg } from '../../data/soloTrip'
import { formatShortDate, formatSpan } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { routes } from '../../routes'
import { rowKey, useTripItems } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import type { TicketType } from '../../types/plan'
import { useSoloView, type SoloPageProps } from './useSoloView'

/**
 * Getting around (DESIGN.md 7.17): an arrival plan for every ride. Arriving
 * somewhere new, tired, with a bag and nobody to watch it, is where solo
 * travellers get lost or overcharged. So each ride says the fair price, what to
 * do when you step out, and the trick people meet on that route.
 */
const MODE_ICON: Record<TravelLeg['mode'], LucideIcon> = {
  train: Train,
  bus: Bus,
  taxi: Car,
  auto: Car,
  walk: Footprints,
  flight: Plane,
}

export function SoloGettingAround({ trip: yours }: SoloPageProps) {
  const view = useSoloView(yours)

  return (
    <SoloLayout view={view}>
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-3xl font-bold">Getting around</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            {view.kind === 'demo'
              ? 'A plan for every arrival, and the fair price, so you never guess at a taxi stand.'
              : 'Every ride of your trip in one list, in the order they come.'}
          </p>
        </div>

        {view.kind === 'demo' ? (
          <ol className="space-y-4">
            {demoLegs.map((leg) => (
              <li key={leg.id}>
                <Leg leg={leg} />
              </li>
            ))}
          </ol>
        ) : yours?.members ? (
          <YourRides trip={yours} />
        ) : (
          <NoRides hint="With an account you can write down every ride. We will not guess a fare we have not checked." />
        )}
      </div>
    </SoloLayout>
  )
}

const RIDES: TicketType[] = ['flight', 'train', 'bus', 'taxi']

/** Every ride you wrote down, tickets and plans together. */
function YourRides({ trip }: { trip: SavedTrip }) {
  const { plans, bookings, known, offline } = useTripItems(trip.id)
  if (!known)
    return (
      <p role="status" className="py-16 text-center text-sm text-slate-400">
        {offline ? 'This trip needs a connection the first time.' : 'Loading...'}
      </p>
    )
  const rides = [
    ...bookings
      .filter((b) => RIDES.includes(b.type))
      .map((b) => ({ ...b, place: b.address, state: b.booked ? 'Booked' : 'To book' })),
    ...plans.filter((p) => p.kind === 'travel').map((p) => ({ ...p, state: null })),
  ].sort((a, b) => `${a.date} ${a.time ?? ''}`.localeCompare(`${b.date} ${b.time ?? ''}`))
  const add = (
    <>
      <ButtonLink to={routes.tripBookings(trip.id)} variant="primary">
        Add a ticket
      </ButtonLink>
      <ButtonLink to={routes.tripPlan(trip.id)}>Plan a ride</ButtonLink>
    </>
  )

  if (rides.length === 0)
    return (
      <NoRides
        hint="Add a ticket, or add a plan of the kind Getting around. They all show up here."
        action={<div className="flex flex-wrap justify-center gap-2">{add}</div>}
      />
    )
  return (
    <>
      <ol className="space-y-3">
        {rides.map((ride) => (
          <li key={rowKey(ride.id)}>
            <Card className="p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{formatSpan(ride)}</p>
              <h2 className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold">
                {ride.title}
                {ride.state ? (
                  <Badge tone={ride.state === 'Booked' ? 'pine' : 'amber'}>{ride.state}</Badge>
                ) : null}
              </h2>
              {ride.place ? (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{ride.place}</p>
              ) : null}
              {ride.note ? (
                <p className="mt-1 text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                  {ride.note}
                </p>
              ) : null}
            </Card>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">{add}</div>
    </>
  )
}

function NoRides({ hint, action }: { hint: string; action?: ReactNode }) {
  return <EmptyState icon={<Map size={28} />} title="No rides yet" hint={hint} action={action} />
}

function Leg({ leg }: { leg: TravelLeg }) {
  const Icon = MODE_ICON[leg.mode]
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bonfire-100 text-bonfire-700 dark:bg-bonfire-900/40 dark:text-bonfire-200">
          <Icon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {formatShortDate(leg.date)} · {leg.departs} to {leg.arrives}
          </p>
          <h2 className="font-semibold">
            {leg.from} to {leg.to}
          </h2>
        </div>
        <div className="sm:text-right">
          <p className="text-xs text-slate-500 dark:text-slate-400">Fair price</p>
          <p className="font-semibold tabular-nums">
            {formatMoney(leg.fairFareMin)} to {formatMoney(leg.fairFareMax)}
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="text-sm font-medium">What to do</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
            {leg.arrivalPlan.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        {leg.watchOutFor ? (
          <p className="flex items-start gap-2 self-start rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            {leg.watchOutFor}
          </p>
        ) : null}
      </div>
    </Card>
  )
}
