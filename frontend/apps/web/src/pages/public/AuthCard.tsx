import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { PublicShell } from './PublicShell'

/**
 * The frame every sign-in screen shares: one centred card, a display title and
 * a line saying what happens next (DESIGN.md 7.4).
 */
export function AuthCard({
  title,
  lead,
  backTo,
  backLabel = 'Back',
  children,
  footer,
}: {
  title: string
  lead?: ReactNode
  backTo?: string
  backLabel?: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-md py-8">
        {backTo ? (
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft size={15} />
            {backLabel}
          </Link>
        ) : null}

        <Card className="mt-4 p-6">
          <h1 className="font-display text-2xl font-bold">{title}</h1>
          {lead ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{lead}</p> : null}
          <div className="mt-5">{children}</div>
        </Card>

        {footer ? (
          <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">{footer}</p>
        ) : null}
      </div>
    </PublicShell>
  )
}
