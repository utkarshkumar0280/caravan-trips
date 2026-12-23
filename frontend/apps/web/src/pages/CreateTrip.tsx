import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Copy, Shield, Trash2, UserPlus } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { ChoiceGroup } from '../components/ui/ChoiceGroup'
import { Field, TextInput } from '../components/ui/Field'
import { StepForm } from '../components/ui/StepForm'
import { PublicShell } from './public/PublicShell'
import { formatMoney, rupeesToPaise } from '../lib/money'
import {
  DROPOUT_RULE_LABELS,
  SPLIT_RULE_LABELS,
  emptyAgreement,
  useTripsStore,
  type DropoutRule,
  type SplitRule,
} from '../store/useTripsStore'
import { useAuthStore } from '../store/useAuthStore'
import { routes } from '../routes'

/**
 * Creating a group trip (DESIGN.md 6.3): the basics, the crew, then the money
 * agreement. The agreement comes before anyone books, which is the whole point
 * of putting it in the creation flow. Steps 2 and 3 can be skipped and done
 * later; the trip Overview nags until they are done.
 */
const STEPS = ['Basics', 'Add your crew', 'Money agreement'] as const

export function CreateTrip() {
  const navigate = useNavigate()
  const addTrip = useTripsStore((s) => s.addTrip)
  const account = useAuthStore((s) => s.account)
  const [step, setStep] = useState(0)

  // Step 1
  const [name, setName] = useState('')
  const [destination, setDestination] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  // Step 2
  const [invited, setInvited] = useState<string[]>([])
  // Step 3
  const [splitRule, setSplitRule] = useState<SplitRule>('shared-equal')
  const [perPerson, setPerPerson] = useState('')
  const [deposit, setDeposit] = useState('')
  const [optOutDate, setOptOutDate] = useState('')
  const [dropoutRule, setDropoutRule] = useState<DropoutRule>('they-pay')

  const datesBackwards = Boolean(startDate && endDate && endDate < startDate)
  const basicsDone = name.trim() !== '' && startDate !== '' && endDate !== '' && !datesBackwards

  const save = (withAgreement: boolean) => {
    const id = addTrip({
      kind: 'group',
      name: name.trim(),
      destination: destination.trim(),
      startDate,
      endDate,
      currency: 'INR',
      invited,
      agreement: withAgreement
        ? {
            ...emptyAgreement(),
            splitRule,
            perPersonEstimate: perPerson ? rupeesToPaise(perPerson) : null,
            deposit: deposit ? rupeesToPaise(deposit) : null,
            depositDue: '',
            optOutDate,
            dropoutRule,
            // You wrote it, so you have agreed to it. Everyone else still must.
            agreedBy: account ? { [account.email]: new Date().toISOString() } : {},
          }
        : null,
    })
    navigate(`${routes.trips}?new=${id}`)
  }

  const back = () => (step === 0 ? navigate(routes.trips) : setStep(step - 1))

  if (step === 0) {
    return (
      <PublicShell>
        <StepForm
          steps={STEPS}
          current={0}
          title="Start a group trip"
          lead="You will be its admin, so you can add people and choose who else can."
          onBack={back}
          onNext={() => setStep(1)}
          nextDisabled={!basicsDone}
        >
          <Field label="Trip name">
            {(id) => (
              <TextInput
                id={id}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="The Himalayan"
              />
            )}
          </Field>
          <Field label="Where are you going?" hint="Optional. You can fill this in later.">
            {(id) => (
              <TextInput
                id={id}
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Kasol and Manali"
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
              error={datesBackwards ? 'The last day comes before the first.' : null}
            >
              {(id) => (
                <TextInput id={id} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              )}
            </Field>
          </div>
          <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Shield size={14} className="mt-0.5 shrink-0 text-bonfire-600 dark:text-bonfire-400" />
            Money is kept in whole paise and split to the last one, so nobody quietly pays extra.
          </p>
        </StepForm>
      </PublicShell>
    )
  }

  if (step === 1) {
    return (
      <PublicShell>
        <StepForm
          steps={STEPS}
          current={1}
          title="Add your crew"
          lead="Everyone you add joins as crew. Only an admin can add people or make someone else an admin."
          onBack={back}
          onNext={() => setStep(2)}
          skip={{ label: 'Skip for now', onSkip: () => setStep(2) }}
        >
          <InviteList invited={invited} onChange={setInvited} tripName={name} />
        </StepForm>
      </PublicShell>
    )
  }

  const estimate = perPerson ? rupeesToPaise(perPerson) : 0

  return (
    <PublicShell>
      <StepForm
        steps={STEPS}
        current={2}
        title="Agree on money"
        lead="Settle this before anyone books. Everyone ticks to agree, and changing it asks everyone again."
        onBack={back}
        onNext={() => save(true)}
        nextLabel="Create the trip"
        skip={{ label: 'Skip for now', onSkip: () => save(false) }}
      >
        <ChoiceGroup
          name="splitRule"
          legend="How are costs split?"
          options={(Object.keys(SPLIT_RULE_LABELS) as SplitRule[]).map((value) => ({
            value,
            label: SPLIT_RULE_LABELS[value],
          }))}
          value={splitRule}
          onChange={setSplitRule}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Rough spend per person"
            hint={estimate > 0 ? `About ${formatMoney(estimate)} each.` : 'So nobody is surprised.'}
          >
            {(id) => (
              <TextInput
                id={id}
                type="number"
                inputMode="numeric"
                min={0}
                value={perPerson}
                onChange={(e) => setPerPerson(e.target.value)}
                placeholder="15000"
              />
            )}
          </Field>
          <Field label="Deposit" hint="What each person puts in up front.">
            {(id) => (
              <TextInput
                id={id}
                type="number"
                inputMode="numeric"
                min={0}
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
                placeholder="5000"
              />
            )}
          </Field>
        </div>

        <Field
          label="Opt-out date"
          hint="The last day someone can drop out without paying their share."
        >
          {(id) => (
            <TextInput id={id} type="date" value={optOutDate} onChange={(e) => setOptOutDate(e.target.value)} />
          )}
        </Field>

        <ChoiceGroup
          name="dropoutRule"
          legend="If someone drops out after that date"
          hint="The awkward conversation, had once, in advance."
          options={(Object.keys(DROPOUT_RULE_LABELS) as DropoutRule[]).map((value) => ({
            value,
            label: DROPOUT_RULE_LABELS[value],
          }))}
          value={dropoutRule}
          onChange={setDropoutRule}
        />
      </StepForm>
    </PublicShell>
  )
}

/** Who to invite. The invite link is the method we settled on (ADR-0020). */
function InviteList({
  invited,
  onChange,
  tripName,
}: {
  invited: string[]
  onChange: (invited: string[]) => void
  tripName: string
}) {
  const [name, setName] = useState('')
  const [copied, setCopied] = useState(false)
  const trimmed = name.trim()

  const add = () => {
    if (!trimmed || invited.includes(trimmed)) return
    onChange([...invited, trimmed])
    setName('')
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard?.writeText(`${window.location.origin}/join/demo-invite`)
      setCopied(true)
    } catch {
      // Clipboard blocked. The link is on screen anyway.
      setCopied(false)
    }
  }

  return (
    <div>
      {invited.length ? (
        <ul className="mb-3 divide-y divide-alpine-100 dark:divide-slate-800">
          {invited.map((person) => (
            <li key={person} className="flex items-center gap-3 py-2 text-sm">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-slate-300 text-xs font-semibold text-slate-500 dark:border-slate-600">
                {person.slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{person}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Joins as crew · has not joined yet
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove ${person}`}
                onClick={() => onChange(invited.filter((p) => p !== person))}
                icon={<Trash2 size={14} />}
              />
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <Field label="Their name" className="min-w-48 flex-1">
          {(id) => (
            <TextInput
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ankit"
            />
          )}
        </Field>
        <Button onClick={add} disabled={!trimmed} icon={<UserPlus size={15} />}>
          Add
        </Button>
      </div>

      <div className="mt-4 rounded-lg bg-alpine-50 p-3 dark:bg-slate-800">
        <p className="text-sm font-medium">Or send a link</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Anyone with the link joins {tripName || 'the trip'} as crew.
        </p>
        <Button size="sm" className="mt-2" onClick={copyLink} icon={<Copy size={14} />}>
          {copied ? 'Link copied' : 'Copy invite link'}
        </Button>
      </div>
    </div>
  )
}
