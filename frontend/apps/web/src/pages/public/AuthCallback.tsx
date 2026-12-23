import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { rememberWhereTo, takeWhereTo } from '../../lib/afterSignIn'
import type { TripKind } from '../../lib/auth'
import { useAuthStore, type OpenedLink } from '../../store/useAuthStore'
import { routes } from '../../routes'
import { AuthCard } from './AuthCard'

/**
 * Where the emailed link lands (DESIGN.md 6.2, step 4). It signs you in and
 * sends you where you were heading, or explains why the link did not work.
 */
type Failure = Extract<OpenedLink, { ok: false }>['reason']

const EXPLAIN: Record<Failure, { title: string; lead: string }> = {
  expired: {
    title: 'This link has expired',
    lead: 'Links last 15 minutes, so old ones stop working. We can send a fresh one.',
  },
  unknown: {
    title: 'This link no longer works',
    lead: 'It may already have been used. We can send a fresh one.',
  },
  offline: {
    title: 'We could not reach Caravan',
    lead: 'Your link is probably still fine. Check your connection and try it again.',
  },
}

/** The "Solo or group?" fork after a first sign-in (DESIGN.md 4.1). */
function onboardingFor(kind: TripKind | undefined): string {
  if (kind === 'solo') return routes.soloSetup
  if (kind === 'group') return routes.newTrip
  return routes.trips
}

export function AuthCallback() {
  const openLink = useAuthStore((s) => s.openLink)
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [failure, setFailure] = useState<Failure | null>(null)
  const tried = useRef(false)

  const token = params.get('token') ?? ''
  const from = useRef((location.state as { from?: string } | null)?.from)

  useEffect(() => {
    // A link is spent the first time it is used, so only ever try once.
    if (tried.current) return
    tried.current = true
    // The note is read either way, so an old one never lingers.
    const noted = takeWhereTo()
    const goTo = (from.current ??= noted)
    openLink(token, (result) => {
      if (!result.ok) {
        // They will try this same link again, so leave the note for next time.
        if (result.reason === 'offline') rememberWhereTo(goTo)
        return setFailure(result.reason)
      }
      // Where they were heading wins. Otherwise a brand new account goes
      // straight into its onboarding, and everyone else to their trips.
      navigate(goTo ?? onboardingFor(result.kind), { replace: true })
    })
  }, [openLink, navigate, token])

  if (failure === null) {
    return (
      <AuthCard title="Signing you in...">
        <p className="text-sm text-slate-500 dark:text-slate-400">This takes a moment.</p>
      </AuthCard>
    )
  }

  return (
    <AuthCard title={EXPLAIN[failure].title} lead={EXPLAIN[failure].lead}>
      {failure === 'offline' ? (
        <Button variant="primary" onClick={() => window.location.reload()}>
          Try the link again
        </Button>
      ) : (
        <Button
          variant="primary"
          onClick={() => navigate(routes.signIn, { state: { from: from.current } })}
        >
          Send a new link
        </Button>
      )}
    </AuthCard>
  )
}
