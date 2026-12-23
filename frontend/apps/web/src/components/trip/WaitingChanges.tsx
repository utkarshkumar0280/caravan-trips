import { CloudUpload } from 'lucide-react'
import type { TripMoney } from '../expenses/MoneyBook'

/** Says that some changes are only on this device so far. Silent when all is saved. */
export function WaitingChanges({ money }: { money: TripMoney }) {
  const { waitingCount: count, offline } = money
  if (count === 0 && !offline) return null
  const changes = count === 1 ? '1 change is' : `${count} changes are`

  return (
    <p
      role="status"
      className="flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200"
    >
      <CloudUpload size={16} className="shrink-0" />
      {count > 0
        ? `${changes} saved on this device, and will be sent when Caravan can be reached.`
        : 'We could not reach Caravan, so this may be out of date.'}
    </p>
  )
}
