import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, CalendarRange, Compass, MapPin, Users } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Badge, Card, EmptyState } from '../components/ui/Card'
import { formatShortDate } from '../lib/dates'
import { useAuthStore } from '../store/useAuthStore'
import { useTripsStore, type SavedTrip } from '../store/useTripsStore'
import { routes } from '../routes'
import { PublicShell } from './public/PublicShell'

/**
 * Where a signed-in person lands (DESIGN.md 7.5): every trip they have, solo
 * and group together, with the one thing on each that wants attention.
 */
export function MyTrips() {
  const account = useAuthStore((s) => s.account)
  const signOut = useAuthStore((s) => s.signOut)
  const trips = useTripsStore((s) => s.trips)
  const [params] = useSearchParams()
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
          <Button onClick={signOut}>Sign out</Button>
        </div>

        {justMade ? (
          <p className="mt-5 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
            Trip created. You are its admin, so you can add people and change the money agreement.
          </p>
        ) : null}

        {trips.length === 0 ? (
          <Card className="mt-6 p-6">
            <EmptyState
              icon={<Compass size={28} />}
              title="No trips yet"
              hint="Start one on your own or with friends. A solo trip can invite people later and become a group trip."
              action={
                <>
                  <Link to={routes.newTrip}>
                    <Button variant="primary">New group trip</Button>
                  </Link>
                  <Link to={routes.soloSetup}>
                    <Button>New solo trip</Button>
                  </Link>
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
              <Link to={routes.newTrip}>
                <Button variant="primary">New group trip</Button>
              </Link>
              <Link to={routes.soloSetup}>
                <Button>New solo trip</Button>
              </Link>
            </div>
          </>
        )}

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
  // The one thing this trip wants from you (DESIGN.md 7.5).
  const needsAttention = solo
    ? trip.contacts?.length
      ? null
      : 'Nobody knows your plan yet'
    : trip.agreement
      ? `${(trip.invited?.length ?? 0) + 1 - Object.keys(trip.agreement.agreedBy).length} still to agree on money`
      : 'No money agreement yet'

  return (
    <Link to={solo ? `${routes.solo}?trip=${trip.id}` : routes.overview}>
      <Card interactive className={highlight ? 'border-emerald-300 p-5 dark:border-emerald-700' : 'p-5'}>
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
              {solo
                ? 'Just you'
                : `You and ${trip.invited?.length ?? 0} ${trip.invited?.length === 1 ? 'other' : 'others'}`}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex items-center justify-between gap-2">
          {needsAttention ? (
            <Badge tone="amber">{needsAttention}</Badge>
          ) : (
            <Badge tone="pine">All set</Badge>
          )}
          <ArrowRight size={16} className="shrink-0 text-slate-400" />
        </div>

        {!solo ? (
          <p className="mt-3 text-xs text-slate-400">
            Opens the demo trip for now; per-trip pages come with the backend.
          </p>
        ) : null}
      </Card>
    </Link>
  )
}
