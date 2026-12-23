import { useState } from 'react'
import { Pencil, Target } from 'lucide-react'
import { trip, useTripStore } from '../../store/useTripStore'
import { useLedger } from '../../store/selectors'
import { formatMoney, paiseToRupees, rupeesToPaise } from '../../lib/money'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Card, SectionHeader } from '../ui/Card'
import { ProgressBar } from '../ui/ProgressBar'
import { TextInput } from '../ui/Field'

/**
 * No budget is imposed. Each traveller sets their own ceiling and the bar
 * shows spent plus planned against it.
 */
export function BudgetPanel() {
  const ledger = useLedger()
  const budgets = useTripStore((s) => s.budgets)
  const setPersonalBudget = useTripStore((s) => s.setPersonalBudget)
  const setGroupBudget = useTripStore((s) => s.setGroupBudget)
  const [editing, setEditing] = useState<string | null>(null)

  const groupSpent = ledger.totalPaid
  const groupPlanned = ledger.totalPlanned

  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Target size={18} />}
        title="Budgets"
        subtitle="Set your own. The darker bar is money already spent."
      />

      <div className="space-y-4">
        {trip.travellers.map((traveller) => {
          const share = ledger.perPerson[traveller.id] ?? { paid: 0, planned: 0, total: 0 }
          const budget = budgets.perPerson[traveller.id]
          const over = budget != null && share.total > budget

          return (
            <div key={traveller.id}>
              <div className="mb-1.5 flex items-center gap-2">
                <Avatar travellerId={traveller.id} size="xs" />
                <span className="text-sm font-medium">{traveller.shortName}</span>

                {editing === traveller.id ? (
                  <BudgetEditor
                    initial={budget}
                    onCancel={() => setEditing(null)}
                    onSave={(paise) => {
                      setPersonalBudget(traveller.id, paise)
                      setEditing(null)
                    }}
                  />
                ) : (
                  <>
                    <span className="ml-auto text-sm">
                      <span
                        className={
                          over ? 'font-semibold text-red-600 dark:text-red-400' : 'font-medium'
                        }
                      >
                        {formatMoney(share.total)}
                      </span>
                      <span className="text-slate-400">
                        {budget == null ? ' · no budget set' : ` of ${formatMoney(budget)}`}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditing(traveller.id)}
                      className="text-slate-400 hover:text-alpine-700 dark:hover:text-alpine-300"
                      aria-label={`Set a budget for ${traveller.shortName}`}
                    >
                      <Pencil size={13} />
                    </button>
                  </>
                )}
              </div>

              <ProgressBar
                value={share.paid}
                secondary={share.planned}
                max={budget ?? share.total}
                tone={over ? 'bonfire' : 'alpine'}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {formatMoney(share.paid)} spent · {formatMoney(share.planned)} planned
                {over ? ` · ${formatMoney(share.total - budget)} over budget` : ''}
              </p>
            </div>
          )
        })}
      </div>

      <div className="mt-5 border-t border-alpine-100 pt-4 dark:border-slate-800">
        <div className="mb-1.5 flex items-center gap-2">
          <span className="text-sm font-medium">Whole group</span>
          {editing === '__group' ? (
            <BudgetEditor
              initial={budgets.group}
              onCancel={() => setEditing(null)}
              onSave={(paise) => {
                setGroupBudget(paise)
                setEditing(null)
              }}
            />
          ) : (
            <>
              <span className="ml-auto text-sm">
                <span className="font-medium">{formatMoney(groupSpent + groupPlanned)}</span>
                <span className="text-slate-400">
                  {budgets.group == null ? ' · no budget set' : ` of ${formatMoney(budgets.group)}`}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setEditing('__group')}
                className="text-slate-400 hover:text-alpine-700 dark:hover:text-alpine-300"
                aria-label="Set the group budget"
              >
                <Pencil size={13} />
              </button>
            </>
          )}
        </div>
        <ProgressBar
          value={groupSpent}
          secondary={groupPlanned}
          max={budgets.group ?? groupSpent + groupPlanned}
          tone="pine"
        />
      </div>
    </Card>
  )
}

function BudgetEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: number | null | undefined
  onSave: (paise: number | null) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial == null ? '' : String(paiseToRupees(initial)))

  return (
    <span className="ml-auto flex items-center gap-1.5">
      <TextInput
        type="number"
        min="0"
        step="500"
        autoFocus
        value={value}
        placeholder="e.g. 30000"
        className="w-32 py-1 text-xs"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onSave(value.trim() ? rupeesToPaise(value) : null)
          if (event.key === 'Escape') onCancel()
        }}
      />
      <Button
        size="sm"
        variant="primary"
        onClick={() => onSave(value.trim() ? rupeesToPaise(value) : null)}
      >
        Set
      </Button>
      <Button size="sm" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </span>
  )
}
