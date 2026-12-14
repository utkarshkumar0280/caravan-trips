import { Check } from 'lucide-react'
import type { ChecklistItem } from '../types/trip'
import { trip, useTripStore, checkKey } from '../store/useTripStore'
import { getTraveller } from '../store/selectors'
import { formatShortDate } from '../lib/dates'
import { Avatar } from './ui/Avatar'
import { Badge } from './ui/Card'
import { cx } from '../lib/cx'

/**
 * A shared item is ticked once by whoever does it. A per-person item gets one
 * box per traveller, so nobody can tick "pack thermals" on your behalf.
 */
export function ChecklistRow({ item }: { item: ChecklistItem }) {
  const checks = useTripStore((s) => s.checks)
  const toggleCheck = useTripStore((s) => s.toggleCheck)
  const currentUserId = useTripStore((s) => s.currentUserId)

  const sharedState = checks[item.id]
  const done = item.perPerson ? checks[checkKey(item.id, currentUserId)]?.done : sharedState?.done

  return (
    <li className="flex items-start gap-3 py-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={Boolean(done)}
        aria-label={item.text}
        onClick={() => toggleCheck(item.id, item.perPerson ? currentUserId : null)}
        className={cx(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition',
          done
            ? 'border-emerald-600 bg-emerald-600 text-white'
            : 'border-alpine-300 hover:border-alpine-500 dark:border-slate-600',
        )}
      >
        {done ? <Check size={13} strokeWidth={3} /> : null}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={cx(
              'text-sm',
              done ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-700 dark:text-slate-200',
            )}
          >
            {item.text}
          </span>
          {item.dueDate ? <Badge tone="neutral">by {formatShortDate(item.dueDate)}</Badge> : null}
          {item.assigneeId ? (
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <Avatar travellerId={item.assigneeId} size="xs" />
              {getTraveller(item.assigneeId).shortName}
            </span>
          ) : null}
        </div>

        {item.detail ? (
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{item.detail}</p>
        ) : null}

        {item.perPerson ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400">Everyone:</span>
            {trip.travellers.map((traveller) => {
              const theirs = checks[checkKey(item.id, traveller.id)]?.done
              return (
                <button
                  key={traveller.id}
                  type="button"
                  onClick={() => toggleCheck(item.id, traveller.id)}
                  title={`${traveller.shortName}: ${theirs ? 'done' : 'not yet'}`}
                  className={cx(
                    'inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] transition',
                    theirs
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                      : 'border-alpine-200 text-slate-500 hover:border-alpine-400 dark:border-slate-700 dark:text-slate-400',
                  )}
                >
                  {theirs ? <Check size={10} strokeWidth={3} /> : null}
                  {traveller.shortName}
                </button>
              )
            })}
          </div>
        ) : sharedState?.done ? (
          <p className="mt-0.5 text-[11px] text-slate-400">
            ticked by {getTraveller(sharedState.by).shortName}
          </p>
        ) : null}
      </div>
    </li>
  )
}
