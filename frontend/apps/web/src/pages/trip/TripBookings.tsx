import { useState } from 'react'
import {
  Bed,
  Bus,
  Car,
  CircleCheck,
  CircleDashed,
  Footprints,
  MapPin,
  Plane,
  Plus,
  Train,
} from 'lucide-react'
import { CommentThread } from '../../components/CommentThread'
import { useMoneyBook } from '../../components/expenses/MoneyBook'
import { RowActions } from '../../components/plan/RowActions'
import { TicketForm } from '../../components/plan/TicketForm'
import { PersonAvatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, SectionHeader } from '../../components/ui/Card'
import { formatShortDate, formatSpan, toISODate } from '../../lib/dates'
import { changeItem, removeItem, rowKey } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import type { Ticket, TicketType } from '../../types/plan'
import { TripFrame, type TripItemsNow } from './TripFrame'

const ICONS: Record<TicketType, typeof Car> = {
  flight: Plane,
  train: Train,
  bus: Bus,
  taxi: Car,
  stay: Bed,
  activity: Footprints,
}

/** `/trips/:tripId/bookings`: what is locked in, and what is still open (DESIGN.md 7.13). */
export function TripBookings({ trip }: { trip: SavedTrip }) {
  const [adding, setAdding] = useState(false)
  return (
    <TripFrame
      trip={trip}
      title="Bookings"
      lead="What is booked, and what is still open. What it costs goes in Expenses."
      action={
        <Button variant="primary" icon={<Plus size={15} />} onClick={() => setAdding(true)}>
          Add a booking
        </Button>
      }
    >
      {(items) => (
        <>
          {adding ? (
            <Card className="border-alpine-300 p-5 dark:border-alpine-700">
              <TicketForm tripId={trip.id} date={trip.startDate} onDone={() => setAdding(false)} />
            </Card>
          ) : null}
          <Lists trip={trip} items={items} />
        </>
      )}
    </TripFrame>
  )
}

function Lists({ trip, items }: { trip: SavedTrip; items: TripItemsNow }) {
  const start = (t: Ticket) => `${t.date} ${t.time ?? ''}`
  const booked = items.bookings
    .filter((t) => t.booked)
    .sort((a, b) => start(a).localeCompare(start(b)))
  // The one with the nearest deadline first. Those without one come after.
  const open = items.bookings
    .filter((t) => !t.booked)
    .sort(
      (a, b) =>
        (a.bookBy ?? '9').localeCompare(b.bookBy ?? '9') || start(a).localeCompare(start(b)),
    )

  if (items.bookings.length === 0)
    return (
      <EmptyState
        icon={<Bed size={28} />}
        title="No bookings yet"
        hint="Add what you have, and what still needs booking. Each one also shows on its day in the plan."
      />
    )
  return (
    <>
      {open.length ? (
        <section>
          <SectionHeader
            icon={<CircleDashed size={18} />}
            title={`Still to book (${open.length})`}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            {open.map((t) => (
              <TicketCard
                key={rowKey(t.id)}
                trip={trip}
                ticket={t}
                waiting={items.waiting.has(t.id)}
              />
            ))}
          </div>
        </section>
      ) : null}
      {booked.length ? (
        <section>
          <SectionHeader icon={<CircleCheck size={18} />} title={`Booked (${booked.length})`} />
          <div className="grid gap-4 lg:grid-cols-2">
            {booked.map((t) => (
              <TicketCard
                key={rowKey(t.id)}
                trip={trip}
                ticket={t}
                waiting={items.waiting.has(t.id)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </>
  )
}

function TicketCard({
  trip,
  ticket,
  waiting,
}: {
  trip: SavedTrip
  ticket: Ticket
  waiting: boolean
}) {
  const [editing, setEditing] = useState(false)
  const { person, solo } = useMoneyBook()
  const Icon = ICONS[ticket.type] ?? Footprints
  const late = !ticket.booked && ticket.bookBy !== undefined && ticket.bookBy < toISODate()

  if (editing)
    return (
      <Card className="border-alpine-300 p-5 dark:border-alpine-700">
        <TicketForm
          tripId={trip.id}
          date={ticket.date}
          ticket={ticket}
          onDone={() => setEditing(false)}
        />
      </Card>
    )
  return (
    <Card
      className={ticket.booked ? 'p-5' : 'border-dashed border-amber-300 p-5 dark:border-amber-800'}
    >
      <div className="flex items-start gap-3">
        <Icon size={20} className="mt-0.5 shrink-0 text-alpine-600 dark:text-alpine-300" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{ticket.title}</h3>
            {late ? <Badge tone="bonfire">Overdue</Badge> : null}
            {waiting ? <Badge tone="amber">Waiting to send</Badge> : null}
          </div>
          {ticket.provider ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">{ticket.provider}</p>
          ) : null}
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{formatSpan(ticket)}</p>
          {!ticket.booked && ticket.bookBy ? (
            <p className="text-sm text-amber-800 dark:text-amber-300">
              Book it by {formatShortDate(ticket.bookBy)}
            </p>
          ) : null}
        </div>
        <RowActions
          name={ticket.title}
          onEdit={() => setEditing(true)}
          onDelete={() => removeItem('bookings', trip.id, ticket)}
        />
      </div>

      {solo ? null : (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {ticket.who.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded-full bg-alpine-50 py-0.5 pr-2 pl-0.5 text-xs dark:bg-slate-800"
            >
              <PersonAvatar person={person(id)} size="xs" />
              {person(id).shortName}
            </span>
          ))}
        </div>
      )}
      {ticket.address ? (
        <p className="mt-3 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
          <MapPin size={14} className="mt-0.5 shrink-0 text-alpine-500" />
          {ticket.address}
        </p>
      ) : null}
      {ticket.note ? (
        <p className="mt-2 text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-300">
          {ticket.note}
        </p>
      ) : null}
      {ticket.booked ? null : (
        <Button
          size="sm"
          variant="primary"
          className="mt-3"
          onClick={() =>
            changeItem('bookings', trip.id, { ...ticket, booked: true, bookBy: undefined })
          }
        >
          It is booked
        </Button>
      )}
      {solo ? null : (
        <div className="mt-3 border-t border-alpine-100 pt-3 dark:border-slate-800">
          <CommentThread
            targetType="booking"
            targetId={ticket.id}
            collapsible
            placeholder="Anything to flag on this booking?"
          />
        </div>
      )}
    </Card>
  )
}
