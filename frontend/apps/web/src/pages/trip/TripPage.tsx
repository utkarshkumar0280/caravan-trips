import { lazy } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { EmptyState } from '../../components/ui/Card'
import { useLiveTrip } from '../../store/useLiveTrip'
import { useTrips, useTripsStore, type SavedTrip } from '../../store/useTripsStore'
import { routes, soloPages } from '../../routes'
import { PublicShell } from '../public/PublicShell'
import { SoloToday } from '../solo/SoloToday'
import type { SoloPageProps } from '../solo/useSoloView'
import { BesideAsk } from '../../components/ask/AskCaravan'
import { AgreementPage } from './AgreementPage'
import { GroupTripHome } from './GroupTripHome'
import { SoloSafety } from '../solo/SoloSafety'
import { TripSafety } from './TripSafety'

// It brings the charts, which are heavy.
const TripExpenses = lazy(() => import('./TripExpenses').then((m) => ({ default: m.TripExpenses })))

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

/** A page that both kinds of trip have. It needs the server, so not on a trip kept on this device. */
export function TripInsidePage({
  page: Page,
}: {
  page: (props: { trip: SavedTrip }) => React.ReactNode
}) {
  return (
    <WithTrip>
      {(trip) =>
        trip.members ? <Page trip={trip} /> : <Navigate to={routes.trip(trip.id)} replace />
      }
    </WithTrip>
  )
}

/** With no server behind the trip there are no alerts, and the page says so. */
export function TripSafetyPage() {
  return (
    <WithTrip>
      {(trip) =>
        trip.members ? (
          <TripSafety trip={trip} />
        ) : trip.kind === 'solo' ? (
          <SoloSafety trip={trip} />
        ) : (
          <Navigate to={routes.trip(trip.id)} replace />
        )
      }
    </WithTrip>
  )
}

/** A solo trip has its own Money page. A trip that lives on this device only has no expenses. */
export function TripExpensesPage() {
  return (
    <WithTrip>
      {(trip) =>
        trip.kind === 'solo' ? (
          <Navigate to={`${routes.trip(trip.id)}/${soloPages.money}`} replace />
        ) : trip.members ? (
          <TripExpenses trip={trip} />
        ) : (
          <Navigate to={routes.trip(trip.id)} replace />
        )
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
  // Every page of your own trip hears it when a friend changes something.
  useLiveTrip(trip?.members ? trip.id : undefined)

  // The server's own trips only: Ask Caravan reads them there.
  if (trip?.members) return <BesideAsk trip={trip}>{children(trip)}</BesideAsk>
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
              <ButtonLink to={routes.trips} variant="primary">
                Your trips
              </ButtonLink>
            }
          />
        </div>
      )}
    </PublicShell>
  )
}
