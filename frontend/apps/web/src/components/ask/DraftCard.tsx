import { Link } from 'react-router-dom'
import { category } from '../../lib/categories'
import { formatShortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { addDraft, dropDraft, type Turn } from '../../store/useAsk'
import { removeItem, rowKey, useTripItems } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import { routes } from '../../routes'
import { Button } from '../ui/Button'
import { Badge, Card } from '../ui/Card'

/** What the model understood, for a person to check. The shares come from our own code. */
export function DraftCard({
  turn,
  trip,
  onLeave,
}: {
  turn: Turn
  trip: SavedTrip
  onLeave: () => void
}) {
  const { expenses } = useTripItems(trip.id)
  const draft = turn.answer?.draft
  if (!draft) return null
  const { expense, shares } = draft
  const name = (id: string) =>
    id === trip.you ? 'You' : (trip.members?.find((m) => m.id === id)?.name ?? 'Someone')
  const added = expenses.find((e) => turn.addedAs && rowKey(e.id) === turn.addedAs)
  const kind = category(expense.category)

  return (
    <Card className="space-y-2 p-3">
      <p className="flex items-center justify-between gap-2">
        <span className="font-medium break-words">
          <span aria-hidden>{kind.emoji}</span> {expense.desc}
        </span>
        <Badge tone={added ? 'pine' : 'amber'}>{added ? 'Added' : 'Draft'}</Badge>
      </p>
      <p>
        <strong>{formatMoney(expense.amount)}</strong>, {formatShortDate(expense.date)},{' '}
        {kind.label}
      </p>
      {trip.kind === 'solo' ? null : (
        <>
          <p>{name(expense.paidBy)} paid. Shared like this:</p>
          <ul>
            {Object.entries(shares).map(([id, share]) => (
              <li key={id} className="flex justify-between gap-2">
                <span>{name(id)}</span>
                <span>{formatMoney(share)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {turn.draftIs === undefined ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            variant="primary"
            onClick={() => addDraft(trip.id, trip.you ?? '', turn)}
          >
            Add it
          </Button>
          <Button size="sm" onClick={() => dropDraft(trip.id, turn)}>
            No thanks
          </Button>
        </div>
      ) : added ? (
        <p role="status" className="flex flex-wrap items-center gap-2 pt-1">
          <Link to={routes.tripExpenses(trip.id)} onClick={onLeave} className="underline">
            {trip.kind === 'solo' ? 'See it in Money' : 'See it in Expenses'}
          </Link>
          <Button
            size="sm"
            onClick={() => {
              removeItem('expenses', trip.id, added)
              dropDraft(trip.id, turn)
            }}
          >
            Undo
          </Button>
        </p>
      ) : (
        <p role="status" className="text-slate-500 dark:text-slate-400">
          Not in your expenses.
        </p>
      )}
    </Card>
  )
}
