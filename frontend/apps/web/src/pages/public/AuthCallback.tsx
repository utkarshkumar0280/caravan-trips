import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import type { LinkFailure, TripKind } from '../../lib/auth'
import { useAuthStore } from '../../store/useAuthStore'
import { routes } from '../../routes'
import { AuthCard } from './AuthCard'

/**
 * Where the emailed link lands (DESIGN.md 6.2, step 4). It signs you in and
 * sends you where you were heading, or explains why the link did not work.
 */
/** The "Solo or group?" fork after a first sign-in (DESIGN.md 4.1). */
function onboardingFor(kind: TripKind | undefined): string {
  if (kind === 'solo') return routes.soloSetup
  if (kind === 'group') return routes.newTrip
  return routes.trips
}

export function AuthCallback() {
  const consumeToken = useAuthStore((s) => s.consumeToken)
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [failure, setFailure] = useState<LinkFailure | null>(null)
  const tried = useRef(false)

  const token = params.get('token') ?? ''
  const from = (location.state as { from?: string } | null)?.from

  useEffect(() => {
    // A link is spent the first time it is used, so only ever try once.
    if (tried.current) return
    tried.current = true
    const result = consumeToken(token)
    if (!result.ok) return setFailure(result.reason)
    // Where they were heading wins. Otherwise a brand new account goes
    // straight into its onboarding, and everyone else to their trips.
    navigate(from ?? onboardingFor(result.kind), { replace: true })
  }, [consumeToken, from, navigate, token])

  if (failure === null) {
    return (
      <AuthCard title="Signing you in...">
        <p className="text-sm text-slate-500 dark:text-slate-400">This takes a moment.</p>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title={failure === 'expired' ? 'This link has expired' : 'This link no longer works'}
      lead={
        failure === 'expired'
          ? 'Links last 15 minutes, so old ones stop working. We can send a fresh one.'
          : 'It may already have been used. We can send a fresh one.'
      }
    >
      <Button variant="primary" onClick={() => navigate(routes.signIn, { state: { from } })}>
        Send a new link
      </Button>
    </AuthCard>
  )
}
