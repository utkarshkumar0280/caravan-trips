import { ArrowRight, Check, Search, Undo2, Users } from 'lucide-react'
import { balances, crew, inr, newDinner, person } from '../data'
import { Avatar, Button } from './ui'

/* Things that sit on top of the page: the confirm dialog, the @ picker and the toast. */

const owes = (n: number) => (n >= 0 ? `gets back ${inr(n)}` : `owes ${inr(n)}`)

/* w05: nothing changes for the crew until you press Confirm. */
export function ConfirmDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="scrim" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2 className="display">Add this expense for the whole crew?</h2>
        <div className="dialog-summary">
          <Avatar p={person(newDinner.paidBy)} size={32} />
          <div>
            <strong>
              {newDinner.title} · {inr(newDinner.amount)}
            </strong>
            <div className="muted small">
              Paid by Ankit · split 4 ways · {newDinner.day}
            </div>
          </div>
        </div>

        <span className="eyebrow">Balances change like this</span>
        <table className="balances">
          <tbody>
            {balances.map((b) => {
              const p = person(b.id)
              return (
                <tr key={b.id}>
                  <td className="with-avatar">
                    <Avatar p={p} size={22} /> {p.short}
                  </td>
                  <td className="muted">{owes(b.before)}</td>
                  <td>
                    <ArrowRight size={14} />
                  </td>
                  <td className={b.after >= 0 ? 'pos' : 'neg'}>{owes(b.after)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="muted small">Balances include planned costs. Everyone sees this in Expenses, and you can undo it right after.</p>

        <div className="dialog-actions">
          <Button kind="ghost" onClick={onCancel}>Cancel</Button>
          <Button kind="primary" icon={<Check size={15} />} onClick={onConfirm}>
            Confirm and add
          </Button>
        </div>
      </div>
    </div>
  )
}

/* w08: a small popover above the composer, so you can say who a question is about. */
export function CrewPicker({ onPick, onClose }: { onPick: () => void; onClose: () => void }) {
  return (
    <div className="picker" role="listbox" aria-label="Who is this about?">
      <div className="picker-head">
        <strong>Who is this about?</strong>
        <button type="button" className="link" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="picker-search">
        <Search size={14} /> <span className="muted">Type a name</span>
      </div>
      {crew.map((p) => (
        <button
          key={p.id}
          type="button"
          className="picker-row"
          // Only Ankit leads somewhere in the prototype: to the expense draft.
          onClick={p.id === 'ankit' ? onPick : undefined}
        >
          <Avatar p={p} size={28} />
          <span>
            <strong>{p.name}</strong>
            <span className="muted small"> · from {p.from}</span>
          </span>
        </button>
      ))}
      <button type="button" className="picker-row">
        <span className="all-icon">
          <Users size={15} />
        </span>
        <strong>Everyone (4)</strong>
      </button>
    </div>
  )
}

/* w06: the page itself confirms the change too, with Undo close at hand. */
export function SavedToast({ onUndo }: { onUndo: () => void }) {
  return (
    <div className="toast" role="status">
      <Check size={16} />
      <span>Dinner, {inr(newDinner.amount)}, added and synced to the crew</span>
      <button type="button" className="toast-undo" onClick={onUndo}>
        <Undo2 size={14} /> Undo
      </button>
    </div>
  )
}
