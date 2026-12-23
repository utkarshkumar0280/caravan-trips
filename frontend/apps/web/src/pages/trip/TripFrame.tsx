import type { ReactNode } from 'react'
import { TripComments } from '../../components/CommentBook'
import { CheckInReminder } from '../../components/safety/CheckInNow'
import { TripMoneyBook } from '../../components/expenses/MoneyBook'
import { SoloLayout } from '../../components/layout/SoloLayout'
import { ChangesToLookAt } from '../../components/trip/ChangesToLookAt'
import { WaitingChanges } from '../../components/trip/WaitingChanges'
import { useTripItems } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import { useSoloView } from '../solo/useSoloView'
import { TripShell } from './TripShell'

export type TripItemsNow = ReturnType<typeof useTripItems>

interface TripFrameProps {
  trip: SavedTrip
  title?: string
  lead?: string
  action?: ReactNode
  children: (items: TripItemsNow) => ReactNode
}

/**
 * Around every page that shows what is inside a trip: the right menu for its kind,
 * changes that need a look, what is still waiting to be sent, and the trip's own
 * people, money and comments for the parts inside it.
 */
export function TripFrame({ trip, title, lead, action, children }: TripFrameProps) {
  const items = useTripItems(trip.id)
  const nameOf = (id: string | undefined) =>
    trip.members?.find((m) => m.id === id)?.name.split(' ')[0] ?? 'Someone'

  const page = (
    <div className="space-y-5">
      {title ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">{title}</h1>
            {lead ? (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{lead}</p>
            ) : null}
          </div>
          {action}
        </div>
      ) : null}
      {trip.kind === 'group' && title !== 'Safety' ? (
        <CheckInReminder trip={trip} items={items} />
      ) : null}
      <ChangesToLookAt money={items} nameOf={nameOf} />
      <WaitingChanges money={items} />
      {items.known ? (
        <TripMoneyBook trip={trip} money={items}>
          <TripComments trip={trip} comments={items.comments}>
            {children(items)}
          </TripComments>
        </TripMoneyBook>
      ) : (
        <p role="status" className="py-16 text-center text-sm text-slate-400">
          {items.offline
            ? 'This trip has not been opened on this device before, so it needs a connection first.'
            : 'Loading...'}
        </p>
      )}
    </div>
  )

  if (trip.kind === 'solo') return <OnYourOwn trip={trip}>{page}</OnYourOwn>
  return <TripShell trip={trip}>{page}</TripShell>
}

function OnYourOwn({ trip, children }: { trip: SavedTrip; children: ReactNode }) {
  return <SoloLayout view={useSoloView(trip)}>{children}</SoloLayout>
}
