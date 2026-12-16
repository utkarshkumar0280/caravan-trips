import { useState } from 'react'
import { ChevronDown, MessageCircle, Pencil, Receipt, Trash2 } from 'lucide-react'
import type { Expense } from '../../types/trip'
import { trip, useTripStore } from '../../store/useTripStore'
import { getDay, getTraveller, useCommentCount } from '../../store/selectors'
import { expenseShares, participantsOf, scopeOf } from '../../lib/split'
import { category } from '../../lib/categories'
import { formatMoney } from '../../lib/money'
import { formatShortDate } from '../../lib/dates'
import { Avatar, AvatarStack } from '../ui/Avatar'
import { Badge } from '../ui/Card'
import { cx } from '../../lib/cx'
import { Button } from '../ui/Button'
import { CommentThread } from '../CommentThread'
import { ExpenseForm } from './ExpenseForm'

export function ExpenseRow({ expense }: { expense: Expense }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const removeExpense = useTripStore((s) => s.removeExpense)
  const markExpensePaid = useTripStore((s) => s.markExpensePaid)
  const commentCount = useCommentCount('expense', expense.id)

  const meta = category(expense.category)
  const scope = scopeOf(expense, trip.trip.crewSize)
  const participants = participantsOf(expense.split)
  const shares = expenseShares(expense)
  const day = getDay(expense.dayId)

  if (editing) {
    return (
      <li className="rounded-card border border-alpine-300 bg-alpine-50/50 p-4 dark:border-alpine-700 dark:bg-slate-800/60">
        <ExpenseForm expense={expense} onDone={() => setEditing(false)} />
      </li>
    )
  }

  return (
    <li className="rounded-card border border-alpine-100 bg-white transition hover:border-alpine-200 dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 p-3.5 text-left"
        aria-expanded={open}
      >
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base"
          style={{ backgroundColor: `${meta.color}1a` }}
          aria-hidden
        >
          {meta.emoji}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate font-medium">{expense.desc}</span>
            {expense.status === 'planned' ? (
              <Badge tone={expense.isEstimate ? 'amber' : 'neutral'}>
                {expense.isEstimate ? 'Estimate' : 'Planned'}
              </Badge>
            ) : null}
            {scope !== 'common' ? (
              <Badge tone={scope === 'personal' ? 'violet' : 'alpine'}>
                {scope === 'personal' ? 'Personal' : `${participants.length} people`}
              </Badge>
            ) : null}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{formatShortDate(expense.date)}</span>
            <span>·</span>
            <span>{getTraveller(expense.paidBy).shortName} paid</span>
            {day ? (
              <>
                <span>·</span>
                <span>Day {day.dayNumber}</span>
              </>
            ) : null}
            {commentCount ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5">
                  <MessageCircle size={11} /> {commentCount}
                </span>
              </>
            ) : null}
          </span>
        </span>

        <span className="shrink-0 text-right">
          <span
            className={cx(
              'block font-semibold',
              expense.status === 'planned' && 'text-slate-500 dark:text-slate-400',
            )}
          >
            {formatMoney(expense.amount)}
          </span>
          <span className="mt-0.5 block">
            <AvatarStack travellerIds={participants} />
          </span>
        </span>

        <ChevronDown
          size={16}
          className={cx('shrink-0 text-slate-400 transition', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div className="space-y-4 border-t border-alpine-100 p-4 dark:border-slate-800">
          <div>
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">
              Who owes what
            </p>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {participants.map((id) => (
                <li key={id} className="flex items-center gap-2 text-sm">
                  <Avatar travellerId={id} size="xs" />
                  <span>{getTraveller(id).shortName}</span>
                  <span className="ml-auto font-medium">{formatMoney(shares[id] ?? 0)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Split {expense.split.mode === 'equal' ? 'equally' : expense.split.mode === 'weighted' ? 'by shares' : 'by exact amounts'}
              {' · added by '}
              {getTraveller(expense.createdBy).shortName}
            </p>
          </div>

          {expense.note ? (
            <p className="flex gap-2 rounded-lg bg-alpine-50 p-2.5 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Receipt size={14} className="mt-0.5 shrink-0 text-alpine-500" />
              {expense.note}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {expense.status === 'planned' ? (
              <Button size="sm" variant="primary" onClick={() => markExpensePaid(expense.id)}>
                Mark as paid
              </Button>
            ) : null}
            <Button size="sm" icon={<Pencil size={13} />} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 size={13} />}
              onClick={() => removeExpense(expense.id)}
            >
              Delete
            </Button>
          </div>

          <div className="border-t border-alpine-100 pt-3 dark:border-slate-800">
            <CommentThread
              targetType="expense"
              targetId={expense.id}
              collapsible
              placeholder="Question this one, or add context"
            />
          </div>
        </div>
      ) : null}
    </li>
  )
}
