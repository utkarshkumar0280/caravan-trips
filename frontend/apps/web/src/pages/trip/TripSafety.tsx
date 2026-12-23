import { useState } from 'react'
import { BellRing, Clock, Plus, Siren, Trash2, UserRound } from 'lucide-react'
import { AddCheckIn, SwitchOnCheckIns } from '../../components/safety/CheckInForms'
import { CheckInNow, whoIsTold } from '../../components/safety/CheckInNow'
import { IfYouGoQuiet } from '../../components/solo/CheckInCard'
import { ContactList } from '../../components/solo/ContactList'
import { useTripChange } from '../../components/trip/useTripChange'
import { Button } from '../../components/ui/Button'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import type { TrustedContact } from '../../data/soloTrip'
import { statusOf, type PlannedCheckIn } from '../../lib/checkIns'
import { formatShortDate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { removeItem, rowKey } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import { TripFrame, type TripItemsNow } from './TripFrame'

/**
 * `/trips/:tripId/safety`: who knows where you are, and what happens if you go quiet
 * (DESIGN.md 7.15, ADR-0010). Everything here is yours alone, on a group trip too.
 */
export function TripSafety({ trip }: { trip: SavedTrip }) {
  return (
    <TripFrame
      trip={trip}
      title="Safety"
      lead={
        trip.kind === 'solo'
          ? 'Who knows where you are, and what happens if you go quiet.'
          : 'For when you go off on your own. Nobody else in the trip sees this page.'
      }
    >
      {(items) => (
        <>
          <CheckInNow trip={trip} items={items} />
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <CheckIns trip={trip} items={items} />
            <Contacts trip={trip} />
            <Card className="p-5">
              <SectionHeader title="If you go quiet" icon={<BellRing size={18} />} />
              <IfYouGoQuiet contactNames={whoIsTold(trip)} />
            </Card>
            <Card className="p-5">
              <SectionHeader title="Emergency card" icon={<Siren size={18} />} />
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Caravan does not know {trip.destination || 'your destination'}'s emergency number
                yet. Look it up before you go and save it in your phone, with your hotel's address
                and your insurer's number.
              </p>
            </Card>
          </div>
        </>
      )}
    </TripFrame>
  )
}

const STATUS = {
  done: { label: 'Done', tone: 'pine' },
  due: { label: 'Due now', tone: 'amber' },
  upcoming: { label: 'Coming up', tone: 'neutral' },
  missed: { label: 'Missed', tone: 'bonfire' },
} as const

function CheckIns({ trip, items }: { trip: SavedTrip; items: TripItemsNow }) {
  const now = useNow()
  const [adding, setAdding] = useState(false)
  const checkIns = [...items.checkIns].sort((a, b) => a.at.localeCompare(b.at))

  return (
    <Card className="p-5">
      <SectionHeader
        title="Check-ins"
        subtitle={
          checkIns.length
            ? undefined
            : 'Pick a time. If you do not say "I\'m OK" by then, your people get an email.'
        }
        icon={<Clock size={18} />}
        action={
          checkIns.length && !adding ? (
            <Button size="sm" icon={<Plus size={14} />} onClick={() => setAdding(true)}>
              Add one
            </Button>
          ) : null
        }
      />
      {adding ? (
        <div className="rounded-card mb-4 border border-alpine-300 p-4 dark:border-alpine-700">
          <AddCheckIn trip={trip} onDone={() => setAdding(false)} />
        </div>
      ) : null}
      {checkIns.length === 0 && !adding ? (
        <SwitchOnCheckIns trip={trip} />
      ) : (
        <ul className="scroll-panel max-h-96 divide-y divide-alpine-50 overflow-y-auto dark:divide-slate-800">
          {checkIns.map((c) => (
            <Row
              key={rowKey(c.id)}
              checkIn={c}
              now={now}
              waiting={items.waiting.has(c.id)}
              onDelete={() => removeItem('checkIns', trip.id, c)}
            />
          ))}
        </ul>
      )}
    </Card>
  )
}

function Row({
  checkIn,
  now,
  waiting,
  onDelete,
}: {
  checkIn: PlannedCheckIn
  now: number
  waiting: boolean
  onDelete: () => void
}) {
  const status = statusOf(checkIn, now)
  const { label, tone } = STATUS[status]
  return (
    <li className="flex items-center gap-3 py-2 text-sm">
      <span className="w-32 shrink-0 text-xs text-slate-500 dark:text-slate-400">
        {formatShortDate(checkIn.date)}, {checkIn.time}
      </span>
      <span className="min-w-0 flex-1">{checkIn.label}</span>
      <Badge tone={waiting ? 'amber' : tone}>{waiting ? 'Waiting to send' : label}</Badge>
      {status === 'upcoming' || status === 'due' ? (
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Delete ${checkIn.label}, ${formatShortDate(checkIn.date)}`}
          onClick={onDelete}
        >
          <Trash2 size={13} />
        </Button>
      ) : null}
    </li>
  )
}

function Contacts({ trip }: { trip: SavedTrip }) {
  const { change, busy, problem } = useTripChange()
  const save = (contacts: TrustedContact[]) =>
    void change((server) =>
      server.saveSetup(trip.id, { style: trip.style, checkIn: trip.checkIn, contacts }),
    )
  return (
    <Card className="p-5">
      <SectionHeader
        title="Who knows where you are"
        subtitle={
          trip.kind === 'solo'
            ? 'Only you can see this list. They never see your money.'
            : 'The crew is told as well. This list is for people at home, and only you can see it.'
        }
        icon={<UserRound size={18} />}
      />
      <ContactList contacts={trip.contacts ?? []} onChange={save} busy={busy} />
      {problem ? (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {problem}
        </p>
      ) : null}
    </Card>
  )
}
