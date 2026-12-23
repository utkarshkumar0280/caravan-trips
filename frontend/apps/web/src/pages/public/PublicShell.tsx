import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Compass, Moon, Sun } from 'lucide-react'
import { useEffect } from 'react'
import { useTripStore } from '../../store/useTripStore'
import { useAuthStore } from '../../store/useAuthStore'
import { routes } from '../../routes'

/** The frame around the pages you see before signing in: logo, theme switch, footer. */
export function PublicShell({ children }: { children: ReactNode }) {
  const theme = useTripStore((s) => s.theme)
  const setTheme = useTripStore((s) => s.setTheme)
  const pretend = useAuthStore((s) => s.pretend)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-5">
        <Link to={routes.welcome} className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-alpine-800 text-white">
            <Compass size={18} />
          </span>
          <span className="font-display text-lg font-bold">Caravan Trips</span>
        </Link>
        <div className="flex-1" />
        <AccountLink />
        <button
          type="button"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-alpine-100 dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12">{children}</main>

      <footer className="mx-auto w-full max-w-6xl px-4 pt-4 pb-8 text-xs text-slate-400">
        Caravan Trips · a learning project{pretend ? ' · everything is saved on this device only' : ''}
      </footer>
    </div>
  )
}

/**
 * The way back in for someone who already has an account (DESIGN.md 7.1).
 * It stays out of the way on the sign-in screens themselves.
 */
function AccountLink() {
  const account = useAuthStore((s) => s.account)
  const { pathname } = useLocation()
  if (pathname.startsWith(routes.signIn) || pathname.startsWith(routes.signUp)) return null

  const [to, label] = account ? [routes.trips, 'Your trips'] : [routes.signIn, 'Sign in']
  return (
    <Link
      to={to}
      className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-alpine-50 hover:text-alpine-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
    >
      {label}
    </Link>
  )
}
