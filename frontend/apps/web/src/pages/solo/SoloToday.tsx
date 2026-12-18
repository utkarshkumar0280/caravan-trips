import { Link } from 'react-router-dom'
import { BedDouble, Bot, CircleCheck, Clock, Lightbulb, MapPin, ShieldCheck, Wallet } from 'lucide-react'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { SOLO_DEMO_TODAY, soloTripSeed } from '../../data/soloTrip'
import { useSoloStore } from '../../store/useSoloStore'
import { checkInStatus, nextCheckIn } from '../../lib/checkIns'
import { budgetPicture } from '../../lib/soloMoney'
import { formatShortDate, formatTime } from '../../lib/dates'
import { formatMoney } from '../../lib/money'

/*
  Today: the one screen a solo traveller opens most. Four questions, top to
  bottom, in the order they matter on the road:

  1. Am I safe, and does someone know? (check-in card, first and biggest)
  2. What am I doing today, and where do I sleep tonight?
  3. How much can I still spend today?
  4. Anything Caravan suggests? (the AI drafts; you confirm, ADR-0019)
*/

export function SoloToday() {
  const now = useSoloStore((s) => s.now)
  const checkIns = useSoloStore((s) => s.checkIns)
  const spends = useSoloStore((s) => s.spends)
  const aiDraft = useSoloStore((s) => s.aiDraft)
  const setup = useSoloStore((s) => s.setup)
  const checkIn = useSoloStore((s) => s.checkIn)
  const confirmDraft = useSoloStore((s) => s.confirmDraft)
  const dismissDraft = useSoloStore((s) => s.dismissDraft)
  const contacts = useSoloStore((s) => s.contacts)
  const contactCount = contacts.length
  const contactNames = contactCount ? contacts.map((c) => c.name).join(' and ') : 'the people who care'

  const trip = soloTripSeed
  const today = trip.days.find((d) => d.date === SOLO_DEMO_TODAY) ?? trip.days[0]
  const dayNumber = trip.days.indexOf(today) + 1
  const next = nextCheckIn(checkIns, new Date(now))
  const status = next ? checkInStatus(next, new Date(now)) : null
  const money = budgetPicture(trip.dailyBudget, trip.startDate, trip.endDate, spends, SOLO_DEMO_TODAY)

  return (
    <div className="space-y-6">
      {setup ? (
        <p className="rounded-card border border-bonfire-200 bg-bonfire-50 px-4 py-3 text-sm text-bonfire-800 dark:border-bonfire-900 dark:bg-bonfire-900/30 dark:text-bonfire-200">
          Thanks, your answers for {setup.destination} are saved in this tab. Turning them into a plan needs
          the AI, which comes later, so below is the Rishikesh demo.
        </p>
      ) : null}

      <div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Day {dayNumber} of {trip.days.length} · {formatShortDate(today.date)}
        </p>
        <h1 className="font-display mt-1 text-3xl font-bold">{today.title}</h1>
      </div>

      {next && status ? (
        <Card
          className={
            status === 'due'
              ? 'border-bonfire-300 bg-bonfire-50 p-5 dark:border-bonfire-800 dark:bg-bonfire-900/20'
              : 'p-5'
          }
        >
          <div className="flex flex-wrap items-center gap-4">
            <ShieldCheck size={28} className="shrink-0 text-bonfire-600 dark:text-bonfire-400" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {status === 'due' ? `Check-in due: ${next.label}` : `Next check-in at ${formatTime(next.at)}`}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {status === 'due'
                  ? `It was due at ${formatTime(next.at)}. Tap below so ${contactNames} ${contactCount === 1 ? 'is' : 'are'} not worried.`
                  : next.label}
              </p>
            </div>
            {status === 'due' ? (
              <Button variant="primary" icon={<CircleCheck size={16} />} onClick={() => checkIn(next.id)}>
                I'm OK
              </Button>
            ) : (
              <Link to="/solo/safety" className="text-sm font-medium text-alpine-700 hover:underline dark:text-alpine-300">
                See all check-ins
              </Link>
            )}
          </div>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <SectionHeader title="Today's plan" icon={<Clock size={18} />} />
          <ol className="space-y-3">
            {today.plan.map((item) => (
              <li key={item.time + item.title} className="flex gap-3">
                <span className="w-12 shrink-0 text-sm font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {item.time}
                </span>
                <span>
                  <span className="block font-medium">{item.title}</span>
                  {item.note ? <span className="block text-sm text-slate-500 dark:text-slate-400">{item.note}</span> : null}
                </span>
              </li>
            ))}
          </ol>
          {today.soloTip ? (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-alpine-50 p-3 text-sm dark:bg-slate-800">
              <Lightbulb size={16} className="mt-0.5 shrink-0 text-amber-500" />
              {today.soloTip}
            </p>
          ) : null}
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <BedDouble size={16} className="text-alpine-600 dark:text-alpine-300" />
            Tonight: {today.stayName}, {today.stayArea}
          </p>
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <SectionHeader title="Money today" icon={<Wallet size={18} />} />
            <p className="text-2xl font-bold tabular-nums">{formatMoney(Math.max(0, money.todayLeft))}</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              left of {formatMoney(trip.dailyBudget)} for today
            </p>
            <ProgressBar className="mt-3" value={money.todaySpent} max={trip.dailyBudget} tone="pine" />
            <Link to="/solo/money" className="mt-3 inline-block text-sm font-medium text-alpine-700 hover:underline dark:text-alpine-300">
              See the whole trip
            </Link>
          </Card>

          <Card className="p-5">
            <SectionHeader
              title="Caravan suggests"
              icon={<Bot size={18} />}
              action={<Badge tone="violet">AI draft</Badge>}
            />
            {aiDraft === 'waiting' ? (
              <>
                <p className="text-sm">
                  Tomorrow afternoon is free after rafting. Another solo traveller is sharing a taxi to the
                  cafe street at 3 PM. Join them and split the fare?
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Nothing changes until you press Confirm.
                </p>
                <div className="mt-3 flex gap-2">
                  <Button variant="primary" size="sm" onClick={confirmDraft}>
                    Confirm
                  </Button>
                  <Button variant="ghost" size="sm" onClick={dismissDraft}>
                    Not now
                  </Button>
                </div>
              </>
            ) : aiDraft === 'confirmed' ? (
              <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
                <CircleCheck size={16} />
                Added to tomorrow: shared taxi at 3 PM.
              </p>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">No more suggestions for today.</p>
            )}
          </Card>
        </div>
      </div>

      <Card className="p-5">
        <SectionHeader title="The whole trip" icon={<MapPin size={18} />} />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {trip.days.map((day, index) => (
            <li
              key={day.id}
              className={
                day.id === today.id
                  ? 'rounded-lg border-2 border-alpine-600 p-3 dark:border-alpine-400'
                  : 'rounded-lg border border-alpine-100 p-3 dark:border-slate-800'
              }
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Day {index + 1} · {formatShortDate(day.date)}
              </p>
              <p className="mt-1 text-sm font-medium">{day.title}</p>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}
