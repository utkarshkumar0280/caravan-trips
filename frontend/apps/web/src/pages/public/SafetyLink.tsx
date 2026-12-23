import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ApiProblem } from '../../api/client'
import { Button } from '../../components/ui/Button'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { GRACE_MINUTES } from '../../lib/checkIns'
import { formatShortDate } from '../../lib/dates'
import type { SafetyPreview } from '../../sync/tripsServer'
import { useAuthStore } from '../../store/useAuthStore'
import { askServer } from '../../store/useTripsStore'
import { routes } from '../../routes'
import { AuthCard } from './AuthCard'

/**
 * `/safety/:code`, the link a traveller sends to their mother (ADR-0010). It says in
 * plain words what she would get. Opening it does nothing: only the button does.
 */
export function SafetyLink() {
  const { code = '' } = useParams()
  const { account, checking, pretend } = useAuthStore()
  const [seen, setSeen] = useState<SafetyPreview | 'looking' | 'gone' | 'offline'>('looking')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tries, setTries] = useState(0)
  const email = account?.email

  useEffect(() => {
    if (checking) return
    let current = true
    setSeen('looking')
    askServer((s) => s.lookAtSafetyLink(code)).then(
      (preview) => current && setSeen(preview),
      (error: unknown) =>
        current &&
        setSeen(
          pretend || (error instanceof ApiProblem && error.status < 500) ? 'gone' : 'offline',
        ),
    )
    return () => {
      current = false
    }
  }, [code, email, checking, pretend, tries])

  if (seen === 'looking')
    return (
      <AuthCard title="One moment...">
        <p role="status" className="text-sm text-slate-500 dark:text-slate-400">
          Looking up who sent you this.
        </p>
      </AuthCard>
    )
  if (seen === 'offline')
    return (
      <AuthCard
        title="We could not reach Caravan"
        lead="The link is probably fine. Check your connection and try again."
      >
        <Button variant="primary" onClick={() => setTries(tries + 1)}>
          Try again
        </Button>
      </AuthCard>
    )
  if (seen === 'gone')
    return (
      <AuthCard
        title="This link does not work any more"
        lead="The trip may be over, or someone used the link already. Ask the person who sent it for a new one."
      >
        <ButtonLink to={routes.welcome}>Go to Caravan Trips</ButtonLink>
      </AuthCard>
    )

  const { traveller, state } = seen
  const from = { from: routes.safetyLink(code) }
  const trip = `${seen.destination ? `to ${seen.destination}, ` : ''}${formatShortDate(seen.startDate)} to ${formatShortDate(seen.endDate)}`

  if (state === 'own')
    return (
      <AuthCard
        title="This link is not for you"
        lead="It is for the person you picked. Copy it and send it to them."
      >
        <ButtonLink to={routes.trips}>Your trips</ButtonLink>
      </AuthCard>
    )
  if (state === 'yours')
    return (
      <AuthCard
        title={`You look out for ${traveller}`}
        lead={`If ${traveller} misses a check-in, we email ${email}. You don't have to do anything until then.`}
      >
        <ButtonLink to={routes.trips}>See it, or stop it</ButtonLink>
      </AuthCard>
    )

  const yes = async () => {
    setBusy(true)
    setProblem(null)
    try {
      setSeen(await askServer((s) => s.sayYes(code)))
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That did not work. Please try again.')
    }
    setBusy(false)
  }

  return (
    <AuthCard
      title={`${traveller} would like you to be their safety contact`}
      lead={`${traveller} is going on a trip: ${trip}.`}
    >
      <ul className="mb-5 list-disc space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
        <li>
          {traveller} promises to check in at set times. If they don't, you get one email, within{' '}
          {GRACE_MINUTES} minutes.
        </li>
        <li>
          It says what you can do
          {seen.seesPlan ? ', and where they planned to be that day' : ''}.
        </li>
        <li>As soon as they are fine, you get another one. You can stop at any time.</li>
      </ul>
      {account ? (
        <>
          <Button variant="primary" disabled={busy} onClick={() => void yes()}>
            Yes, email me
          </Button>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Emails go to {account.email}.
          </p>
          {problem ? (
            <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
              {problem}
            </p>
          ) : null}
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <ButtonLink to={routes.signUp} state={from} variant="primary">
            Make a free account to say yes
          </ButtonLink>
          <ButtonLink to={routes.signIn} state={from}>
            I have an account
          </ButtonLink>
        </div>
      )}
    </AuthCard>
  )
}
