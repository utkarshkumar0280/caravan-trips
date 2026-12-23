import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Bed,
  CalendarRange,
  Car,
  CheckSquare,
  Clock,
  Footprints,
  Lightbulb,
  MapPin,
  Mountain,
  Plane,
  Train,
  TriangleAlert,
  Umbrella,
  UtensilsCrossed,
} from 'lucide-react'
import type { Activity, Day, TransportLeg } from '../types/trip'
import { routes } from '../routes'
import { trip } from '../store/useTripStore'
import { getPlace, useCommentCount } from '../store/selectors'
import { formatShortDate } from '../lib/dates'
import { MapView } from '../components/MapView'
import { CommentThread } from '../components/CommentThread'
import { ChecklistRow } from '../components/ChecklistRow'
import { Badge, Card } from '../components/ui/Card'
import { cx } from '../lib/cx'
import { ExportMenu } from '../components/ExportMenu'

export function Itinerary() {
  const { dayId } = useParams()
  const navigate = useNavigate()
  const selectedId = trip.days.some((d) => d.id === dayId) ? dayId! : trip.days[0].id
  const day = trip.days.find((d) => d.id === selectedId)!

  const select = (id: string) => navigate(routes.day(id))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Itinerary roadmap</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Eight days, two long drives, and a Plan B for every one of them.
          </p>
        </div>
        <ExportMenu scope="itinerary" />
      </div>

      <DayStrip selectedId={selectedId} onSelect={select} />

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <DayDetail day={day} />
        <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <MapView highlightPlaceIds={day.placeIds} className="h-[320px] lg:h-[420px]" />
          <Card className="p-4">
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
              Day {day.dayNumber} stops
            </p>
            <ol className="space-y-1.5">
              {day.placeIds.map((id, index) => {
                const place = getPlace(id)
                if (!place) return null
                return (
                  <li key={`${id}-${index}`} className="flex items-center gap-2 text-sm">
                    <span className="w-4 text-right text-[11px] text-slate-400">{index + 1}</span>
                    <MapPin size={13} className="shrink-0 text-bonfire-500" />
                    <span className="truncate">{place.name}</span>
                    {place.altitude ? (
                      <span className="ml-auto shrink-0 text-[11px] text-slate-400">
                        {place.altitude} m
                      </span>
                    ) : null}
                  </li>
                )
              })}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  )
}

function DayStrip({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }) {
  return (
    <div className="scroll-panel -mx-4 overflow-x-auto px-4 pb-1">
      <div className="flex min-w-max gap-2">
        {trip.days.map((day) => {
          const active = day.id === selectedId
          return (
            <button
              key={day.id}
              type="button"
              onClick={() => onSelect(day.id)}
              className={cx(
                'w-36 shrink-0 rounded-card border px-3 py-2.5 text-left transition',
                active
                  ? 'border-alpine-700 bg-alpine-800 text-white shadow-sm'
                  : 'border-alpine-100 bg-white hover:border-alpine-300 dark:border-slate-800 dark:bg-slate-900',
              )}
            >
              <div className="flex items-center justify-between">
                <span className={cx('text-[11px] font-semibold', active ? 'text-alpine-200' : 'text-slate-400')}>
                  Day {day.dayNumber}
                </span>
                {day.isDrivingDay ? <Car size={12} className={active ? 'text-alpine-200' : 'text-bonfire-500'} /> : null}
              </div>
              <p className="mt-0.5 truncate text-sm font-medium">{day.title}</p>
              <p className={cx('text-[11px]', active ? 'text-alpine-200' : 'text-slate-400')}>
                {formatShortDate(day.date)}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function DayDetail({ day }: { day: Day }) {
  const [tab, setTab] = useState<'plan' | 'checklist' | 'comments'>('plan')
  const commentCount = useCommentCount('day', day.id)
  const dayItems = useMemo(() => trip.checklists.filter((item) => item.dayId === day.id), [day.id])

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-alpine-100 bg-alpine-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/40">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="alpine">Day {day.dayNumber}</Badge>
          <Badge tone="neutral">
            <CalendarRange size={11} /> {day.weekday}, {formatShortDate(day.date)}
          </Badge>
          {day.isDrivingDay ? (
            <Badge tone="bonfire">
              <Car size={11} /> Long drive
            </Badge>
          ) : null}
        </div>
        <h2 className="font-display mt-2 text-xl font-bold">{day.title}</h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{day.theme}</p>
      </div>

      <div className="flex gap-1 border-b border-alpine-100 px-3 dark:border-slate-800">
        {([
          ['plan', 'Plan', null],
          ['checklist', 'Checklist', dayItems.length],
          ['comments', 'Comments', commentCount],
        ] as const).map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={cx(
              '-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition',
              tab === id
                ? 'border-alpine-700 text-alpine-800 dark:border-alpine-400 dark:text-alpine-200'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200',
            )}
          >
            {label}
            {count ? <span className="ml-1.5 text-xs text-slate-400">{count}</span> : null}
          </button>
        ))}
      </div>

      <div className="p-5">
        {tab === 'plan' ? <DayPlan day={day} /> : null}

        {tab === 'checklist' ? (
          dayItems.length ? (
            <ul className="divide-y divide-alpine-50 dark:divide-slate-800">
              {dayItems.map((item) => (
                <ChecklistRow key={item.id} item={item} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-slate-500">Nothing to tick off on this day.</p>
          )
        ) : null}

        {tab === 'comments' ? (
          <CommentThread
            targetType="day"
            targetId={day.id}
            placeholder={`What do you think about day ${day.dayNumber}?`}
          />
        ) : null}
      </div>
    </Card>
  )
}

function DayPlan({ day }: { day: Day }) {
  return (
    <div className="space-y-5">
      {day.warnings.length ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <TriangleAlert size={13} /> Watch out
          </p>
          <ul className="mt-1.5 space-y-1">
            {day.warnings.map((warning) => (
              <li key={warning} className="text-sm text-amber-900/90 dark:text-amber-100/90">
                {warning}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <TimeBlock label="Morning" activities={day.morning} />
      <TimeBlock label="Afternoon" activities={day.afternoon} />
      <TimeBlock label="Evening" activities={day.evening} />

      {day.transport.length ? (
        <Block icon={<Car size={15} />} title="Getting around">
          <ul className="space-y-2">
            {day.transport.map((leg, index) => (
              <TransportRow key={index} leg={leg} />
            ))}
          </ul>
        </Block>
      ) : null}

      {day.food.length ? (
        <Block icon={<UtensilsCrossed size={15} />} title="Where to eat">
          <ul className="space-y-2">
            {day.food.map((food) => (
              <li key={food.title} className="text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium">{food.title}</span>
                  {food.approxCost ? (
                    <span className="text-xs text-slate-500 dark:text-slate-400">{food.approxCost}</span>
                  ) : null}
                </div>
                {food.detail ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{food.detail}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </Block>
      ) : null}

      {day.stay ? (
        <Block icon={<Bed size={15} />} title="Where to stay">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{day.stay.name}</span>
            <Badge tone={day.stay.status === 'booked' ? 'pine' : day.stay.status === 'unknown' ? 'bonfire' : 'amber'}>
              {day.stay.status === 'booked' ? 'Booked' : day.stay.status === 'unknown' ? 'Unconfirmed' : 'To book'}
            </Badge>
          </div>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{day.stay.area}</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{day.stay.why}</p>
        </Block>
      ) : null}

      {day.bookingNotes.length ? (
        <Block icon={<CheckSquare size={15} />} title="Book or confirm">
          <ul className="list-inside list-disc space-y-1 text-sm text-slate-600 dark:text-slate-300">
            {day.bookingNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Block>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-bonfire-200 bg-bonfire-50 p-3.5 dark:border-bonfire-900 dark:bg-bonfire-950/30">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-bonfire-800 dark:text-bonfire-200">
            <Lightbulb size={13} /> Insider tip
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-bonfire-900/90 dark:text-bonfire-100/90">
            {day.insiderTip}
          </p>
        </div>
        <div className="rounded-lg border border-alpine-200 bg-alpine-50 p-3.5 dark:border-slate-700 dark:bg-slate-800">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-alpine-800 dark:text-alpine-200">
            <Umbrella size={13} /> Plan B
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">{day.planB}</p>
        </div>
      </div>
    </div>
  )
}

function TimeBlock({ label, activities }: { label: string; activities: Activity[] }) {
  if (!activities.length) return null
  return (
    <div>
      <p className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">{label}</p>
      <ol className="relative space-y-3 border-l border-alpine-200 pl-5 dark:border-slate-700">
        {activities.map((activity, index) => (
          <li key={index} className="relative">
            <span className="absolute top-1.5 -left-[23px] h-2.5 w-2.5 rounded-full border-2 border-white bg-alpine-500 dark:border-slate-900" />
            <div className="flex flex-wrap items-baseline gap-x-2">
              {activity.time ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-alpine-700 dark:text-alpine-300">
                  <Clock size={11} />
                  {activity.time}
                </span>
              ) : null}
              <span className="font-medium">{activity.title}</span>
            </div>
            {activity.detail ? (
              <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {activity.detail}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  )
}

const MODE_ICON = {
  flight: Plane,
  train: Train,
  taxi: Car,
  walk: Footprints,
  trek: Mountain,
}

function TransportRow({ leg }: { leg: TransportLeg }) {
  const Icon = MODE_ICON[leg.mode]
  return (
    <li className="flex gap-2.5 text-sm">
      <Icon size={15} className="mt-0.5 shrink-0 text-alpine-600 dark:text-alpine-300" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">
            {leg.from} to {leg.to}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {leg.duration}
            {leg.distanceKm ? ` · ${leg.distanceKm} km` : ''}
            {leg.approxCost ? ` · ${leg.approxCost}` : ''}
          </span>
        </div>
        {leg.note ? <p className="text-xs text-slate-500 dark:text-slate-400">{leg.note}</p> : null}
      </div>
    </li>
  )
}

function Block({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
}) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">
        <span className="text-alpine-500">{icon}</span>
        {title}
      </p>
      {children}
    </div>
  )
}
