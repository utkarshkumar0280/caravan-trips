import { CloudOff } from 'lucide-react'
import { useOnlineStatus } from '../../lib/useOnlineStatus'

/**
 * Says the app is offline and that nothing is lost. Shown under the top bar.
 * Nothing stops working: the trip is on the device and changes queue up.
 */
export function OfflineBanner() {
  const online = useOnlineStatus()
  if (online) return null

  return (
    <div
      role="status"
      className="no-print flex items-center justify-center gap-2 bg-slate-100 px-4 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"
    >
      <CloudOff size={14} className="shrink-0" />
      You're offline. Changes are saved here and will go out when you're back.
    </div>
  )
}
