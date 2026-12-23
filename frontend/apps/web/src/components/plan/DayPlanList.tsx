import { useState } from 'react'
import {
  BedDouble,
  Car,
  Clock,
  Footprints,
  MapPin,
  Ticket as TicketIcon,
  Utensils,
} from 'lucide-react'
import type { Plan, PlanKind, Ticket } from '../../types/plan'
import { removeItem, rowKey } from '../../store/useTripData'
import { Badge } from '../ui/Card'
import { PlanForm } from './PlanForm'
import { RowActions } from './RowActions'

const ICONS: Record<PlanKind, typeof Car> = {
  activity: Footprints,
  food: Utensils,
  travel: Car,
  rest: BedDouble,
}

/** Early to late. Without a time, it goes last. */
const byTime = (a: { time?: string }, b: { time?: string }) =>
  (a.time ?? '99').localeCompare(b.time ?? '99')

/** Tickets that matter on this day: they start on it, or you still sleep there. */
export const ticketsOn = (tickets: Ticket[], date: string) =>
  tickets.filter((t) => t.date === date || (t.endDate && t.date < date && date <= t.endDate))

interface DayPlanListProps {
  tripId: string
  date: string
  plans: Plan[]
  tickets: Ticket[]
  waiting: ReadonlySet<string>
}

/** One day from morning to night, with the tickets of that day in between. */
export function DayPlanList({ tripId, date, plans, tickets, waiting }: DayPlanListProps) {
  const today = [
    ...plans.filter((p) => p.date === date).map((plan) => ({ time: plan.time, plan })),
    ...ticketsOn(tickets, date).map((ticket) => ({
      time: ticket.date === date ? ticket.time : undefined,
      ticket,
    })),
  ].sort(byTime)

  if (today.length === 0)
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Nothing planned. A free day is a plan too.
      </p>
    )
  return (
    <ol className="space-y-3">
      {today.map((row) =>
        'plan' in row ? (
          <PlanRow
            key={rowKey(row.plan.id)}
            tripId={tripId}
            plan={row.plan}
            waiting={waiting.has(row.plan.id)}
          />
        ) : (
          <li key={rowKey(row.ticket.id)} className="flex items-start gap-3 text-sm">
            <TicketIcon size={16} className="mt-0.5 shrink-0 text-emerald-600" />
            <span className="min-w-0 flex-1">
              {row.time ? <span className="mr-2 font-semibold">{row.time}</span> : null}
              {row.ticket.title}
              <Badge tone={row.ticket.booked ? 'pine' : 'amber'} className="ml-2">
                {row.ticket.booked ? 'Booked' : 'To book'}
              </Badge>
            </span>
          </li>
        ),
      )}
    </ol>
  )
}

function PlanRow({ tripId, plan, waiting }: { tripId: string; plan: Plan; waiting: boolean }) {
  const [editing, setEditing] = useState(false)
  const Icon = ICONS[plan.kind] ?? Footprints

  if (editing)
    return (
      <li className="rounded-card border border-alpine-300 p-4 dark:border-alpine-700">
        <PlanForm tripId={tripId} date={plan.date} plan={plan} onDone={() => setEditing(false)} />
      </li>
    )
  return (
    <li className="flex items-start gap-3">
      <Icon size={16} className="mt-1 shrink-0 text-alpine-600 dark:text-alpine-300" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2">
          {plan.time ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-alpine-700 dark:text-alpine-300">
              <Clock size={11} />
              {plan.time}
            </span>
          ) : null}
          <span className="font-medium">{plan.title}</span>
          {waiting ? <Badge tone="amber">Waiting to send</Badge> : null}
        </p>
        {plan.place ? (
          <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400">
            <MapPin size={13} className="shrink-0" />
            {plan.place}
          </p>
        ) : null}
        {plan.note ? (
          <p className="mt-0.5 text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-300">
            {plan.note}
          </p>
        ) : null}
      </div>
      <RowActions
        name={plan.title}
        onEdit={() => setEditing(true)}
        onDelete={() => removeItem('plans', tripId, plan)}
      />
    </li>
  )
}
