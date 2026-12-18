import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Compass, Sparkles, UserPlus } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { soloTripSeed } from '../../data/soloTrip'
import { useSoloStore } from '../../store/useSoloStore'
import { PublicShell } from './PublicShell'

/*
  Where "A solo trip" leads. Same two doors as the group side:

  1. New here: a real solo trip needs an account (decided Dec 18), so the
     plan, contacts and email alerts are saved. Sign-up comes with onboarding;
     until then the setup questions can be tried without saving.
  2. Try the solo demo: five days in Rishikesh, so every solo screen has
     something real-looking to show.
*/

export function SoloStart() {
  const navigate = useNavigate()
  const resetDemo = useSoloStore((s) => s.resetDemo)

  return (
    <PublicShell>
      <Link
        to="/start"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft size={15} />
        Back
      </Link>

      <h1 className="font-display mt-4 text-3xl font-bold">Travelling on your own</h1>
      <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">
        When you travel alone, you do every job yourself: the plan, the money, the safety. Caravan
        takes some of that weight, and someone back home always knows you are fine.
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <Card className="flex flex-col p-6">
          <UserPlus size={24} className="text-alpine-600 dark:text-alpine-300" />
          <h2 className="mt-3 text-lg font-semibold">Plan a new solo trip</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            You need an account to plan a real solo trip, so your plan and contacts are saved and
            check-in alerts can be emailed. Sign-up comes with onboarding. Until then you can try the
            few setup questions without saving anything.
          </p>
          <div className="flex-1" />
          <Button variant="primary" className="mt-6 self-start" disabled>
            Create an account (coming with onboarding)
          </Button>
          <Button variant="ghost" className="mt-2 self-start" onClick={() => navigate('/solo/setup')}>
            Try the setup without an account
          </Button>
        </Card>

        <Card className="flex flex-col p-6">
          <Sparkles size={24} className="text-bonfire-600 dark:text-bonfire-400" />
          <h2 className="mt-3 text-lg font-semibold">Try the solo demo</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {soloTripSeed.name}: five days, 26 to 30 Dec. The demo pretends it is 1:10 PM on day 2, so
            you can see a check-in that is due right now.
          </p>
          <div className="mt-4 rounded-lg bg-alpine-50 p-3 text-sm dark:bg-slate-800">
            <p className="flex items-center gap-2 font-medium">
              <Compass size={16} className="text-alpine-600 dark:text-alpine-300" />
              {soloTripSeed.destination}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              All prices and places in the demo are made up.
            </p>
          </div>
          <div className="flex-1" />
          <Button
            variant="primary"
            className="mt-6 self-start"
            icon={<ArrowRight size={16} />}
            onClick={() => {
              resetDemo()
              navigate('/solo')
            }}
          >
            Open the solo demo
          </Button>
        </Card>
      </div>
    </PublicShell>
  )
}
