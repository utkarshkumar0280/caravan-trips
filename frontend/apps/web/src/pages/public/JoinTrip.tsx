import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiProblem } from '../../api/client'
import { useTripChange } from '../../components/trip/useTripChange'
import { Button } from '../../components/ui/Button'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { ChoiceGroup } from '../../components/ui/ChoiceGroup'
import { formatShortDate } from '../../lib/dates'
import type { InvitePreview } from '../../sync/tripsServer'
import { useAuthStore } from '../../store/useAuthStore'
import { lookAtInvite } from '../../store/useTripsStore'
import { routes } from '../../routes'
import { AuthCard } from './AuthCard'

/**
 * `/join/:code`, where an invite link lands (DESIGN.md 7.21, ADR-0024). It says
 * which trip this is first. Opening the page never joins: only the button does.
 */
type Seen = InvitePreview | 'looking' | 'gone' | 'offline' | 'no-server'

const NOT_LISTED = 'not-listed'

export function JoinTrip() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const account = useAuthStore((s) => s.account)
  const checking = useAuthStore((s) => s.checking)
  const pretend = useAuthStore((s) => s.pretend)
  const [seen, setSeen] = useState<Seen>('looking')
  const [tries, setTries] = useState(0)
  const [whoAmI, setWhoAmI] = useState<string | null>(null)
  const { change, busy, problem } = useTripChange()
  const email = account?.email

  useEffect(() => {
    if (checking) return
    if (pretend) return setSeen('no-server')
    // Asked again after signing in: only then does the server say who is expected.
    let current = true
    setSeen('looking')
    lookAtInvite(code).then(
      (preview) => current && setSeen(preview),
      (error: unknown) =>
        current && setSeen(error instanceof ApiProblem && error.status < 500 ? 'gone' : 'offline'),
    )
    return () => {
      current = false
    }
  }, [code, email, checking, pretend, tries])

  if (seen === 'looking')
    return (
      <AuthCard title="Opening your invite...">
        <p role="status" className="text-sm text-slate-500 dark:text-slate-400">
          This takes a moment.
        </p>
      </AuthCard>
    )
  if (seen === 'offline')
    return (
      <AuthCard
        title="We could not reach Caravan"
        lead="Your invite is probably still fine. Check your connection and try again."
      >
        <Button variant="primary" onClick={() => setTries(tries + 1)}>
          Try again
        </Button>
      </AuthCard>
    )
  if (seen === 'gone' || seen === 'no-server')
    return (
      <AuthCard
        title={seen === 'gone' ? 'This invite no longer works' : 'This is the demo'}
        lead={
          seen === 'gone'
            ? 'Ask an admin of the trip for a new one.'
            : 'Invite links need the Caravan server, and this copy runs without one.'
        }
      >
        <ButtonLink to={routes.welcome}>Go to Caravan Trips</ButtonLink>
      </AuthCard>
    )

  const from = { from: routes.join(code) }
  const people = `${seen.people} ${seen.people === 1 ? 'person' : 'people'} in it so far`
  const firstName = account?.name.split(' ')[0].toLowerCase()
  const guess = seen.waitingFor.find((i) => i.name.split(' ')[0].toLowerCase() === firstName)
  const picked = whoAmI ?? guess?.id ?? NOT_LISTED

  const join = async () => {
    const trip = await change((s) => s.join(code, picked === NOT_LISTED ? null : picked))
    if (trip) navigate(routes.trip(trip.id), { replace: true })
  }

  return (
    <AuthCard
      title={`Join ${seen.tripName}`}
      lead={
        <>
          {seen.invitedBy} invited you. {seen.destination ? `${seen.destination}, ` : ''}
          {formatShortDate(seen.startDate)} to {formatShortDate(seen.endDate)}, {people}.
        </>
      }
    >
      {seen.alreadyIn ? (
        <ButtonLink to={routes.trip(seen.alreadyIn)} variant="primary">
          You are in. Open the trip
        </ButtonLink>
      ) : account ? (
        <div className="space-y-5">
          {seen.waitingFor.length ? (
            <ChoiceGroup
              name="who"
              legend="Did someone add your name already?"
              options={[
                ...seen.waitingFor.map((i) => ({ value: i.id, label: `Yes, I am ${i.name}` })),
                { value: NOT_LISTED, label: 'No, my name is not here' },
              ]}
              value={picked}
              onChange={setWhoAmI}
            />
          ) : null}
          <Button variant="primary" disabled={busy} onClick={() => void join()}>
            Join trip
          </Button>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            You'll join as crew, as {account.name}.
          </p>
          {problem ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {problem}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <ButtonLink to={`${routes.signUp}?kind=group`} state={from} variant="primary">
            Create an account to join
          </ButtonLink>
          <ButtonLink to={routes.signIn} state={from}>
            I have an account
          </ButtonLink>
        </div>
      )}
    </AuthCard>
  )
}
