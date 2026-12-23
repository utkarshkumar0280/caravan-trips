import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  CalendarDays,
  Compass,
  HeartHandshake,
  LayoutDashboard,
  ListChecks,
  Map,
  Menu,
  Moon,
  PhoneCall,
  ShieldCheck,
  Sun,
  Ticket,
  Wallet,
  X,
} from 'lucide-react'
import { DEMO_TONIGHT } from '../../data/soloTrip'
import { checkInNow, statusOf } from '../../lib/checkIns'
import { formatShortDate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import type { SoloView } from '../../pages/solo/useSoloView'
import { useSoloDemo } from '../../store/useSoloDemo'
import { useTripItems } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import { useTripStore } from '../../store/useTripStore'
import { cx } from '../../lib/cx'
import { routes, soloPages } from '../../routes'
import { OfflineBanner } from '../ui/OfflineBanner'

/**
 * The frame around a solo trip (DESIGN.md 4.3). Same shape as the group
 * layout, but the logo tile is bonfire orange rather than alpine blue, the top
 * bar always carries the next check-in, and the sidebar foot keeps the local
 * emergency number where it can be found with no signal.
 */
const NAV = [
  { page: undefined, label: 'Today', icon: LayoutDashboard },
  { page: soloPages.safety, label: 'Safety', icon: ShieldCheck },
  { page: soloPages.money, label: 'Money', icon: Wallet },
  { page: soloPages.gettingAround, label: 'Getting around', icon: Map },
  { page: soloPages.people, label: 'Meet people', icon: HeartHandshake },
] as const

/** Only on a real trip. The demo shows its one day on the Today page. */
const inside = (tripId: string) => [
  { to: routes.tripPlan(tripId), label: 'Plan', icon: CalendarDays },
  { to: routes.tripBookings(tripId), label: 'Bookings', icon: Ticket },
  { to: routes.tripChecklists(tripId), label: 'Checklists', icon: ListChecks },
]

export function SoloLayout({ view, children }: { view: SoloView; children: ReactNode }) {
  const theme = useTripStore((s) => s.theme)
  const setTheme = useTripStore((s) => s.setTheme)
  const [menuOpen, setMenuOpen] = useState(false)
  const [today, ...others] = NAV.map(({ page, ...rest }) => ({ to: view.linkTo(page), ...rest }))
  const menu = [today, ...(view.yours?.members ? inside(view.yours.id) : []), ...others]
  const { pathname } = useLocation()

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  const sidebar = (className: string, onNavigate?: () => void) => (
    <aside
      className={cx(
        'no-print flex-col border-r border-alpine-100 bg-white dark:border-slate-800 dark:bg-slate-900',
        className,
      )}
    >
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-bonfire-600 text-white">
          <Compass size={18} />
        </span>
        <div className="min-w-0">
          <p className="font-display truncate text-base leading-tight font-bold">
            {view.trip.destination}
          </p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">On your own</p>
        </div>
        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            className="ml-auto rounded-lg p-1 text-slate-400"
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        ) : null}
      </div>

      <nav className="flex-1 space-y-0.5 px-3">
        {menu.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={label}
            to={to}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              cx(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
                isActive
                  ? 'bg-bonfire-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-alpine-50 dark:text-slate-300 dark:hover:bg-slate-800',
              )
            }
          >
            <Icon size={17} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="px-5 py-5 text-[11px] leading-relaxed text-slate-400">
        {/* We only know the demo's country. A wrong number is worse than none. */}
        {view.kind === 'demo' ? (
          <>
            <span className="flex items-center gap-1.5 font-semibold text-bonfire-700 dark:text-bonfire-300">
              <PhoneCall size={13} />
              Emergency {view.trip.emergencyNumber}
            </span>
            Works with no signal
          </>
        ) : (
          'Save the local emergency number in your phone before you go.'
        )}
      </div>
    </aside>
  )

  return (
    <div className="min-h-screen lg:flex">
      {sidebar('hidden w-60 shrink-0 lg:flex')}

      {menuOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setMenuOpen(false)}
          />
          {sidebar('relative z-10 flex h-full w-64', () => setMenuOpen(false))}
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-20 border-b border-alpine-100 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <button
              type="button"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-alpine-50 lg:hidden dark:hover:bg-slate-800"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>

            <div className="min-w-0 flex-1">
              {view.kind === 'demo' ? (
                <DemoCheckInPill view={view} />
              ) : view.yours?.members ? (
                <YourCheckInPill trip={view.yours} />
              ) : (
                <Link
                  to={view.linkTo(soloPages.safety)}
                  className="text-sm text-slate-500 hover:underline dark:text-slate-400"
                >
                  Check-in alerts need an account
                </Link>
              )}
            </div>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-alpine-50 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <Link
              to={view.kind === 'yours' ? routes.trips : routes.welcome}
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-alpine-50 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {view.kind === 'yours' ? 'Your trips' : 'Leave'}
            </Link>
          </div>
          <OfflineBanner />
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>

        {view.kind === 'demo' ? (
          <footer className="no-print mx-auto max-w-6xl px-4 pt-4 pb-10 text-xs text-slate-400">
            Solo demo · nothing is sent to anyone · prices and plans are made up
          </footer>
        ) : null}
      </div>
    </div>
  )
}

/** The same place in the bar, for a real trip. */
function YourCheckInPill({ trip }: { trip: SavedTrip }) {
  const { checkIns } = useTripItems(trip.id)
  const now = useNow()
  const next = checkInNow(checkIns, now)
  const status = next ? statusOf(next, now) : 'upcoming'
  const late = status !== 'upcoming'

  return (
    <Link
      to={routes.tripSafety(trip.id)}
      className={cx(
        'inline-flex items-center gap-2 text-sm hover:underline',
        late
          ? 'font-medium text-bonfire-700 dark:text-bonfire-300'
          : 'text-slate-500 dark:text-slate-400',
      )}
    >
      {late ? <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-bonfire-500" /> : null}
      {next
        ? status === 'missed'
          ? 'You missed a check-in'
          : `${late ? 'Check in by' : 'Next check-in'} ${late ? '' : `${formatShortDate(next.date)}, `}${next.time}`
        : checkIns.length
          ? 'All check-ins done'
          : 'Check-ins are off'}
    </Link>
  )
}

/** Always visible, so the one solo job with a deadline is never hidden. */
function DemoCheckInPill({ view }: { view: SoloView }) {
  const now = useSoloDemo((s) => s.now)
  const tonight = useSoloDemo((s) => s.checkIns.find((c) => c.id === DEMO_TONIGHT))
  const status = tonight ? statusOf(tonight, Date.parse(now)) : 'upcoming'

  if (status === 'done')
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300">
        <ShieldCheck size={15} />
        Checked in. Your people know you are fine.
      </span>
    )
  return (
    <Link
      to={view.linkTo(soloPages.safety)}
      className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-bonfire-500 opacity-70 motion-reduce:animate-none" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-bonfire-500" />
      </span>
      {status === 'missed' ? 'You missed a check-in' : 'Check-in due tonight'}
    </Link>
  )
}
