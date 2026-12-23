import { Check } from 'lucide-react'
import { cx } from '../../lib/cx'

/**
 * Where you are in a form that runs over several screens. Shared by the solo
 * trip setup and creating a group trip, so both count the same way.
 */
export function StepBar({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1" aria-label="Progress">
      {steps.map((label, index) => {
        const done = index < current
        const here = index === current
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cx(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                done && 'bg-emerald-600 text-white',
                here && 'bg-alpine-700 text-white dark:bg-alpine-600',
                !done && !here && 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
              )}
            >
              {done ? <Check size={13} aria-hidden /> : index + 1}
            </span>
            <span
              className={cx(
                'text-xs font-medium',
                here ? 'text-slate-800 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400',
              )}
              // Colour alone never says where you are (DESIGN.md rule 9).
              aria-current={here ? 'step' : undefined}
            >
              {label}
              {here ? <span className="sr-only"> (you are here)</span> : null}
              {done ? <span className="sr-only"> (done)</span> : null}
            </span>
            {index < steps.length - 1 ? (
              <span aria-hidden className="h-px w-4 bg-slate-300 dark:bg-slate-700" />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
