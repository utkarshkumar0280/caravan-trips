import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Sparkles, UserPlus } from 'lucide-react'
import { trip, useTripStore } from '../../store/useTripStore'
import { useAuthStore } from '../../store/useAuthStore'
import { roleOf } from '../../lib/roles'
import { Avatar } from '../../components/ui/Avatar'
import { Card } from '../../components/ui/Card'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { RoleBadge } from '../../components/RoleBadge'
import { routes } from '../../routes'
import { PublicShell } from './PublicShell'

/**
 * Starting a group trip (DESIGN.md 7.3). Two doors:
 *
 * 1. Create an account, then create the trip. You become its admin.
 * 2. Try the demo: a pretend sign-in as one of the four friends on the
 *    Himalayan trip, so the trip pages can be explored with no account.
 */
export function StartGroup() {
  const setCurrentUser = useTripStore((s) => s.setCurrentUser)
  const roles = useTripStore((s) => s.roles)
  const removed = useTripStore((s) => s.removed)
  const account = useAuthStore((s) => s.account)
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? routes.overview

  return (
    <PublicShell>
      <Link
        to={routes.start}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft size={15} />
        Back
      </Link>

      <h1 className="font-display mt-4 text-3xl font-bold">Let's get you started</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Start your own trip, or look around a trip that is already planned.
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <Card className="flex flex-col p-6">
          <UserPlus size={24} className="text-alpine-600 dark:text-alpine-300" />
          <h2 className="mt-3 text-lg font-semibold">
            {account ? 'Start a new trip' : 'New to Caravan Trips?'}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {account ? 'You' : 'Create your account, then start a trip. You'} will be its admin, so
            you can add your friends and choose who else can manage the crew.
          </p>
          <div className="flex-1" />
          {/* No `from` here: it is for the demo pages, and it would win over creating a trip. */}
          <ButtonLink
            to={account ? routes.newTrip : `${routes.signUp}?kind=group`}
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

        <Card className="p-6">
          <Sparkles size={24} className="text-bonfire-600 dark:text-bonfire-400" />
          <h2 className="mt-3 text-lg font-semibold">Try the demo trip</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {trip.trip.name}: four friends, eight days in the Himalayas. Pick who you want to be.
            This is a pretend sign-in, so you can switch person or sign out at any time.
          </p>
          <ul className="mt-4 space-y-2">
            {trip.travellers
              .filter((t) => !removed.includes(t.id))
              .map((traveller) => (
                <li key={traveller.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentUser(traveller.id)
                      navigate(from, { replace: true })
                    }}
                    className="flex w-full items-center gap-3 rounded-lg border border-alpine-100 px-3 py-2.5 text-left transition hover:border-alpine-300 hover:bg-alpine-50 dark:border-slate-800 dark:hover:border-alpine-700 dark:hover:bg-slate-800"
                  >
                    <Avatar travellerId={traveller.id} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">Continue as {traveller.shortName}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {traveller.name} · from {traveller.from}
                      </span>
                    </span>
                    <RoleBadge role={roleOf(roles, traveller.id)} />
                    <ArrowRight size={16} className="text-slate-400" />
                  </button>
                </li>
              ))}
          </ul>
        </Card>
      </div>
    </PublicShell>
  )
}
