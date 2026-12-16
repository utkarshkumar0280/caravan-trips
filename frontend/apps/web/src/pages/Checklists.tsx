import { useMemo, useState } from 'react'
import { Backpack, CalendarCheck, FileText, Luggage, Ticket } from 'lucide-react'
import type { ChecklistGroupId } from '../types/trip'
import { trip, useTripStore } from '../store/useTripStore'
import { useChecklistProgress } from '../store/selectors'
import { ChecklistRow } from '../components/ChecklistRow'
import { Card, SectionHeader } from '../components/ui/Card'
import { cx } from '../lib/cx'
import { ProgressBar } from '../components/ui/ProgressBar'
import { ExportMenu } from '../components/ExportMenu'

const GROUPS: { id: ChecklistGroupId; label: string; blurb: string; icon: React.ReactNode }[] = [
  {
    id: 'pre-trip',
    label: 'Before you leave',
    blurb: 'The night-before jobs that quietly decide how day one goes.',
    icon: <CalendarCheck size={18} />,
  },
  {
    id: 'bookings',
    label: 'Still to book',
    blurb: 'Each one has an owner. Nothing gets booked by committee.',
    icon: <Ticket size={18} />,
  },
  {
    id: 'packing',
    label: 'Packing',
    blurb: 'Everyone ticks their own. 15 kg check-in, 7 kg cabin.',
    icon: <Backpack size={18} />,
  },
  {
    id: 'documents',
    label: 'Documents',
    blurb: 'Needed at hotels, the Atal Tunnel and police checkpoints.',
    icon: <FileText size={18} />,
  },
  {
    id: 'day',
    label: 'Day by day',
    blurb: 'The small things that matter on the morning itself.',
    icon: <Luggage size={18} />,
  },
]

export function Checklists() {
  const [onlyMine, setOnlyMine] = useState(false)
  const currentUserId = useTripStore((s) => s.currentUserId)
  const overall = useChecklistProgress()

  const visible = useMemo(() => {
    if (!onlyMine) return trip.checklists
    return trip.checklists.filter((item) => item.perPerson || item.assigneeId === currentUserId)
  }, [onlyMine, currentUserId])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Checklists</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Shared jobs get one tick. Packing is per person, so nobody can tick your boots for you.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setOnlyMine((value) => !value)}
            className={cx(
              'rounded-lg border px-3 py-2 text-sm font-medium transition',
              onlyMine
                ? 'border-alpine-700 bg-alpine-800 text-white'
                : 'border-alpine-200 text-slate-600 hover:border-alpine-400 dark:border-slate-700 dark:text-slate-300',
            )}
          >
            {onlyMine ? 'Showing mine' : 'Show only mine'}
          </button>
          <ExportMenu scope="everything" label="Export pack" />
        </div>
      </div>

      <Card className="p-5">
        <div className="mb-2 flex items-end justify-between">
          <div>
            <p className="text-sm font-medium">Overall progress</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Counting every per-person tick across the crew
            </p>
          </div>
          <p className="text-2xl font-semibold">
            {overall.done}
            <span className="text-base font-normal text-slate-400"> / {overall.total}</span>
          </p>
        </div>
        <ProgressBar value={overall.done} max={overall.total} tone="pine" />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {GROUPS.map((group) => {
          const items = visible.filter((item) => item.group === group.id)
          if (!items.length) return null
          return (
            <Card key={group.id} className="p-5">
              <SectionHeader icon={group.icon} title={group.label} subtitle={group.blurb} />
              {group.id === 'day' ? (
                <DayGroupedList itemIds={items.map((item) => item.id)} />
              ) : (
                <ul className="divide-y divide-alpine-50 dark:divide-slate-800">
                  {items.map((item) => (
                    <ChecklistRow key={item.id} item={item} />
                  ))}
                </ul>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}

function DayGroupedList({ itemIds }: { itemIds: string[] }) {
  const ids = new Set(itemIds)
  return (
    <div className="space-y-4">
      {trip.days.map((day) => {
        const items = trip.checklists.filter((item) => item.dayId === day.id && ids.has(item.id))
        if (!items.length) return null
        return (
          <div key={day.id}>
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
              Day {day.dayNumber} · {day.title}
            </p>
            <ul className="divide-y divide-alpine-50 dark:divide-slate-800">
              {items.map((item) => (
                <ChecklistRow key={item.id} item={item} />
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}
