import type { FormEvent, ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from './Button'
import { Card } from './Card'
import { StepBar } from './StepBar'

/**
 * A form that runs over several screens: the step bar, one step's fields, and
 * the way back and forward. Shared by the solo trip setup and creating a group
 * trip so both behave the same way.
 */
export function StepForm({
  steps,
  current,
  title,
  lead,
  children,
  onBack,
  onNext,
  nextLabel = 'Continue',
  nextDisabled,
  skip,
}: {
  steps: readonly string[]
  current: number
  title: string
  lead?: ReactNode
  children: ReactNode
  onBack: () => void
  onNext: () => void
  nextLabel?: string
  nextDisabled?: boolean
  /** "Skip for now", on the steps that can be done later. */
  skip?: { label: string; onSkip: () => void }
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!nextDisabled) onNext()
  }

  return (
    <div className="mx-auto w-full max-w-2xl py-8">
      <StepBar steps={steps} current={current} />

      <Card className="mt-5 p-6">
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        {lead ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{lead}</p> : null}

        <form onSubmit={submit} noValidate className="mt-5 space-y-5">
          {children}

          <div className="flex flex-wrap items-center gap-2 border-t border-alpine-100 pt-5 dark:border-slate-800">
            <Button variant="ghost" onClick={onBack} icon={<ArrowLeft size={15} />}>
              Back
            </Button>
            <div className="flex-1" />
            {skip ? (
              <Button variant="ghost" onClick={skip.onSkip}>
                {skip.label}
              </Button>
            ) : null}
            <Button type="submit" variant="primary" disabled={nextDisabled} icon={<ArrowRight size={15} />}>
              {nextLabel}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
