import { cx } from '../../lib/cx'

interface ProgressBarProps {
  value: number
  max: number
  /** Second, lighter segment stacked after the first. Used for planned spend. */
  secondary?: number
  tone?: 'alpine' | 'pine' | 'bonfire'
  className?: string
}

const tones = {
  alpine: ['bg-alpine-600', 'bg-alpine-300'],
  pine: ['bg-emerald-600', 'bg-emerald-300'],
  bonfire: ['bg-bonfire-500', 'bg-bonfire-200'],
}

export function ProgressBar({ value, max, secondary = 0, tone = 'alpine', className }: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1
  const primaryPct = Math.min(100, (value / safeMax) * 100)
  const secondaryPct = Math.min(100 - primaryPct, (secondary / safeMax) * 100)
  const over = value + secondary > max && max > 0
  const [primaryTone, secondaryTone] = tones[tone]

  return (
    <div
      className={cx('h-2 w-full overflow-hidden rounded-full bg-alpine-100 dark:bg-slate-800', className)}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(safeMax)}
    >
      <div className="flex h-full">
        <div
          className={cx('h-full transition-all', over ? 'bg-red-500' : primaryTone)}
          style={{ width: `${primaryPct}%` }}
        />
        <div
          className={cx('h-full transition-all', over ? 'bg-red-300' : secondaryTone)}
          style={{ width: `${secondaryPct}%` }}
        />
      </div>
    </div>
  )
}
