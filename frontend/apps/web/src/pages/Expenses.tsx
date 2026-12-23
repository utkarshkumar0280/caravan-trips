import { useMemo, useState } from 'react'
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { EyeOff, Info, Plus, Wallet } from 'lucide-react'
import type { ExpenseCategory } from '../types/trip'
import { trip, useTripStore } from '../store/useTripStore'
import { useLedger } from '../store/selectors'
import { scopeOf, type ExpenseScope } from '../lib/split'
import { category } from '../lib/categories'
import { formatMoney, formatMoneyShort } from '../lib/money'
import { Badge, Card, EmptyState, SectionHeader } from '../components/ui/Card'
import { cx } from '../lib/cx'
import { Button } from '../components/ui/Button'
import { ExpenseForm } from '../components/expenses/ExpenseForm'
import { ExpenseRow } from '../components/expenses/ExpenseRow'
import { SettleUpPanel } from '../components/expenses/SettleUpPanel'
import { BudgetPanel } from '../components/expenses/BudgetPanel'
import { ExportMenu } from '../components/ExportMenu'

type Tab = 'all' | ExpenseScope

const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: 'all', label: 'Everything', hint: 'Every expense on the trip' },
  { id: 'common', label: 'Common', hint: 'Shared by all four of you' },
  { id: 'subgroup', label: 'Subgroup', hint: 'Some of you, like the flight for three' },
  { id: 'personal', label: 'Personal', hint: 'Just one person, tracked but not split' },
]

export function Expenses() {
  const expenses = useTripStore((s) => s.expenses)
  const ledger = useLedger()
  const [tab, setTab] = useState<Tab>('all')
  const [adding, setAdding] = useState(false)
  const [hidePlanned, setHidePlanned] = useState(false)

  const visible = useMemo(() => {
    return expenses
      .filter((expense) => (tab === 'all' ? true : scopeOf(expense, trip.trip.crewSize) === tab))
      .filter((expense) => !hidePlanned || expense.status === 'paid')
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  }, [expenses, tab, hidePlanned])

  const counts = useMemo(() => {
    const result: Record<Tab, number> = { all: expenses.length, common: 0, subgroup: 0, personal: 0 }
    for (const expense of expenses) result[scopeOf(expense, trip.trip.crewSize)] += 1
    return result
  }, [expenses])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Expense tracker</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Common costs split four ways, subgroup costs split between whoever was there, personal
            costs tracked but never split.
          </p>
        </div>
        <div className="flex gap-2">
          <ExportMenu scope="expenses" />
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => setAdding(true)}>
            Add expense
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Spent so far</p>
          <p className="mt-1 text-2xl font-semibold">{formatMoney(ledger.totalPaid)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Still planned</p>
          <p className="mt-1 text-2xl font-semibold text-slate-500 dark:text-slate-400">
            {formatMoney(ledger.totalPlanned)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Trip total, all in
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {formatMoney(ledger.totalPaid + ledger.totalPlanned)}
          </p>
        </Card>
      </div>

      {adding ? (
        <Card className="border-alpine-300 p-5 dark:border-alpine-700">
          <SectionHeader title="New expense" subtitle="Who paid, and who it is split between." />
          <ExpenseForm onDone={() => setAdding(false)} />
        </Card>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                title={item.hint}
                aria-pressed={tab === item.id}
                className={cx(
                  'rounded-full border px-3 py-1.5 text-sm font-medium transition',
                  tab === item.id
                    ? 'border-alpine-700 bg-alpine-800 text-white'
                    : 'border-alpine-200 text-slate-600 hover:border-alpine-400 dark:border-slate-700 dark:text-slate-300',
                )}
              >
                {item.label}
                <span className={cx('ml-1.5 text-xs', tab === item.id ? 'text-alpine-200' : 'text-slate-400')}>
                  {counts[item.id]}
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setHidePlanned((value) => !value)}
              className={cx(
                'ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition',
                hidePlanned
                  ? 'border-alpine-700 bg-alpine-50 text-alpine-900 dark:bg-slate-800 dark:text-alpine-200'
                  : 'border-alpine-200 text-slate-500 hover:border-alpine-400 dark:border-slate-700',
              )}
            >
              <EyeOff size={12} />
              {hidePlanned ? 'Planned hidden' : 'Hide planned'}
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {TABS.find((item) => item.id === tab)?.hint}
          </p>

          {visible.length ? (
            <ul className="space-y-2">
              {visible.map((expense) => (
                <ExpenseRow key={expense.id} expense={expense} />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<Wallet size={28} />}
              title="Nothing here yet"
              hint="Add an expense and it will show up in the balances straight away."
            />
          )}
        </div>

        <div className="space-y-5">
          <SettleUpPanel />
          <BudgetPanel />
          <CategoryChart />
          <HiddenCosts />
        </div>
      </div>
    </div>
  )
}

function CategoryChart() {
  const ledger = useLedger()
  const data = Object.entries(ledger.byCategory)
    .map(([id, bucket]) => ({
      id,
      name: category(id as ExpenseCategory).label,
      color: category(id as ExpenseCategory).color,
      value: bucket.paid + bucket.planned,
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)

  if (!data.length) return null
  const total = data.reduce((sum, item) => sum + item.value, 0)

  return (
    <Card className="p-5">
      <SectionHeader title="Where it goes" subtitle="Paid and planned together." />
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
              {data.map((item) => (
                <Cell key={item.id} fill={item.color} stroke="none" />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [formatMoney(Number(value)), String(name)]}
              contentStyle={{ borderRadius: 12, fontSize: 12, border: '1px solid #c2d9eb' }}
            />
            <Legend
              iconType="circle"
              iconSize={8}
              formatter={(value: string) => <span className="text-xs text-slate-600">{value}</span>}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 space-y-1">
        {data.map((item) => (
          <li key={item.id} className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="text-slate-600 dark:text-slate-300">{item.name}</span>
            <span className="ml-auto font-medium">{formatMoneyShort(item.value)}</span>
            <span className="w-10 text-right text-slate-400">
              {Math.round((item.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function HiddenCosts() {
  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Info size={18} />}
        title="Costs people forget"
        subtitle="None of these are in the estimates above."
      />
      <ul className="space-y-2">
        {trip.hiddenCosts.map((cost) => (
          <li key={cost} className="flex gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-bonfire-500" />
            {cost}
          </li>
        ))}
      </ul>
      <Badge tone="amber" className="mt-3">
        Verify every price before you book
      </Badge>
    </Card>
  )
}
