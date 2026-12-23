import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from './Button'

/**
 * "Are you sure?" in one place. Used for every change that is hard to undo:
 * taking admin away, removing someone from the trip, and later the AI confirm.
 *
 * Accessibility (DESIGN.md section 10, rule 9): it is a real dialog, focus
 * moves into it and is trapped while it is open, Escape cancels, and focus
 * goes back to whatever opened it.
 */
interface ConfirmDialogProps {
  title: string
  /** What exactly is about to happen, in plain words. */
  question: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** Destructive actions get the red button. */
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

export function ConfirmDialog({
  title,
  question,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const panel = useRef<HTMLDivElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)

  // Give focus to the dialog, and hand it back when the dialog goes away.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    confirmButton.current?.focus()
    return () => opener?.focus?.()
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCancel()
        return
      }
      if (event.key !== 'Tab' || !panel.current) return
      // Keep Tab inside the dialog: the last one wraps to the first, and back.
      const stops = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (stops.length === 0) return
      const first = stops[0]
      const last = stops[stops.length - 1]
      const onEdge = event.shiftKey ? document.activeElement === first : document.activeElement === last
      if (!onEdge) return
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      {/* Clicking away cancels. Hidden from screen readers so it does not
          become a second control named the same as the Cancel button; the
          keyboard way out is Escape. */}
      <div aria-hidden="true" className="absolute inset-0 bg-slate-900/50" onClick={onCancel} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="rounded-card relative z-10 w-full max-w-md border border-alpine-100 bg-white p-5 shadow-lg dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <div className="mt-2 text-sm text-slate-600 dark:text-slate-300">{question}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button ref={confirmButton} variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
