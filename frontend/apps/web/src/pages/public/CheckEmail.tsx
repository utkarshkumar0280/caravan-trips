import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { LINK_TTL_MINUTES, maskEmail, resendWaitSeconds } from '../../lib/auth'
import { useAuthStore } from '../../store/useAuthStore'
import { routes } from '../../routes'
import { AuthCard } from './AuthCard'

/**
 * "Check your email" (DESIGN.md 7.4). The same screen whether the address has
 * an account or not, so trying addresses here tells you nothing.
 */
export function CheckEmail() {
  const pending = useAuthStore((s) => s.pending)
  const resend = useAuthStore((s) => s.resend)
  const clearPending = useAuthStore((s) => s.clearPending)
  const pretend = useAuthStore((s) => s.pretend)
  const sendProblem = useAuthStore((s) => s.sendProblem)
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [wait, setWait] = useState(() => resendWaitSeconds(pending, Date.now()))

  // Tick the "Send it again" countdown down to zero.
  useEffect(() => {
    if (!pending) return
    setWait(resendWaitSeconds(pending, Date.now()))
    const timer = setInterval(() => {
      const left = resendWaitSeconds(pending, Date.now())
      setWait(left)
      if (left === 0) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [pending])

  // Landing here with nothing waiting (a refresh, a bookmark): start again.
  if (!pending) return <Navigate to={routes.signIn} replace />

  return (
    <AuthCard
      title={sendProblem ? 'We could not send your link' : 'Check your email'}
      lead={
        sendProblem ?? (
          <>
            We sent a link to <span className="font-medium">{maskEmail(pending.email)}</span>. It
            works for {LINK_TTL_MINUTES} minutes.
          </>
        )
      }
    >
      <div className="flex flex-wrap gap-2">
        {sendProblem ? null : (
          <a href={`mailto:${pending.email}`}>
            <Button variant="primary" icon={<Mail size={15} />}>
              Open my email app
            </Button>
          </a>
        )}
        <Button onClick={() => resend()} disabled={wait > 0}>
          {wait > 0 ? `Send it again in ${wait}s` : 'Send it again'}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            clearPending()
            navigate(routes.signIn, { state: { from } })
          }}
        >
          Use a different email
        </Button>
      </div>

      {/* With no server nothing is really sent. This stands in for the link in
          the email, so the whole flow can be clicked through offline. */}
      {pretend ? (
        <div className="mt-6 border-t border-dashed border-alpine-200 pt-4 dark:border-slate-700">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No email is really sent yet. This is the link it would hold:
          </p>
          <Link
            to={`${routes.authCallback}?token=${pending.token}`}
            state={{ from }}
            className="mt-1 inline-block text-sm font-medium text-alpine-700 hover:underline dark:text-alpine-300"
          >
            Sign me in
          </Link>
        </div>
      ) : null}
    </AuthCard>
  )
}
