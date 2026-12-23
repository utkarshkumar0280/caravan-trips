import { Link } from 'react-router-dom'
import { ArrowLeft, Compass, UserPlus } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { useAuthStore } from '../../store/useAuthStore'
import { routes } from '../../routes'
import { PublicShell } from './PublicShell'

/**
 * Starting a solo trip (DESIGN.md 7.3). A real solo trip needs an account from
 * the start, because the check-in alerts have to reach someone. The demo needs
 * no account, and neither does trying the setup.
 */
export function StartSolo() {
  const account = useAuthStore((s) => s.account)
  return (
    <PublicShell>
      <Link
        to={routes.start}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft size={15} />
        Back
      </Link>

      <h1 className="font-display mt-4 text-3xl font-bold">Travelling on your own</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Travelling alone works best when someone knows your plan.
        {account ? null : ' That needs an account.'}
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <Card className="flex flex-col p-6">
          <UserPlus size={24} className="text-bonfire-600 dark:text-bonfire-400" />
          <h2 className="mt-3 text-lg font-semibold">Plan a new solo trip</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {account ? 'Tell' : 'Create your account, then tell'} us where you are going. Your
            check-ins go to the people you choose, so a real solo trip needs an account from the
            start.
          </p>
          <div className="flex-1" />
          <ButtonLink
            to={account ? routes.soloSetup : `${routes.signUp}?kind=solo`}
            className="mt-6 self-start"
            variant="primary"
          >
            {account ? 'Start planning' : 'Create an account'}
          </ButtonLink>
          {account ? null : (
            <p className="mt-2 text-xs text-slate-400">
              We email you a link to sign in. No password to pick.
            </p>
          )}
        </Card>

        <Card className="flex flex-col p-6">
          <Compass size={24} className="text-alpine-600 dark:text-alpine-300" />
          <h2 className="mt-3 text-lg font-semibold">Try the demo</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Five days in Rishikesh, already planned. Look around with no account: today's plan, the
            check-in card and the budget for one.
          </p>
          <div className="flex-1" />
          <div className="mt-6 flex flex-wrap gap-2">
            <ButtonLink to={routes.solo} variant="primary">
              Open the solo demo
            </ButtonLink>
            <ButtonLink to={routes.soloSetup} variant="ghost">
              Try the setup without an account
            </ButtonLink>
          </div>
        </Card>
      </div>
    </PublicShell>
  )
}
