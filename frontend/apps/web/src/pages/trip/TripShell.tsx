import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ArrowLeft, CalendarRange, MapPin } from 'lucide-react'
import { OfflineBanner } from '../../components/ui/OfflineBanner'
import { cx } from '../../lib/cx'
import { daysUntil, formatShortDate } from '../../lib/dates'
import type { SavedTrip } from '../../store/useTripsStore'
import { routes } from '../../routes'
import { PublicShell } from '../public/PublicShell'

interface TripShellProps {
  trip: SavedTrip
  /** On the trip's own page its name is the heading. The other pages bring their own. */
  home?: boolean
  children: ReactNode
}

/** The frame around the pages of a group trip: its name, its dates and its menu. */
export function TripShell({ trip, home, children }: TripShellProps) {
  const Name = home ? 'h1' : 'p'
  const countdown = daysUntil(trip.startDate)
  const pages = [
    { to: routes.trip(trip.id), label: 'Crew' },
    // A trip that lives on this device only has just its crew and its agreement.
    ...(trip.members
      ? [
          { to: routes.tripPlan(trip.id), label: 'Plan' },
          { to: routes.tripBookings(trip.id), label: 'Bookings' },
          { to: routes.tripChecklists(trip.id), label: 'Checklists' },
          { to: routes.tripExpenses(trip.id), label: 'Expenses' },
          { to: routes.tripSafety(trip.id), label: 'Safety' },
        ]
      : []),
    { to: routes.agreement(trip.id), label: 'Money agreement' },
  ]

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-5xl space-y-5 py-8">
        <div>
          <Link
            to={routes.trips}
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft size={15} />
            Your trips
          </Link>
          <Name className="font-display mt-3 text-3xl font-bold">{trip.name}</Name>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
            {trip.destination ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={14} />
                {trip.destination}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <CalendarRange size={14} />
              {formatShortDate(trip.startDate)} to {formatShortDate(trip.endDate)}
            </span>
            {countdown > 0 ? (
              <span>
                {countdown} {countdown === 1 ? 'day' : 'days'} to go
              </span>
            ) : null}
          </p>
        </div>

        <nav
          aria-label="Trip"
          className="flex gap-1 overflow-x-auto border-b border-alpine-100 dark:border-slate-800"
        >
          {pages.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                cx(
                  '-mb-px border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition',
                  isActive
                    ? 'border-alpine-700 text-alpine-800 dark:border-alpine-400 dark:text-alpine-200'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <OfflineBanner />
        {children}
      </div>
    </PublicShell>
  )
}
