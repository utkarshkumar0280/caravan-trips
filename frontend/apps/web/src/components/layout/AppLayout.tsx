import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  CalendarRange,
  CheckSquare,
  Compass,
  LayoutDashboard,
  Menu,
  Moon,
  Sun,
  Ticket,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { trip, useTripStore } from '../../store/useTripStore'
import { daysUntil } from '../../lib/dates'
import { OfflineBanner } from '../ui/OfflineBanner'
import { TravellerSwitcher } from './TravellerSwitcher'
import { cx } from '../../lib/cx'
import { routes } from '../../routes'

const NAV = [
  { to: routes.overview, label: 'Overview', icon: LayoutDashboard, end: true },
  { to: routes.itinerary, label: 'Itinerary', icon: CalendarRange },
  { to: routes.expenses, label: 'Expenses', icon: Wallet },
  { to: routes.checklists, label: 'Checklists', icon: CheckSquare },
  { to: routes.crew, label: 'Crew', icon: Users },
  { to: routes.bookings, label: 'Bookings', icon: Ticket },
]

export function AppLayout() {
  const theme = useTripStore((s) => s.theme)
  const setTheme = useTripStore((s) => s.setTheme)
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  // The mobile menu closes itself on navigation; this only resets the scroll.
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  const countdown = daysUntil(trip.trip.startDate)

  return (
    <div className="min-h-screen lg:flex">
      <Sidebar className="hidden w-60 shrink-0 lg:flex" />

      {menuOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setMenuOpen(false)}
          />
          <Sidebar className="relative z-10 flex h-full w-64" onNavigate={() => setMenuOpen(false)} />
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
              <p className="truncate text-sm font-medium text-slate-500 lg:hidden dark:text-slate-400">
                The Himalayan
              </p>
              <p className="hidden text-sm text-slate-500 lg:block dark:text-slate-400">
                {countdown > 0
                  ? `${countdown} days to go`
                  : countdown === 0
                    ? 'Today is the day'
                    : countdown >= -7
                      ? `Day ${Math.abs(countdown) + 1} of the trip`
                      : 'Trip complete'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-alpine-50 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <TravellerSwitcher />
          </div>
          <OfflineBanner />
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6">
          <Outlet />
        </main>

        <footer className="no-print mx-auto max-w-6xl px-4 pt-4 pb-10 text-xs text-slate-400">
          The Himalayan · everything is saved on this device only · prices and road conditions are
          estimates, verify before you book
        </footer>
      </div>
    </div>
  )
}

function Sidebar({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  return (
    <aside
      className={cx(
        'no-print flex-col border-r border-alpine-100 bg-white dark:border-slate-800 dark:bg-slate-900',
        className,
      )}
    >
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-alpine-800 text-white">
          <Compass size={18} />
        </span>
        <div className="min-w-0">
          <p className="font-display truncate text-base leading-tight font-bold">The Himalayan</p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{trip.trip.tagline}</p>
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
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cx(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
                isActive
                  ? 'bg-alpine-800 text-white shadow-sm'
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
        21 to 28 Dec 2026 · 4 of us
        <br />
        Planned with Rajiv Menon
      </div>
    </aside>
  )
}
