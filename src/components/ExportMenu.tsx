import { useEffect, useRef, useState } from 'react'
import { Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react'
import type { ReportScope } from '../lib/export/reportData'
import { Button } from './ui/Button'

/**
 * PDF to share, Excel to work with. There is no JSON import or export by
 * design: these two files are how the trip leaves this device.
 */
export function ExportMenu({ scope, label = 'Export' }: { scope: ReportScope; label?: string }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<'pdf' | 'excel' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const run = async (kind: 'pdf' | 'excel') => {
    setBusy(kind)
    setError(null)
    try {
      if (kind === 'pdf') {
        const { exportPdf } = await import('../lib/export/pdf')
        await exportPdf(scope)
      } else {
        const { exportExcel } = await import('../lib/export/excel')
        await exportExcel(scope)
      }
      setOpen(false)
    } catch (cause) {
      console.error(cause)
      setError('That export failed. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="no-print relative" ref={ref}>
      <Button icon={<Download size={14} />} onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        {label}
      </Button>

      {open ? (
        <div className="absolute right-0 z-30 mt-2 w-56 rounded-card border border-alpine-100 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <MenuItem
            icon={busy === 'pdf' ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
            title="Download PDF"
            hint="Printable, good for sharing"
            disabled={busy !== null}
            onClick={() => run('pdf')}
          />
          <MenuItem
            icon={
              busy === 'excel' ? <Loader2 size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />
            }
            title="Download Excel"
            hint="One sheet per table, real numbers"
            disabled={busy !== null}
            onClick={() => run('excel')}
          />
          {error ? <p className="px-2.5 py-1.5 text-xs text-red-600">{error}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

function MenuItem({
  icon,
  title,
  hint,
  onClick,
  disabled,
}: {
  icon: React.ReactNode
  title: string
  hint: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-alpine-50 disabled:opacity-50 dark:hover:bg-slate-800"
    >
      <span className="mt-0.5 text-alpine-600 dark:text-alpine-300">{icon}</span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>
      </span>
    </button>
  )
}
