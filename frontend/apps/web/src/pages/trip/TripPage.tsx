import { Link, Navigate, useParams } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/Card'
import { useTrips, useTripsStore, type SavedTrip } from '../../store/useTripsStore'
import { routes } from '../../routes'
import { PublicShell } from '../public/PublicShell'
import { SoloToday } from '../solo/SoloToday'
import type { SoloPageProps } from '../solo/useSoloView'
import { AgreementPage } from './AgreementPage'
import { GroupTripHome } from './GroupTripHome'

/** `/trips/:tripId`: one address per trip, and the trip's kind picks the page (ADR-0021). */
export function TripPage() {
  return (
    <WithTrip>
      {(trip) => (trip.kind === 'solo' ? <SoloToday trip={trip} /> : <GroupTripHome trip={trip} />)}
    </WithTrip>
  )
}

/** A page only a solo trip has. Once a friend joins, its address leads to the group's home. */
export function SoloTripPage({ page: Page }: { page: (props: SoloPageProps) => React.ReactNode }) {
  return (
    <WithTrip>
      {(trip) =>
        trip.kind === 'solo' ? <Page trip={trip} /> : <Navigate to={routes.trip(trip.id)} replace />
      }
    </WithTrip>
  )
}

export function TripAgreementPage() {
  // The key starts the page afresh when a new version arrives, so nobody can
  // tick or edit words that have changed under them.
  return (
    <WithTrip>
      {(trip) => <AgreementPage key={trip.agreement?.version ?? 0} trip={trip} />}
    </WithTrip>
  )
}

function WithTrip({ children }: { children: (trip: SavedTrip) => React.ReactNode }) {
  const { tripId } = useParams()
  const trip = useTrips().find((t) => t.id === tripId)
  const loading = useTripsStore((s) => s.status === 'loading')

  if (trip) return children(trip)
  return (
    <PublicShell>
      {loading ? (
        <p role="status" className="py-24 text-center text-sm text-slate-400">
          Loading...
        </p>
      ) : (
        <div className="mx-auto w-full max-w-2xl py-12">
          <EmptyState
            icon={<Compass size={28} />}
            title="We could not find that trip"
            hint="It may have been typed wrong, or you may not be in it any more."
            action={
              <Link to={routes.trips}>
                <Button variant="primary">Your trips</Button>
              </Link>
            }
          />
        </div>
      )}
    </PublicShell>
  )
}
