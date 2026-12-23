import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, HandCoins } from 'lucide-react'
import {
  AgreementForm,
  blankDraft,
  draftFrom,
  problemWith,
  termsFrom,
} from '../../components/AgreementForm'
import { useTripChange } from '../../components/trip/useTripChange'
import { PersonAvatar, personFrom } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card, EmptyState, SectionHeader } from '../../components/ui/Card'
import { formatShortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import {
  DROPOUT_RULE_LABELS,
  SPLIT_RULE_LABELS,
  isTripAdmin,
  type MoneyAgreement,
  type SavedTrip,
} from '../../store/useTripsStore'
import { routes } from '../../routes'
import { PublicShell } from '../public/PublicShell'

/** `/trips/:tripId/money-agreement`: read it, tick it, and for admins, change it (DESIGN.md 7.10). */
export function AgreementPage({ trip }: { trip: SavedTrip }) {
  const { change, busy, problem } = useTripChange()
  const [editing, setEditing] = useState(false)
  const { agreement } = trip
  const admin = isTripAdmin(trip)

  let body: ReactNode
  if (editing) {
    body = <EditAgreement trip={trip} onClose={() => setEditing(false)} />
  } else if (!agreement) {
    body = (
      <EmptyState
        icon={<HandCoins size={28} />}
        title="Agree on money before you book"
        hint={
          admin
            ? 'Settle how costs are split and what happens if someone drops out, while nobody has paid yet.'
            : 'Ask an admin to set it up.'
        }
        action={
          admin ? (
            <Button variant="primary" onClick={() => setEditing(true)}>
              Set up the agreement
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    const youAgreed = trip.you ? Boolean(agreement.agreedBy[trip.you]) : true
    body = (
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <Terms agreement={agreement} />
          {agreement.changedAt ? (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Written by{' '}
              {trip.members?.find((m) => m.id === agreement.changedBy)?.name ?? 'an admin'} on{' '}
              {formatShortDate(agreement.changedAt)}.
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2 border-t border-alpine-100 pt-5 dark:border-slate-800">
            {youAgreed ? null : (
              <Button
                variant="primary"
                disabled={busy}
                icon={<Check size={15} />}
                onClick={() => void change((s) => s.agree(trip.id, agreement.version))}
              >
                I agree
              </Button>
            )}
            {admin ? <Button onClick={() => setEditing(true)}>Edit agreement</Button> : null}
          </div>
          {problem ? (
            <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
              {problem}
            </p>
          ) : null}
        </Card>
        <WhoAgreed trip={trip} agreement={agreement} />
      </div>
    )
  }

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-4xl py-8">
        <Link
          to={routes.trip(trip.id)}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft size={15} />
          {trip.name}
        </Link>
        <h1 className="font-display mt-3 mb-5 text-3xl font-bold">Money agreement</h1>
        {body}
      </div>
    </PublicShell>
  )
}

function Terms({ agreement }: { agreement: MoneyAgreement }) {
  const rows: [string, string][] = [
    ['How costs are split', SPLIT_RULE_LABELS[agreement.splitRule]],
    [
      'Rough spend each',
      agreement.perPersonEstimate ? formatMoney(agreement.perPersonEstimate) : 'Not decided',
    ],
    [
      'Deposit',
      agreement.deposit
        ? `${formatMoney(agreement.deposit)}${agreement.depositDue ? ` by ${formatShortDate(agreement.depositDue)}` : ''}`
        : 'None',
    ],
    [
      'Last day to drop out free',
      agreement.optOutDate ? formatShortDate(agreement.optOutDate) : 'Not decided',
    ],
    ['If someone drops out after that', DROPOUT_RULE_LABELS[agreement.dropoutRule]],
  ]
  return (
    <dl className="divide-y divide-alpine-100 text-sm dark:divide-slate-800">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
          <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function WhoAgreed({ trip, agreement }: { trip: SavedTrip; agreement: MoneyAgreement }) {
  const members = trip.members?.filter((m) => !m.removed) ?? []
  return (
    <Card className="p-5">
      <SectionHeader title="Who has agreed" />
      <ul className="space-y-3 text-sm">
        {members.map((member) => (
          <li key={member.id} className="flex items-center gap-3">
            <PersonAvatar person={personFrom(member)} />
            <span className="min-w-0 flex-1 truncate font-medium">{member.name}</span>
            {agreement.agreedBy[member.id] ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                <Check size={15} />
                Agreed
              </span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">Not yet</span>
            )}
          </li>
        ))}
        {(trip.invited ?? []).map((name, i) => (
          <li
            key={`${name}-${i}`}
            className="flex justify-between gap-3 text-slate-500 dark:text-slate-400"
          >
            <span className="truncate">{name}</span>
            <span className="shrink-0">Has not joined</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function EditAgreement({ trip, onClose }: { trip: SavedTrip; onClose: () => void }) {
  const { change, busy, problem } = useTripChange()
  const [draft, setDraft] = useState(trip.agreement ? draftFrom(trip.agreement) : blankDraft)
  const wrong = problemWith(draft, trip.endDate)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (wrong || busy) return
    const saved = await change((server) =>
      server.setAgreement(trip.id, termsFrom(draft), trip.agreement?.version ?? 0),
    )
    if (saved) onClose()
  }

  return (
    <Card className="p-5">
      <form onSubmit={save} noValidate className="space-y-5">
        <AgreementForm draft={draft} onChange={setDraft} />
        {trip.agreement ? (
          <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
            Saving asks everyone to agree again.
          </p>
        ) : null}
        {(wrong ?? problem) ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {wrong ?? problem}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={Boolean(wrong) || busy}>
            Save the agreement
          </Button>
        </div>
      </form>
    </Card>
  )
}
