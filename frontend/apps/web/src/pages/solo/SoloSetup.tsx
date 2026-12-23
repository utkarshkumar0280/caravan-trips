import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trash2, UserPlus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { ChoiceGroup } from '../../components/ui/ChoiceGroup'
import { Field, TextInput } from '../../components/ui/Field'
import { StepForm } from '../../components/ui/StepForm'
import { PublicShell } from '../public/PublicShell'
import {
  CHECK_IN_LABELS,
  COMPANY_LABELS,
  PACE_LABELS,
  SLEEP_LABELS,
  type CheckInWhen,
  type Company,
  type Pace,
  type Sleep,
  type TrustedContact,
} from '../../data/soloTrip'
import { isValidEmail } from '../../lib/auth'
import { formatMoney, rupeesToPaise } from '../../lib/money'
import { GRACE_MINUTES } from '../../lib/checkIns'
import { useAuthStore } from '../../store/useAuthStore'
import { useTripsStore } from '../../store/useTripsStore'
import { routes } from '../../routes'

/**
 * Setting up a solo trip, four steps (DESIGN.md 6.4):
 * where and when, your style, who should know you are safe, check and finish.
 *
 * It runs with no account too, as "try the setup", so anyone can see what it
 * asks before signing up. Nothing is saved until the last step.
 */
const STEPS = ['Where and when', 'Your style', 'Who should know', 'Check and finish'] as const

export function SoloSetup() {
  const navigate = useNavigate()
  const addTrip = useTripsStore((s) => s.addTrip)
  const account = useAuthStore((s) => s.account)
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // Step 1
  const [destination, setDestination] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  // Step 2
  const [pace, setPace] = useState<Pace>('balanced')
  const [sleep, setSleep] = useState<Sleep>('private')
  const [company, setCompany] = useState<Company>('meet')
  const [budget, setBudget] = useState('1800')
  // Step 3
  const [contacts, setContacts] = useState<TrustedContact[]>([])
  const [checkIn, setCheckIn] = useState<CheckInWhen>('night')

  const dailyBudget = rupeesToPaise(budget)
  const datesMakeSense = Boolean(startDate && endDate && endDate >= startDate)
  const back = () => (step === 0 ? navigate(routes.startSolo) : setStep(step - 1))
  const next = () => setStep(step + 1)

  const finish = () => {
    setSaving(true)
    setProblem(null)
    addTrip(
      {
        kind: 'solo',
        name: `${destination.trim()} on my own`,
        destination: destination.trim(),
        startDate,
        endDate,
        currency: 'INR',
        style: { pace, sleep, company, dailyBudget },
        contacts,
        checkIn,
      },
      (result) => {
        setSaving(false)
        if (!result.ok) return setProblem(result.problem)
        // With no account this was a try-out, which has no page of its own under /trips.
        navigate(account ? routes.trip(result.trip.id) : `${routes.solo}?trip=${result.trip.id}`)
      },
    )
  }

  const shell = (children: React.ReactNode) => <PublicShell>{children}</PublicShell>

  if (step === 0) {
    return shell(
      <StepForm
        steps={STEPS}
        current={0}
        title="Where and when"
        lead="Just the outline. You can change any of it later."
        onBack={back}
        onNext={next}
        nextDisabled={!destination.trim() || !datesMakeSense}
      >
        <Field label="Where are you going?">
          {(id) => (
            <TextInput
              id={id}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Rishikesh"
            />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First day">
            {(id) => (
              <TextInput id={id} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            )}
          </Field>
          <Field
            label="Last day"
            error={startDate && endDate && endDate < startDate ? 'The last day comes before the first.' : null}
          >
            {(id) => (
              <TextInput id={id} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            )}
          </Field>
        </div>
      </StepForm>,
    )
  }

  if (step === 1) {
    return shell(
      <StepForm
        steps={STEPS}
        current={1}
        title="Your style"
        lead="This shapes what Caravan suggests. Nothing here is fixed."
        onBack={back}
        onNext={next}
        nextDisabled={dailyBudget <= 0}
      >
        <ChoiceGroup
          name="pace"
          legend="How full do you want the days?"
          options={(Object.keys(PACE_LABELS) as Pace[]).map((value) => ({
            value,
            label: PACE_LABELS[value],
          }))}
          value={pace}
          onChange={setPace}
        />
        <ChoiceGroup
          name="sleep"
          legend="Where do you want to sleep?"
          options={(Object.keys(SLEEP_LABELS) as Sleep[]).map((value) => ({
            value,
            label: SLEEP_LABELS[value],
          }))}
          value={sleep}
          onChange={setSleep}
        />
        <ChoiceGroup
          name="company"
          legend="Do you want company?"
          options={(Object.keys(COMPANY_LABELS) as Company[]).map((value) => ({
            value,
            label: COMPANY_LABELS[value],
          }))}
          value={company}
          onChange={setCompany}
        />
        <Field
          label="Budget per day"
          hint={dailyBudget > 0 ? `${formatMoney(dailyBudget)} a day, food and beds included.` : 'In rupees.'}
          error={dailyBudget <= 0 ? 'Put in a number above zero.' : null}
        >
          {(id) => (
            <TextInput
              id={id}
              type="number"
              inputMode="numeric"
              min={0}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          )}
        </Field>
      </StepForm>,
    )
  }

  if (step === 2) {
    return shell(
      <StepForm
        steps={STEPS}
        current={2}
        title="Who should know you are safe?"
        lead={
          <>
            You promise to tap "I'm OK" by a time. Miss it and we remind you first, then email these
            people within {GRACE_MINUTES} minutes. You can skip this and add people later.
          </>
        }
        onBack={back}
        onNext={next}
        skip={{ label: 'Skip for now', onSkip: next }}
      >
        <ContactList contacts={contacts} onChange={setContacts} />
        <ChoiceGroup
          name="checkIn"
          legend="When should we expect to hear from you?"
          options={(Object.keys(CHECK_IN_LABELS) as CheckInWhen[]).map((value) => ({
            value,
            label: CHECK_IN_LABELS[value],
          }))}
          value={checkIn}
          onChange={setCheckIn}
        />
      </StepForm>,
    )
  }

  return shell(
    <StepForm
      steps={STEPS}
      current={3}
      title="Check and finish"
      lead="Everything here can be changed once the trip starts."
      onBack={back}
      onNext={finish}
      nextLabel="Start my trip"
      nextDisabled={saving}
    >
      {problem ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {problem}
        </p>
      ) : null}
      <dl className="divide-y divide-alpine-100 text-sm dark:divide-slate-800">
        <Summary label="Where" value={destination} />
        <Summary label="When" value={`${startDate} to ${endDate}`} />
        <Summary label="Pace" value={PACE_LABELS[pace]} />
        <Summary label="Sleeping" value={SLEEP_LABELS[sleep]} />
        <Summary label="Company" value={COMPANY_LABELS[company]} />
        <Summary label="Budget" value={`${formatMoney(dailyBudget)} a day`} />
        <Summary
          label="Check-ins"
          value={
            contacts.length
              ? `${CHECK_IN_LABELS[checkIn]}, telling ${contacts.map((c) => c.name).join(' and ')}`
              : 'Nobody yet. You can add someone later.'
          }
        />
      </dl>
    </StepForm>,
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 py-2.5">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}

/** Add the people who get an email if you go quiet. */
function ContactList({
  contacts,
  onChange,
}: {
  contacts: TrustedContact[]
  onChange: (contacts: TrustedContact[]) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const canAdd = name.trim() !== '' && isValidEmail(email)

  const add = () => {
    if (!canAdd) return
    onChange([
      ...contacts,
      {
        id: `${Date.now()}`,
        name: name.trim(),
        relation: '',
        email: email.trim().toLowerCase(),
        seesPlan: true,
      },
    ])
    setName('')
    setEmail('')
  }

  return (
    <div>
      {contacts.length ? (
        <ul className="mb-3 divide-y divide-alpine-100 dark:divide-slate-800">
          {contacts.map((contact) => (
            <li key={contact.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{contact.name}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{contact.email}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove ${contact.name}`}
                onClick={() => onChange(contacts.filter((c) => c.id !== contact.id))}
                icon={<Trash2 size={14} />}
              />
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <Field label="Their name" className="min-w-36 flex-1">
          {(id) => (
            <TextInput id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mum" />
          )}
        </Field>
        <Field label="Their email" className="min-w-48 flex-1">
          {(id) => (
            <TextInput
              id={id}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mum@example.com"
            />
          )}
        </Field>
        <Button onClick={add} disabled={!canAdd} icon={<UserPlus size={15} />}>
          Add
        </Button>
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        Alerts go by email only, and only to people with a Caravan account. We save your list now.
        The emails are not switched on yet, so tell your people your plan yourself until they are.
      </p>
    </div>
  )
}
