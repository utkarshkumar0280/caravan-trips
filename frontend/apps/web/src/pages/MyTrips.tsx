import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, CalendarRange, Compass, MapPin, Users } from 'lucide-react'
import { LookingOut } from '../components/safety/LookingOut'
import { Button } from '../components/ui/Button'
import { ButtonLink } from '../components/ui/ButtonLink'
import { Badge, Card, EmptyState } from '../components/ui/Card'
import { formatShortDate } from '../lib/dates'
import { useAssistants } from '../store/useAssistants'
import { useAuthStore } from '../store/useAuthStore'
import {
  peopleIn,
  stillToAgree,
  useTrips,
  useTripsStore,
  type SavedTrip,
} from '../store/useTripsStore'
import { routes } from '../routes'
import { PublicShell } from './public/PublicShell'

/**
 * Where a signed-in person lands (DESIGN.md 7.5): every trip they have, solo
 * and group together, with the one thing on each that wants attention.
 */
export function MyTrips() {
  const account = useAuthStore((s) => s.account)
  const signOut = useAuthStore((s) => s.signOut)
  const trips = useTrips()
  const status = useTripsStore((s) => s.status)
  const [params] = useSearchParams()
  const assistants = useAssistants((s) => s.possible)
  const justMade = params.get('new')

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-4xl py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold">Your trips</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Signed in as {account?.email}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {assistants ? <ButtonLink to={routes.assistants}>Assistants</ButtonLink> : null}
            <Button onClick={signOut}>Sign out</Button>
          </div>
        </div>

        {justMade ? (
          <p className="mt-5 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
            Trip created. You are its admin, so you can add people and change the money agreement.{' '}
            <Link to={routes.trip(justMade)} className="font-medium underline">
              Open it to invite your friends
            </Link>
          </p>
        ) : null}
        {status === 'offline' ? (
          <p
            role="status"
            className="mt-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200"
          >
            We could not reach Caravan, so this may be out of date.
          </p>
        ) : null}

        {trips.length === 0 && status === 'loading' ? (
          <p role="status" className="py-16 text-center text-sm text-slate-400">
            Loading...
          </p>
        ) : trips.length === 0 ? (
          <Card className="mt-6 p-6">
            <EmptyState
              icon={<Compass size={28} />}
              title="No trips yet"
              hint="Start one on your own or with friends. A solo trip can invite people later and become a group trip."
              action={
                <>
                  <ButtonLink to={routes.newTrip} variant="primary">
                    New group trip
                  </ButtonLink>
                  <ButtonLink to={routes.soloSetup}>New solo trip</ButtonLink>
                </>
              }
            />
          </Card>
        ) : (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {trips.map((trip) => (
                <TripCard key={trip.id} trip={trip} highlight={trip.id === justMade} />
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <ButtonLink to={routes.newTrip} variant="primary">
                New group trip
              </ButtonLink>
              <ButtonLink to={routes.soloSetup}>New solo trip</ButtonLink>
            </div>
          </>
        )}

        <LookingOut />

        <p className="mt-8 text-center text-sm">
          <Link
            to={routes.start}
            className="font-medium text-alpine-700 hover:underline dark:text-alpine-300"
          >
            Look around the demo trips instead
          </Link>
        </p>
      </div>
    </PublicShell>
  )
}

function TripCard({ trip, highlight }: { trip: SavedTrip; highlight: boolean }) {
  const solo = trip.kind === 'solo'
  const others = peopleIn(trip) - 1
  const wants = whatItWants(trip)

  return (
    <Link to={routes.trip(trip.id)}>
      <Card
        interactive
        className={highlight ? 'border-emerald-300 p-5 dark:border-emerald-700' : 'p-5'}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display min-w-0 truncate text-lg font-bold">{trip.name}</h2>
          <Badge tone={solo ? 'bonfire' : 'alpine'}>{solo ? 'Solo' : 'Group'}</Badge>
        </div>

        <dl className="mt-3 space-y-1.5 text-sm text-slate-500 dark:text-slate-400">
          {trip.destination ? (
            <div className="flex items-center gap-2">
              <MapPin size={14} className="shrink-0" />
              <dd>{trip.destination}</dd>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <CalendarRange size={14} className="shrink-0" />
            <dd>
              {formatShortDate(trip.startDate)} to {formatShortDate(trip.endDate)}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <Users size={14} className="shrink-0" />
            <dd>
              {others === 0
                ? solo
                  ? 'Just you'
                  : 'Just you so far'
                : `You and ${others} ${others === 1 ? 'other' : 'others'}`}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex items-center justify-between gap-2">
          {wants ? <Badge tone="amber">{wants}</Badge> : <Badge tone="pine">All set</Badge>}
          <ArrowRight size={16} className="shrink-0 text-slate-400" />
        </div>
      </Card>
    </Link>
  )
}

/** The one thing this trip wants from you (DESIGN.md 7.5), or null when all is well. */
function whatItWants(trip: SavedTrip): string | null {
  if (trip.kind === 'solo') {
    if (!trip.contacts?.length) return 'Nobody knows your plan yet'
    return trip.contacts.some((c) => !c.code || c.alertsGoTo) ? null : 'No contact has said yes yet'
  }
  if (!trip.agreement) return 'No money agreement yet'
  if (trip.you && !trip.agreement.agreedBy[trip.you]) return 'You have not agreed on money yet'
  const waiting = stillToAgree(trip)
  return waiting > 0 ? `${waiting} still to agree on money` : null
}
