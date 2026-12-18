import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, User, Users } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { PublicShell } from './PublicShell'

/*
  The first question after "Get started": solo trip or group trip?

  Why ask at all, when a solo trip is just a trip with a crew of one
  (ADR-0021)? Because the FIRST screens a person needs are different. Alone,
  you want safety and an arrival plan before anything else. With friends, you
  want to add your crew and agree on money. The answer only picks where you
  start; you can invite friends to a solo trip later and it becomes a group trip.
*/

const CHOICES = [
  {
    to: '/start/solo',
    icon: User,
    title: 'A solo trip',
    lead: 'Just me. Help me feel safe and do everything on my own.',
    points: [
      'Check-ins so someone always knows you are fine',
      'A plan for every arrival, with the fair taxi price',
      'A budget for one, and what being alone costs extra',
      'Easy ways to meet other travellers, if you want to',
    ],
    tone: 'bonfire',
  },
  {
    to: '/start/group',
    icon: Users,
    title: 'A group trip',
    lead: 'Two or more of us. Help us plan together and split fairly.',
    points: [
      'One plan the whole crew can see and edit',
      'Split costs and settle up to the last paisa',
      'Admins add people, like a WhatsApp group',
      'Shared checklists so nobody forgets the permits',
    ],
    tone: 'alpine',
  },
] as const

export function ChooseTripKind() {
  const location = useLocation()

  return (
    <PublicShell>
      <Link
        to="/welcome"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft size={15} />
        Back
      </Link>

      <h1 className="font-display mt-4 text-3xl font-bold">Are you planning a solo trip or a group trip?</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        This only picks where you start. You can invite friends to a solo trip at any time.
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        {CHOICES.map(({ to, icon: Icon, title, lead, points, tone }) => (
          <Link
            key={to}
            to={to}
            state={location.state}
            className="group rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-alpine-700"
          >
            <Card interactive className="flex h-full flex-col p-6">
              <span
                className={
                  tone === 'bonfire'
                    ? 'flex h-11 w-11 items-center justify-center rounded-xl bg-bonfire-100 text-bonfire-700 dark:bg-bonfire-900/40 dark:text-bonfire-300'
                    : 'flex h-11 w-11 items-center justify-center rounded-xl bg-alpine-100 text-alpine-800 dark:bg-alpine-900/50 dark:text-alpine-200'
                }
              >
                <Icon size={22} />
              </span>
              <h2 className="mt-4 text-xl font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{lead}</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                {points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <Check size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    {point}
                  </li>
                ))}
              </ul>
              <div className="flex-1" />
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-alpine-700 group-hover:text-alpine-900 dark:text-alpine-300 dark:group-hover:text-white">
                Plan {title.toLowerCase()}
                <ArrowRight size={16} />
              </span>
            </Card>
          </Link>
        ))}
      </div>
    </PublicShell>
  )
}
