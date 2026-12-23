import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'

interface CardProps {
  children: ReactNode
  className?: string
  /** Lifts the card on hover. Use for anything clickable. */
  interactive?: boolean
  /** `alert` makes a screen reader say it as soon as it appears. */
  role?: 'alert'
}

export function Card({ children, className, interactive, role }: CardProps) {
  return (
    <div
      role={role}
      className={cx(
        'rounded-card border border-alpine-100 bg-white shadow-sm',
        'dark:border-slate-800 dark:bg-slate-900',
        interactive && 'transition hover:border-alpine-300 hover:shadow-md dark:hover:border-alpine-700',
        className,
      )}
    >
      {children}
    </div>
  )
}

interface SectionHeaderProps {
  title: string
  subtitle?: string
  icon?: ReactNode
  action?: ReactNode
}

export function SectionHeader({ title, subtitle, icon, action }: SectionHeaderProps) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {icon ? <div className="mt-0.5 text-alpine-600 dark:text-alpine-300">{icon}</div> : null}
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {action}
    </div>
  )
}

type Tone = 'neutral' | 'alpine' | 'bonfire' | 'pine' | 'amber' | 'violet'

const toneClasses: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  alpine: 'bg-alpine-100 text-alpine-800 dark:bg-alpine-900/50 dark:text-alpine-200',
  bonfire: 'bg-bonfire-100 text-bonfire-800 dark:bg-bonfire-900/40 dark:text-bonfire-200',
  pine: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  amber: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  violet: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: Tone
  className?: string
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** An empty page that teaches: what it is for, and the one action that fills it. */
export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon?: ReactNode
  title: string
  hint?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-alpine-200 px-6 py-10 text-center dark:border-slate-700">
      {icon ? <div className="text-alpine-400">{icon}</div> : null}
      <p className="font-medium text-slate-600 dark:text-slate-300">{title}</p>
      {hint ? <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">{hint}</p> : null}
      {action ? <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  )
}
