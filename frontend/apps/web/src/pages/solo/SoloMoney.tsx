import { useState, type FormEvent } from 'react'
import { Coins, Lightbulb, Plus, Receipt, Wallet } from 'lucide-react'
import { Card, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Field, Select, TextInput } from '../../components/ui/Field'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { SOLO_DEMO_TODAY, soloTripSeed } from '../../data/soloTrip'
import { useSoloStore } from '../../store/useSoloStore'
import { budgetPicture, soloTax } from '../../lib/soloMoney'
import { formatMoney, rupeesToPaise } from '../../lib/money'
import { formatShortDate } from '../../lib/dates'
import type { SpendCategory } from '../../types/solo'

/*
  Money for one. No splitting, no "who owes whom". Instead:
  - a daily budget, because "how much can I spend today?" is the real question
  - the "solo tax": what you paid extra only because you were alone
    (a room priced for two, a whole taxi). Seeing it is the first step to
    cutting it, and the tips under it show how.
*/

const CATEGORIES: { value: SpendCategory; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'transport', label: 'Transport' },
  { value: 'stay', label: 'Stay' },
  { value: 'activity', label: 'Activity' },
  { value: 'other', label: 'Other' },
]

const TIPS = [
  'A private room in a hostel often costs less than a hotel single, and you still have your own door.',
  'Join a shared taxi or auto from Meet people and split the fare.',
  'Ask tour operators if they pair solo travellers or drop the single supplement off-season.',
  'Pick stays that price per person, not per room.',
]

export function SoloMoney() {
  const spends = useSoloStore((s) => s.spends)
  const addSpend = useSoloStore((s) => s.addSpend)
  const trip = soloTripSeed
  const money = budgetPicture(trip.dailyBudget, trip.startDate, trip.endDate, spends, SOLO_DEMO_TODAY)
  const extra = soloTax(spends)

  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<SpendCategory>('food')
  const [aloneExtra, setAloneExtra] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    addSpend(title, category, rupeesToPaise(amount), rupeesToPaise(aloneExtra || 0))
    setTitle('')
    setAmount('')
    setAloneExtra('')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Money</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          Just you, so nothing to split. Here is what you can spend, and what travelling alone is costing you.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-slate-500 dark:text-slate-400">Left for the trip</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatMoney(money.left)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">of {formatMoney(money.budget)}</p>
          <ProgressBar className="mt-3" value={money.spent} max={money.budget} />
        </Card>
        <Card className="p-5">
          <p className="text-sm text-slate-500 dark:text-slate-400">You can spend per day from today</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatMoney(Math.max(0, money.perDayFromNow))}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">plan was {formatMoney(trip.dailyBudget)} a day</p>
        </Card>
        <Card className="border-bonfire-200 p-5 dark:border-bonfire-900">
          <p className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
            <Coins size={15} className="text-bonfire-600" />
            Solo tax so far
          </p>
          <p className="mt-1 text-2xl font-bold text-bonfire-700 tabular-nums dark:text-bonfire-300">{formatMoney(extra)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">paid extra only because you are alone</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <SectionHeader title="What you spent" icon={<Receipt size={18} />} />
          <ul className="divide-y divide-alpine-100 dark:divide-slate-800">
            {[...spends].reverse().map((spend) => (
              <li key={spend.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">{formatShortDate(spend.date)}</span>
                <span className="min-w-0 flex-1">
                  {spend.title}
                  {spend.soloExtra ? (
                    <span className="ml-2 text-xs text-bonfire-700 dark:text-bonfire-300">
                      {formatMoney(spend.soloExtra)} solo tax
                    </span>
                  ) : null}
                </span>
                <span className="font-medium tabular-nums">{formatMoney(spend.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <SectionHeader title="Add a spend" icon={<Wallet size={18} />} />
            <form onSubmit={submit} className="space-y-3">
              <Field label="What was it?">
                {(id) => <TextInput id={id} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Lunch" />}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount, ₹">
                  {(id) => (
                    <TextInput id={id} type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
                  )}
                </Field>
                <Field label="Type">
                  {(id) => (
                    <Select id={id} value={category} onChange={(e) => setCategory(e.target.value as SpendCategory)}>
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              <Field label="Extra because you were alone, ₹" hint="Optional. For example, the cost of a room for two.">
                {(id) => (
                  <TextInput id={id} type="number" min={0} value={aloneExtra} onChange={(e) => setAloneExtra(e.target.value)} />
                )}
              </Field>
              <Button type="submit" variant="primary" icon={<Plus size={16} />} disabled={!title.trim() || !(Number(amount) > 0)}>
                Add spend
              </Button>
            </form>
          </Card>

          <Card className="p-5">
            <SectionHeader title="Cut the solo tax" icon={<Lightbulb size={18} />} />
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {TIPS.map((tip) => (
                <li key={tip} className="flex gap-2">
                  <span className="text-bonfire-500">•</span>
                  {tip}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
