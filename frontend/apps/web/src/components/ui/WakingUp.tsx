import { Loader2 } from 'lucide-react'
import { useSlowServer } from '../../api/slowServer'

/** Shown over any page while an answer takes long. */
export function WakingUp() {
  const slow = useSlowServer((s) => s.waiting > 0)
  if (!slow) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4">
      <p
        role="status"
        className="rounded-card inline-flex items-center gap-2 border border-alpine-200 bg-white px-4 py-2.5 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900"
      >
        <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden />
        The server is waking up. The first visit after a quiet spell can take a minute.
      </p>
    </div>
  )
}
