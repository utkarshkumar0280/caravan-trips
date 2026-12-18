import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Compass, HeartHandshake, LayoutDashboard, LogOut, Map, Menu, Moon, ShieldCheck, Sun, Wallet, X } from 'lucide-react'
import { useTripStore } from '../../store/useTripStore'
import { useSoloStore } from '../../store/useSoloStore'
import { soloTripSeed } from '../../data/soloTrip'
import { checkInStatus, nextCheckIn } from '../../lib/checkIns'
import { formatTime } from '../../lib/dates'
import { cx } from '../../lib/cx'
import { Badge } from '../ui/Card'

/*
  The frame around the solo screens. Same look as the group app (AppLayout),
  but the menu is built around what one person needs first: today, safety,
  money, getting around, and people to meet. There is no Crew page, because
  there is no crew yet; "Meet people" ends with "invite a friend", which
  turns this into a group trip.
*/

const NAV = [
  { to: '/solo', label: 'Today', icon: LayoutDashboard, end: true },
  { to: '/solo/safety', label: 'Safety', icon: ShieldCheck },
  { to: '/solo/money', label: 'Money', icon: Wallet },
  { to: '/solo/getting-around', label: 'Getting around', icon: Map },
  { to: '/solo/people', label: 'Meet people', icon: HeartHandshake },
]

export function SoloLayout() {
  const theme = useTripStore((s) => s.theme)
  const setTheme = useTripStore((s) => s.setTheme)
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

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
              <CheckInPill />
            </div>
            <Badge tone="bonfire">Solo demo</Badge>
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-alpine-50 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link
              to="/welcome"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-500 hover:bg-alpine-50 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Leave demo</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6">
          <Outlet />
        </main>

        <footer className="no-print mx-auto max-w-6xl px-4 pt-4 pb-10 text-xs text-slate-400">
          Solo demo · nothing is sent to anyone · prices and places are made up
        </footer>
      </div>
    </div>
  )
}

/** Always visible: the next check-in, so the most important solo job is never hidden. */
function CheckInPill() {
  const now = useSoloStore((s) => s.now)
  const checkIns = useSoloStore((s) => s.checkIns)
  const next = nextCheckIn(checkIns, new Date(now))
  if (!next) return <p className="truncate text-sm text-slate-500 dark:text-slate-400">No check-ins left</p>
  const status = checkInStatus(next, new Date(now))
  return (
    <Link to="/solo/safety" className="inline-flex max-w-full items-center gap-2 truncate text-sm">
      <span
        className={cx(
          'h-2 w-2 shrink-0 rounded-full',
          status === 'due' ? 'animate-pulse bg-bonfire-500' : 'bg-emerald-500',
        )}
      />
      <span className="truncate text-slate-600 dark:text-slate-300">
        {status === 'due' ? 'Check-in due now' : `Next check-in ${formatTime(next.at)}`}
      </span>
    </Link>
  )
}

function Sidebar({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  const kind = useSoloStore((s) => s.kind)
  return (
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
          <p className="font-display truncate text-base leading-tight font-bold">{soloTripSeed.name}</p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {kind === 'solo' ? 'Solo trip' : 'Now a group trip'} · 26 to 30 Dec
          </p>
        </div>
        {onNavigate ? (
          <button type="button" onClick={onNavigate} className="ml-auto rounded-lg p-1 text-slate-400" aria-label="Close menu">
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
        Emergency in India: 112
      </div>
    </aside>
  )
}
