import { useState, type FormEvent } from 'react'
import { Coins, Lightbulb, Plus, Receipt, Wallet } from 'lucide-react'
import { SoloLayout } from '../../components/layout/SoloLayout'
import { Card, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Field, Select, TextInput } from '../../components/ui/Field'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { DEMO_TODAY, type SpendCategory } from '../../data/soloTrip'
import { formatShortDate } from '../../lib/dates'
import { formatMoney, rupeesToPaise } from '../../lib/money'
import { budgetPicture, soloTax, tripDays } from '../../lib/soloMoney'
import { useSoloDemo } from '../../store/useSoloDemo'
import { useSoloView, type SoloPageProps } from './useSoloView'

/**
 * Money for one (DESIGN.md 7.16). Nothing to split, so the questions change:
 * how much can I spend today, and what am I paying extra only because I am
 * alone? That second one is the "solo tax". Seeing it is the first step to
 * cutting it.
 */
const CATEGORIES: Record<SpendCategory, string> = {
  food: 'Food',
  transport: 'Transport',
  stay: 'Stay',
  activity: 'Activity',
  other: 'Other',
}

const TIPS = [
  'A private room in a hostel often costs less than a hotel single, and you still have your own door.',
  'Ask the hostel desk about shared taxis and split the fare.',
  'Ask tour operators if they drop the single supplement off-season.',
  'Pick stays that price per person, not per room.',
]

export function SoloMoney({ trip: yours }: SoloPageProps) {
  const view = useSoloView(yours)
  const { trip } = view

  return (
    <SoloLayout view={view}>
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-3xl font-bold">Money</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            Just you, so nothing to split. Here is what you can spend.
          </p>
        </div>

        {view.kind === 'demo' ? (
          <DemoMoney />
        ) : (
          <Card className="p-5">
            <SectionHeader
              title="Your budget"
              subtitle="Only you can see it, even if a friend joins later."
              icon={<Wallet size={18} />}
            />
            <p className="font-display text-2xl font-bold">
              {formatMoney(trip.style.dailyBudget * tripDays(trip.startDate, trip.endDate))}
            </p>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              {formatMoney(trip.style.dailyBudget)} a day for{' '}
              {tripDays(trip.startDate, trip.endDate)} days
            </p>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              Adding what you spend on your own trips is being built next. The demo shows how it
              will look.
            </p>
          </Card>
        )}

        <Card className="p-5">
          <SectionHeader title="Cut the solo tax" icon={<Lightbulb size={18} />} />
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600 marker:text-bonfire-500 dark:text-slate-300">
            {TIPS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </Card>
      </div>
    </SoloLayout>
  )
}

function DemoMoney() {
  const { trip } = useSoloView(undefined)
  const spends = useSoloDemo((s) => s.spends)
  const { dailyBudget } = trip.style
  const money = budgetPicture(dailyBudget, trip.startDate, trip.endDate, spends, DEMO_TODAY)

  return (
    <>
      <div className="grid gap-5 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-slate-500 dark:text-slate-400">Left for the trip</p>
          <p className="font-display mt-1 text-2xl font-bold">{formatMoney(money.left)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            of {formatMoney(money.budget)}
          </p>
          <ProgressBar className="mt-3" value={money.spent} max={money.budget} tone="bonfire" />
        </Card>
        <Card className="p-5">
          <p className="text-sm text-slate-500 dark:text-slate-400">Per day from today</p>
          <p className="font-display mt-1 text-2xl font-bold">
            {formatMoney(Math.max(0, money.perDayFromNow))}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            the plan was {formatMoney(dailyBudget)} a day
          </p>
        </Card>
        <Card className="border-bonfire-200 p-5 dark:border-bonfire-900">
          <p className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
            <Coins size={15} className="text-bonfire-600" />
            Solo tax so far
          </p>
          <p className="font-display mt-1 text-2xl font-bold text-bonfire-700 dark:text-bonfire-300">
            {formatMoney(soloTax(spends))}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            paid only because you are alone
          </p>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <SectionHeader title="What you spent" icon={<Receipt size={18} />} />
          <ul className="divide-y divide-alpine-100 dark:divide-slate-800">
            {[...spends].reverse().map((spend) => (
              <li key={spend.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">
                  {formatShortDate(spend.date)}
                </span>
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
        <AddSpend />
      </div>
    </>
  )
}

function AddSpend() {
  const addSpend = useSoloDemo((s) => s.addSpend)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<SpendCategory>('food')
  const [extra, setExtra] = useState('')

  const paise = rupeesToPaise(amount)
  const extraPaise = rupeesToPaise(extra)
  const tooMuch = extraPaise > paise
  const ready = title.trim() !== '' && paise > 0 && extraPaise >= 0 && !tooMuch

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    addSpend({
      title: title.trim(),
      category,
      amount: paise,
      soloExtra: extraPaise || undefined,
    })
    setTitle('')
    setAmount('')
    setExtra('')
  }

  return (
    <Card className="p-5">
      <SectionHeader title="Add a spend" icon={<Wallet size={18} />} />
      <form onSubmit={submit} className="space-y-3">
        <Field label="What was it?">
          {(id) => (
            <TextInput
              id={id}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Lunch"
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount in rupees">
            {(id) => (
              <TextInput
                id={id}
                type="number"
                inputMode="decimal"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            )}
          </Field>
          <Field label="Type">
            {(id) => (
              <Select
                id={id}
                value={category}
                onChange={(e) => setCategory(e.target.value as SpendCategory)}
              >
                {Object.entries(CATEGORIES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field
          label="Extra because you were alone"
          hint="Optional. Half of a room for two, for example."
          error={tooMuch ? 'This cannot be more than the amount.' : null}
        >
          {(id) => (
            <TextInput
              id={id}
              type="number"
              inputMode="decimal"
              min={0}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" icon={<Plus size={16} />} disabled={!ready}>
          Add spend
        </Button>
      </form>
    </Card>
  )
}
