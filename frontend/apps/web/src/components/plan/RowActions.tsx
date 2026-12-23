import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { useMoneyBook } from '../expenses/MoneyBook'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'

/** Edit and delete, for one thing in a list. Deleting asks first, because everyone sees it. */
export function RowActions({
  name,
  onEdit,
  onDelete,
}: {
  name: string
  onEdit: () => void
  onDelete: () => void
}) {
  const { solo } = useMoneyBook()
  const [asking, setAsking] = useState(false)
  return (
    <span className="flex shrink-0 gap-1">
      <Button size="sm" variant="ghost" aria-label={`Edit ${name}`} onClick={onEdit}>
        <Pencil size={13} />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Delete ${name}`}
        onClick={() => setAsking(true)}
      >
        <Trash2 size={13} />
      </Button>
      {asking ? (
        <ConfirmDialog
          title={`Delete ${name}?`}
          question={solo ? 'It goes from your trip.' : 'It goes for everyone in the trip.'}
          confirmLabel="Delete it"
          danger
          onConfirm={() => {
            setAsking(false)
            onDelete()
          }}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </span>
  )
}
