import { formatMoney, paiseToRupees, rupeesToPaise } from '../lib/money'
import {
  DROPOUT_RULE_LABELS,
  SPLIT_RULE_LABELS,
  type AgreementTerms,
  type DropoutRule,
  type SplitRule,
} from '../store/useTripsStore'
import { ChoiceGroup } from './ui/ChoiceGroup'
import { Field, TextInput } from './ui/Field'

/** The agreement while someone is typing it: amounts are still text, in rupees. */
export interface AgreementDraft {
  splitRule: SplitRule
  dropoutRule: DropoutRule
  perPerson: string
  deposit: string
  depositDue: string
  optOutDate: string
}

export const blankDraft: AgreementDraft = {
  splitRule: 'shared-equal',
  dropoutRule: 'they-pay',
  perPerson: '',
  deposit: '',
  depositDue: '',
  optOutDate: '',
}

const inRupees = (paise: number | null) => (paise === null ? '' : String(paiseToRupees(paise)))

export function draftFrom(terms: AgreementTerms): AgreementDraft {
  return {
    ...terms,
    perPerson: inRupees(terms.perPersonEstimate),
    deposit: inRupees(terms.deposit),
  }
}

/** An empty box, or a zero, means "not decided". */
export function termsFrom(draft: AgreementDraft): AgreementTerms {
  const deposit = rupeesToPaise(draft.deposit) || null
  return {
    splitRule: draft.splitRule,
    dropoutRule: draft.dropoutRule,
    perPersonEstimate: rupeesToPaise(draft.perPerson) || null,
    deposit,
    depositDue: deposit ? draft.depositDue : '',
    optOutDate: draft.optOutDate,
  }
}

/** What is wrong with it, or null. The server checks the same again. */
export function problemWith(draft: AgreementDraft, tripEnds: string): string | null {
  if (rupeesToPaise(draft.perPerson) < 0 || rupeesToPaise(draft.deposit) < 0)
    return 'Amounts must be more than zero.'
  if (tripEnds && (draft.optOutDate > tripEnds || draft.depositDue > tripEnds))
    return 'These dates must come before the trip ends.'
  return null
}

/** The money agreement's fields (DESIGN.md 6.5), for writing it and for changing it. */
export function AgreementForm({
  draft,
  onChange,
}: {
  draft: AgreementDraft
  onChange: (draft: AgreementDraft) => void
}) {
  const set = (part: Partial<AgreementDraft>) => onChange({ ...draft, ...part })
  const estimate = rupeesToPaise(draft.perPerson)

  return (
    <>
      <ChoiceGroup
        name="splitRule"
        legend="How are costs split?"
        options={(Object.keys(SPLIT_RULE_LABELS) as SplitRule[]).map((value) => ({
          value,
          label: SPLIT_RULE_LABELS[value],
        }))}
        value={draft.splitRule}
        onChange={(splitRule) => set({ splitRule })}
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
              value={draft.perPerson}
              onChange={(e) => set({ perPerson: e.target.value })}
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
              value={draft.deposit}
              onChange={(e) => set({ deposit: e.target.value })}
              placeholder="5000"
            />
          )}
        </Field>
        {rupeesToPaise(draft.deposit) > 0 ? (
          <Field label="Deposit due by">
            {(id) => (
              <TextInput
                id={id}
                type="date"
                value={draft.depositDue}
                onChange={(e) => set({ depositDue: e.target.value })}
              />
            )}
          </Field>
        ) : null}
      </div>

      <Field
        label="Opt-out date"
        hint="The last day someone can drop out without paying their share."
      >
        {(id) => (
          <TextInput
            id={id}
            type="date"
            value={draft.optOutDate}
            onChange={(e) => set({ optOutDate: e.target.value })}
          />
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
        value={draft.dropoutRule}
        onChange={(dropoutRule) => set({ dropoutRule })}
      />
    </>
  )
}
