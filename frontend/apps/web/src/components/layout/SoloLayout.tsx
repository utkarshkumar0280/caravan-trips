import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Compass, Menu, Moon, PhoneCall, Sun, X } from 'lucide-react'
import { useTripStore } from '../../store/useTripStore'
import { cx } from '../../lib/cx'
import { routes } from '../../routes'
import { OfflineBanner } from '../ui/OfflineBanner'

/**
 * The frame around a solo trip (DESIGN.md 4.3). Same shape as the group
 * layout, but the logo tile is bonfire orange rather than alpine blue, the top
 * bar always carries the next check-in, and the sidebar foot keeps the local
 * emergency number where it can be found with no signal.
 */
export function SoloLayout({
  destination,
  emergencyNumber,
  checkInPill,
  leaveTo = routes.welcome,
  children,
}: {
  destination: string
  /** Left out when we do not know the country: a wrong number is worse than none. */
  emergencyNumber?: string
  leaveTo?: string
  /** The next check-in, shown in the top bar on every page. */
  checkInPill: ReactNode
  children: ReactNode
}) {
  const theme = useTripStore((s) => s.theme)
  const setTheme = useTripStore((s) => s.setTheme)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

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
          <p className="font-display truncate text-base leading-tight font-bold">{destination}</p>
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
        <span className="flex items-center gap-3 rounded-lg bg-bonfire-600 px-3 py-2 text-sm font-medium text-white shadow-sm">
          Today
        </span>
        <p className="px-3 pt-3 text-[11px] leading-relaxed text-slate-400">
          Safety, Money, Getting around and Meet people are still to build.
        </p>
      </nav>

      <div className="px-5 py-5 text-[11px] leading-relaxed text-slate-400">
        {emergencyNumber ? (
          <>
            <span className="flex items-center gap-1.5 font-semibold text-bonfire-700 dark:text-bonfire-300">
              <PhoneCall size={13} />
              Emergency {emergencyNumber}
            </span>
            Works with no signal
          </>
        ) : null}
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

            <div className="min-w-0 flex-1">{checkInPill}</div>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-alpine-50 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <Link
              to={leaveTo}
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-alpine-50 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Leave
            </Link>
          </div>
          <OfflineBanner />
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </div>
    </div>
  )
}
