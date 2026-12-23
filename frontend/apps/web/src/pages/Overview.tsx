import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  Flame,
  MapPin,
  Quote,
  Snowflake,
  Thermometer,
  Ticket,
  Wallet,
} from 'lucide-react'
import { trip } from '../store/useTripStore'
import { useChecklistProgress, useLedger } from '../store/selectors'
import { daysUntil, formatShortDate } from '../lib/dates'
import { formatMoney, formatMoneyShort } from '../lib/money'
import { Avatar } from '../components/ui/Avatar'
import { Badge, Card, EmptyState, SectionHeader } from '../components/ui/Card'
import { ProgressBar } from '../components/ui/ProgressBar'
import { CommentThread } from '../components/CommentThread'
import { routes } from '../routes'

export function Overview() {
  const countdown = daysUntil(trip.trip.startDate)
  const ledger = useLedger()
  const checklist = useChecklistProgress()
  const booked = trip.bookings.filter((b) => b.status === 'booked')
  const toBook = trip.bookings.filter((b) => b.status === 'to-book')

  return (
    <div className="space-y-6">
      <Hero countdown={countdown} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<Wallet size={16} />}
          label="Spent so far"
          value={formatMoney(ledger.totalPaid)}
          hint={`${formatMoneyShort(ledger.totalPlanned)} more planned`}
          to={routes.expenses}
        />
        <StatCard
          icon={<Ticket size={16} />}
          label="Bookings"
          value={`${booked.length} done`}
          hint={`${toBook.length} still to book`}
          to={routes.bookings}
          urgent={toBook.length > 0}
        />
        <StatCard
          icon={<CheckSquare size={16} />}
          label="Checklist"
          value={`${checklist.done} / ${checklist.total}`}
          hint="ticks across the crew"
          to={routes.checklists}
        />
        <StatCard
          icon={<MapPin size={16} />}
          label="Route"
          value="8 days"
          hint="Chandigarh to Chandigarh"
          to={routes.itinerary}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <BookFirst />
          <SeasonNotes />
        </div>
        <div className="space-y-6">
          <TripShape />
          <Card className="p-5">
            <SectionHeader title="Crew wall" subtitle="Say what you think, everyone sees it here." />
            <CommentThread
              targetType="general"
              targetId="overview"
              placeholder="Thoughts on the plan? Something we have missed?"
            />
          </Card>
        </div>
      </div>
    </div>
  )
}

function Hero({ countdown }: { countdown: number }) {
  return (
    <Card className="overflow-hidden border-0 bg-gradient-to-br from-alpine-900 via-alpine-800 to-alpine-950 text-white">
      <div className="relative px-6 py-8 sm:px-8 sm:py-10">
        <Snowflake
          size={200}
          className="pointer-events-none absolute -top-10 -right-10 text-white/5"
          aria-hidden
        />
        <p className="text-xs font-semibold tracking-[0.2em] text-alpine-200 uppercase">
          {trip.trip.tagline}
        </p>
        <h1 className="font-display mt-2 text-3xl leading-tight font-bold sm:text-4xl">
          {trip.trip.name}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-alpine-100">{trip.trip.summary}</p>

        <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4">
          <div>
            <p className="text-3xl font-bold">{countdown > 0 ? countdown : 0}</p>
            <p className="text-xs text-alpine-200">
              {countdown > 0 ? 'days to go' : countdown === 0 ? 'today!' : 'under way'}
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold">
              {formatShortDate(trip.trip.startDate)} to {formatShortDate(trip.trip.endDate)}
            </p>
            <p className="text-xs text-alpine-200">8 days, 2 long drives</p>
          </div>
          <div>
            <div className="flex -space-x-2">
              {trip.travellers.map((traveller) => (
                <Avatar key={traveller.id} travellerId={traveller.id} size="md" ring />
              ))}
            </div>
            <p className="mt-1.5 text-xs text-alpine-200">
              {trip.travellers.map((t) => t.shortName).join(', ')}
            </p>
          </div>
        </div>
      </div>
    </Card>
  )
}

function StatCard({
  icon,
  label,
  value,
  hint,
  to,
  urgent,
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint: string
  to: string
  urgent?: boolean
}) {
  return (
    <Link to={to}>
      <Card interactive className="h-full p-4">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span className="text-alpine-600 dark:text-alpine-300">{icon}</span>
          {label}
        </div>
        <p className="mt-2 text-xl font-semibold">{value}</p>
        <p
          className={
            urgent
              ? 'mt-0.5 text-xs font-medium text-bonfire-600 dark:text-bonfire-300'
              : 'mt-0.5 text-xs text-slate-500 dark:text-slate-400'
          }
        >
          {hint}
        </p>
      </Card>
    </Link>
  )
}

function BookFirst() {
  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Flame size={18} />}
        title="Book these first"
        subtitle="Rajiv's order of attack. Everything else can wait."
      />
      <ol className="space-y-3">
        {trip.toBookFirst
          .slice()
          .sort((a, b) => a.priority - b.priority)
          .map((item) => (
            <li key={item.id} className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-bonfire-500 text-xs font-bold text-white">
                {item.priority}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{item.title}</p>
                  <Badge tone="amber">{item.deadline}</Badge>
                </div>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.why}
                </p>
              </div>
            </li>
          ))}
      </ol>
      <Link
        to={routes.bookings}
        className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-alpine-700 hover:text-alpine-900 dark:text-alpine-300"
      >
        See every booking <ArrowRight size={14} />
      </Link>
    </Card>
  )
}

function SeasonNotes() {
  const notes = [
    {
      icon: <Thermometer size={16} />,
      title: 'Cold, and colder at night',
      body: 'Kasol sits around 2 to 10 degrees in late December; the trek night and Sissu go below freezing. Layers matter more than one thick jacket.',
    },
    {
      icon: <Snowflake size={16} />,
      title: 'Snow decides the plan',
      body: 'The Malana road, the Barshaini road and the Atal Tunnel can all shut at short notice. Every day in this plan has a Plan B for exactly that reason.',
    },
    {
      icon: <AlertTriangle size={16} />,
      title: 'Daylight runs out at 17:15',
      body: 'Hill driving after dark is the single biggest avoidable risk on this trip. The 21 Dec arrival is the one exception and it is planned around.',
    },
  ]

  return (
    <Card className="p-5">
      <SectionHeader title="What peak winter means here" subtitle="The things that actually shape the week." />
      <ul className="space-y-3">
        {notes.map((note) => (
          <li key={note.title} className="flex gap-3">
            <span className="mt-0.5 text-alpine-600 dark:text-alpine-300">{note.icon}</span>
            <div>
              <p className="text-sm font-medium">{note.title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {note.body}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex gap-3 rounded-lg bg-alpine-50 p-3 dark:bg-slate-800">
        <Quote size={16} className="mt-0.5 shrink-0 text-alpine-500" />
        <p className="text-sm text-slate-600 italic dark:text-slate-300">
          Weather decides the plan, not the itinerary. That is why 28 Dec is a buffer and not a
          sightseeing day.
        </p>
      </div>
    </Card>
  )
}

function TripShape() {
  const ledger = useLedger()
  const perPersonAverage = Math.round(
    Object.values(ledger.perPerson).reduce((sum, p) => sum + p.total, 0) / trip.trip.crewSize,
  )

  return (
    <Card className="p-5">
      <SectionHeader title="Where the money goes" subtitle="Paid plus planned, per person on average." />
      {ledger.totalPaid + ledger.totalPlanned === 0 ? (
        <EmptyState title="Nothing logged yet" hint="Add your first expense to see the shape of the trip." />
      ) : (
        <>
          <p className="text-2xl font-semibold">{formatMoney(perPersonAverage)}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            average per person, including return travel estimates
          </p>
          <ProgressBar
            className="mt-3"
            value={ledger.totalPaid}
            secondary={ledger.totalPlanned}
            max={ledger.totalPaid + ledger.totalPlanned}
          />
          <div className="mt-2 flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-alpine-600" />
              Paid {formatMoneyShort(ledger.totalPaid)}
            </span>
            <span>
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-alpine-300" />
              Planned {formatMoneyShort(ledger.totalPlanned)}
            </span>
          </div>
          <Link
            to={routes.expenses}
            className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-alpine-700 hover:text-alpine-900 dark:text-alpine-300"
          >
            Open the tracker <ArrowRight size={14} />
          </Link>
        </>
      )}
    </Card>
  )
}
