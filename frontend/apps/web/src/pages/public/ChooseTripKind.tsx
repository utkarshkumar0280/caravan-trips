import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Users, User } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { routes } from '../../routes'
import { PublicShell } from './PublicShell'

/**
 * "Are you planning a solo trip or a group trip?" (DESIGN.md 7.2).
 *
 * The answer only picks where you start. A solo trip can invite friends later
 * and becomes a group trip then (ADR-0021), so nothing here is final.
 */
const CHOICES = [
  {
    to: routes.startSolo,
    icon: User,
    tile: 'bg-bonfire-100 text-bonfire-700 dark:bg-bonfire-900/40 dark:text-bonfire-200',
    title: 'A solo trip',
    points: [
      'Check in so people know you are safe',
      'Arrival plans with a fair taxi price',
      'A budget built for one',
      'Ways to meet other travellers',
    ],
  },
  {
    to: routes.startGroup,
    icon: Users,
    tile: 'bg-alpine-100 text-alpine-800 dark:bg-alpine-900/50 dark:text-alpine-200',
    title: 'A group trip',
    points: [
      'One plan the whole crew can see',
      'Split costs to the last paisa',
      'Admins add people, like a WhatsApp group',
      'Shared checklists so nobody forgets the permits',
    ],
  },
]

export function ChooseTripKind() {
  return (
    <PublicShell>
      <Link
        to={routes.welcome}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft size={15} />
        Back
      </Link>

      <h1 className="font-display mt-4 text-3xl font-bold">
        Are you planning a solo trip or a group trip?
      </h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        This only picks where you start. You can invite friends to a solo trip later.
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        {CHOICES.map(({ to, icon: Icon, tile, title, points }) => (
          <Link key={to} to={to} className="group focus-visible:outline-2 focus-visible:outline-offset-2">
            <Card interactive className="flex h-full flex-col p-6">
              <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${tile}`}>
                <Icon size={24} />
              </span>
              <h2 className="font-display mt-4 text-xl font-bold">{title}</h2>
              <ul className="mt-3 space-y-1.5">
                {points.map((point) => (
                  <li key={point} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <Check size={15} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    {point}
                  </li>
                ))}
              </ul>
              <div className="flex-1" />
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-alpine-700 dark:text-alpine-300">
                Start here
                <ArrowRight size={15} className="transition group-hover:translate-x-0.5" />
              </span>
            </Card>
          </Link>
        ))}
      </div>
    </PublicShell>
  )
}
