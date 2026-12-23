import { useState } from 'react'
import { ChevronDown, MessageCircle, Pencil, Receipt, Trash2 } from 'lucide-react'
import type { Expense } from '../../types/trip'
import { useCommentCount } from '../../store/selectors'
import { expenseShares, participantsOf, scopeOf } from '../../lib/split'
import { category } from '../../lib/categories'
import { formatMoney } from '../../lib/money'
import { formatShortDate } from '../../lib/dates'
import { AvatarStack, PersonAvatar } from '../ui/Avatar'
import { Badge } from '../ui/Card'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { cx } from '../../lib/cx'
import { Button } from '../ui/Button'
import { CommentThread } from '../CommentThread'
import { ExpenseForm } from './ExpenseForm'
import { useMoneyBook } from './MoneyBook'

export function ExpenseRow({ expense }: { expense: Expense }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const book = useMoneyBook()
  const commentCount = useCommentCount('expense', expense.id)

  const meta = category(expense.category)
  const scope = scopeOf(expense, book.inTrip.length)
  const participants = participantsOf(expense.split)
  const shares = expenseShares(expense)
  const day = book.days.find((d) => d.id === expense.dayId)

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
            {expense.isPrivate && !book.solo ? (
              <Badge tone="violet">Only you see this</Badge>
            ) : null}
            {book.waiting.has(expense.id) ? <Badge tone="amber">Waiting to send</Badge> : null}
            {scope !== 'common' && !expense.isPrivate && !book.solo ? (
              <Badge tone={scope === 'personal' ? 'violet' : 'alpine'}>
                {scope === 'personal' ? 'Personal' : `${participants.length} people`}
              </Badge>
            ) : null}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{formatShortDate(expense.date)}</span>
            {book.solo ? null : (
              <>
                <span>·</span>
                <span>{book.person(expense.paidBy).shortName} paid</span>
              </>
            )}
            {expense.soloExtra ? (
              <>
                <span>·</span>
                <span className="text-bonfire-700 dark:text-bonfire-300">
                  {formatMoney(expense.soloExtra)} solo tax
                </span>
              </>
            ) : null}
            {day ? (
              <>
                <span>·</span>
                <span>{day.label.split(':')[0]}</span>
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
          {book.solo ? null : (
            <span className="mt-0.5 block">
              <AvatarStack people={participants.map(book.person)} />
            </span>
          )}
        </span>

        <ChevronDown
          size={16}
          className={cx('shrink-0 text-slate-400 transition', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div className="space-y-4 border-t border-alpine-100 p-4 dark:border-slate-800">
          {book.solo ? null : (
            <div>
              <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">
                Who owes what
              </p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {participants.map((id) => (
                  <li key={id} className="flex items-center gap-2 text-sm">
                    <PersonAvatar person={book.person(id)} size="xs" />
                    <span>{book.person(id).shortName}</span>
                    <span className="ml-auto font-medium">{formatMoney(shares[id] ?? 0)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[11px] text-slate-400">
                Split{' '}
                {expense.split.mode === 'equal'
                  ? 'equally'
                  : expense.split.mode === 'weighted'
                    ? 'by shares'
                    : 'by exact amounts'}
                {' · added by '}
                {book.person(expense.createdBy).shortName}
                {expense.changedBy
                  ? ` · last changed by ${book.person(expense.changedBy).shortName}`
                  : null}
              </p>
            </div>
          )}

          {expense.note ? (
            <p className="flex gap-2 rounded-lg bg-alpine-50 p-2.5 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Receipt size={14} className="mt-0.5 shrink-0 text-alpine-500" />
              {expense.note}
            </p>
          ) : null}

          {book.canChange(expense) ? (
            <div className="flex flex-wrap gap-2">
              {expense.status === 'planned' ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => book.change({ ...expense, status: 'paid', isEstimate: false })}
                >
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
                onClick={() => setRemoving(true)}
              >
                Delete
              </Button>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {book.person(expense.createdBy).shortName} added this. Only they or an admin can
              change or delete it.
            </p>
          )}

          {book.isDemo ? (
            <div className="border-t border-alpine-100 pt-3 dark:border-slate-800">
              <CommentThread
                targetType="expense"
                targetId={expense.id}
                collapsible
                placeholder="Question this one, or add context"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {removing ? (
        <ConfirmDialog
          title={`Delete ${expense.desc}?`}
          question={
            expense.status === 'paid' && participants.length > 1
              ? `${formatMoney(expense.amount)} goes out of everyone's balances.`
              : `${formatMoney(expense.amount)} goes out of the totals.`
          }
          confirmLabel="Delete it"
          danger
          onConfirm={() => {
            setRemoving(false)
            book.remove(expense)
          }}
          onCancel={() => setRemoving(false)}
        />
      ) : null}
    </li>
  )
}
