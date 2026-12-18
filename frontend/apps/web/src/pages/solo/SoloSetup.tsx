import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Field, TextInput } from '../../components/ui/Field'
import { cx } from '../../lib/cx'
import { PublicShell } from '../public/PublicShell'
import { useSoloStore, type Pace, type SoloSetup as Setup, type StayStyle } from '../../store/useSoloStore'

/*
  Solo setup: three short steps, then a summary.

  Product thinking: a solo traveller is deciding everything alone, so every
  question has a sensible answer picked already. Pressing Next all the way
  through still gives a good trip. The safety step comes before the summary on
  purpose: it is the one thing a solo traveller should not skip, but it is
  still allowed ("Skip for now").
*/

const STEPS = ['Where and when', 'Your style', 'Who should know you are safe', 'Check and finish'] as const

const PACES: { value: Pace; label: string; hint: string }[] = [
  { value: 'slow', label: 'Slow', hint: 'One thing a day, lots of rest' },
  { value: 'balanced', label: 'Balanced', hint: 'Mornings out, afternoons free' },
  { value: 'packed', label: 'Packed', hint: 'See as much as I can' },
]

const STAYS: { value: StayStyle; label: string; hint: string }[] = [
  { value: 'dorm', label: 'Hostel dorm', hint: 'Cheapest, easy to meet people' },
  { value: 'private-hostel', label: 'Private room in a hostel', hint: 'Your own door, people nearby' },
  { value: 'hotel', label: 'Hotel', hint: 'Quiet, but you pay for two' },
]

const initial: Setup = {
  destination: 'Rishikesh',
  startDate: '2026-12-26',
  endDate: '2026-12-30',
  pace: 'balanced',
  stay: 'private-hostel',
  wantsCompany: true,
  dailyBudgetRupees: 3000,
  contactName: '',
  contactEmail: '',
  checkInTimes: ['morning', 'evening'],
}

export function SoloSetup() {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Setup>(initial)
  const saveSetup = useSoloStore((s) => s.saveSetup)
  const resetDemo = useSoloStore((s) => s.resetDemo)
  const navigate = useNavigate()
  const update = (patch: Partial<Setup>) => setAnswers((a) => ({ ...a, ...patch }))
  const datesOk = answers.startDate !== '' && answers.endDate >= answers.startDate
  const canNext = step !== 0 || (answers.destination.trim() !== '' && datesOk)

  const finish = () => {
    resetDemo()
    saveSetup(answers)
    navigate('/solo')
  }

  return (
    <PublicShell>
      <Link
        to="/start/solo"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft size={15} />
        Back
      </Link>
      <h1 className="font-display mt-4 text-3xl font-bold">Plan a solo trip</h1>

      <ol className="mt-5 flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? 'step' : undefined}
            className={cx(
              'flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium',
              index === step
                ? 'bg-alpine-800 text-white'
                : index < step
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
            )}
          >
            {index < step ? <Check size={12} /> : <span>{index + 1}</span>}
            {label}
          </li>
        ))}
      </ol>

      <Card className="mt-6 max-w-2xl p-6">
        <h2 className="text-lg font-semibold">{STEPS[step]}</h2>

        {step === 0 ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Where are you going?" className="sm:col-span-2">
              {(id) => (
                <TextInput
                  id={id}
                  value={answers.destination}
                  onChange={(e) => update({ destination: e.target.value })}
                />
              )}
            </Field>
            <Field label="First day">
              {(id) => (
                <TextInput
                  id={id}
                  type="date"
                  value={answers.startDate}
                  onChange={(e) => update({ startDate: e.target.value })}
                />
              )}
            </Field>
            <Field label="Last day" error={datesOk ? null : 'The last day cannot be before the first day.'}>
              {(id) => (
                <TextInput
                  id={id}
                  type="date"
                  value={answers.endDate}
                  onChange={(e) => update({ endDate: e.target.value })}
                />
              )}
            </Field>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="mt-4 space-y-5">
            <ChoiceGroup
              legend="Your pace"
              options={PACES}
              value={answers.pace}
              onChange={(pace) => update({ pace })}
            />
            <ChoiceGroup
              legend="Where you like to sleep"
              options={STAYS}
              value={answers.stay}
              onChange={(stay) => update({ stay })}
            />
            <ChoiceGroup
              legend="Company"
              options={[
                { value: 'yes', label: 'Happy to meet people', hint: 'Show me group walks and shared taxis' },
                { value: 'no', label: 'Mostly on my own', hint: 'Keep it quiet' },
              ]}
              value={answers.wantsCompany ? 'yes' : 'no'}
              onChange={(v) => update({ wantsCompany: v === 'yes' })}
            />
            <Field label="Budget per day, in rupees" hint="Stay, food, transport and activities together.">
              {(id) => (
                <TextInput
                  id={id}
                  type="number"
                  min={0}
                  value={answers.dailyBudgetRupees}
                  onChange={(e) => update({ dailyBudgetRupees: Number(e.target.value) || 0 })}
                />
              )}
            </Field>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="mt-4 space-y-5">
            <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              Pick one person. They see your plan and where you sleep, and Caravan emails them only if you
              miss a check-in and do not answer the reminders, 15 minutes after the check-in time.
            </p>
            <Field label="Their name" hint="You can add more people later.">
              {(id) => (
                <TextInput
                  id={id}
                  placeholder="For example, Mom"
                  value={answers.contactName}
                  onChange={(e) => update({ contactName: e.target.value })}
                />
              )}
            </Field>
            <Field label="Their email" hint="Alerts go by email only, to people with a Caravan account.">
              {(id) => (
                <TextInput
                  id={id}
                  type="email"
                  placeholder="name@example.com"
                  value={answers.contactEmail}
                  onChange={(e) => update({ contactEmail: e.target.value })}
                />
              )}
            </Field>
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                When should you check in?
              </legend>
              <div className="flex flex-wrap gap-3">
                {(['morning', 'evening'] as const).map((time) => (
                  <label key={time} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={answers.checkInTimes.includes(time)}
                      onChange={(e) =>
                        update({
                          checkInTimes: e.target.checked
                            ? [...answers.checkInTimes, time]
                            : answers.checkInTimes.filter((t) => t !== time),
                        })
                      }
                    />
                    {time === 'morning' ? 'Every morning by 9 AM' : 'Every night by 9 PM'}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="mt-4 space-y-3 text-sm">
            <Summary label="Trip" value={`${answers.destination}, ${answers.startDate} to ${answers.endDate}`} />
            <Summary label="Pace" value={PACES.find((p) => p.value === answers.pace)?.label ?? ''} />
            <Summary label="Sleep" value={STAYS.find((s) => s.value === answers.stay)?.label ?? ''} />
            <Summary label="Company" value={answers.wantsCompany ? 'Happy to meet people' : 'Mostly on my own'} />
            <Summary label="Budget" value={`₹${answers.dailyBudgetRupees.toLocaleString('en-IN')} a day`} />
            <Summary
              label="Safety"
              value={
                answers.contactName.trim()
                  ? `${answers.contactName.trim()}${answers.contactEmail.trim() ? ` (${answers.contactEmail.trim()})` : ''} · check-ins ${answers.checkInTimes.join(' and ') || 'off'}`
                  : 'Nobody yet. You can add someone on the Safety page.'
              }
            />
            <p className="rounded-lg bg-bonfire-50 p-3 text-bonfire-800 dark:bg-bonfire-900/30 dark:text-bonfire-200">
              Later, Caravan's AI turns these answers into a drafted plan that you confirm. That part is not
              built yet, so the next screen shows the Rishikesh demo trip.
            </p>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {step > 0 ? (
            <Button variant="secondary" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : null}
          {step < 3 ? (
            <Button variant="primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
              Next
              <ArrowRight size={16} />
            </Button>
          ) : (
            <Button variant="primary" onClick={finish}>
              Finish and see my trip
            </Button>
          )}
          {step === 2 ? (
            <Button variant="ghost" onClick={() => setStep(3)}>
              Skip for now
            </Button>
          ) : null}
        </div>
      </Card>
    </PublicShell>
  )
}

function ChoiceGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string
  options: { value: T; label: string; hint: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              'cursor-pointer rounded-lg border px-3 py-2 text-sm transition',
              value === option.value
                ? 'border-alpine-600 bg-alpine-50 dark:border-alpine-400 dark:bg-slate-800'
                : 'border-alpine-100 hover:border-alpine-300 dark:border-slate-800',
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={legend}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="block font-medium">{option.label}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{option.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="w-20 shrink-0 text-slate-500 dark:text-slate-400">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}
