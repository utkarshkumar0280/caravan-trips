import { useState, type FormEvent, type ReactNode } from 'react'
import { Backpack, CalendarCheck, Check as Tick, FileText, Luggage, Plus } from 'lucide-react'
import { useMoneyBook } from '../../components/expenses/MoneyBook'
import { RowActions } from '../../components/plan/RowActions'
import { Button } from '../../components/ui/Button'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import { Field, Select, TextInput } from '../../components/ui/Field'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { cx } from '../../lib/cx'
import { formatShortDate } from '../../lib/dates'
import { addItem, changeItem, markItem, removeItem, rowKey } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import type { Check, CheckGroup } from '../../types/plan'
import { TripFrame, type TripItemsNow } from './TripFrame'

const GROUPS: { id: CheckGroup; label: string; blurb: string; icon: ReactNode; own: boolean }[] = [
  {
    id: 'before',
    label: 'Before you leave',
    blurb: 'Jobs for one person. One tick does it for everyone.',
    icon: <CalendarCheck size={18} />,
    own: false,
  },
  {
    id: 'packing',
    label: 'Packing',
    blurb: 'Everyone ticks their own.',
    icon: <Backpack size={18} />,
    own: true,
  },
  {
    id: 'documents',
    label: 'Documents',
    blurb: 'What hotels, trains and checkpoints ask for.',
    icon: <FileText size={18} />,
    own: true,
  },
  {
    id: 'on-the-trip',
    label: 'On the trip',
    blurb: 'Small things for later.',
    icon: <Luggage size={18} />,
    own: false,
  },
]

/** A start for an empty list. General things only, nothing a trip might not need. */
const USUAL: [CheckGroup, string][] = [
  ['before', 'Tell the bank you are travelling'],
  ['before', 'Save the offline map'],
  ['packing', 'Phone charger and power bank'],
  ['packing', 'Your own medicines'],
  ['packing', 'A warm layer'],
  ['packing', 'Water bottle'],
  ['documents', 'Photo ID'],
  ['documents', 'Copies of your tickets, saved offline'],
]

const isDone = (check: Check, who: string) =>
  check.perPerson ? who in check.ticks : Object.keys(check.ticks).length > 0

/** `/trips/:tripId/checklists` (DESIGN.md 7.11). */
export function TripChecklists({ trip }: { trip: SavedTrip }) {
  const solo = trip.kind === 'solo'
  return (
    <TripFrame
      trip={trip}
      title="Checklists"
      lead={
        solo
          ? 'Tick things off as you go.'
          : 'Shared jobs get one tick. Packing is your own, so nobody can tick your boots for you.'
      }
    >
      {(items) => <Groups trip={trip} items={items} />}
    </TripFrame>
  )
}

function Groups({ trip, items }: { trip: SavedTrip; items: TripItemsNow }) {
  const { me } = useMoneyBook()
  const { checklist } = items
  const done = checklist.filter((c) => isDone(c, me)).length
  const add = (group: CheckGroup, text: string, perPerson: boolean) =>
    addItem('checklist', trip.id, {
      group,
      text,
      perPerson,
      ticks: {},
      createdAt: new Date().toISOString(),
    })

  return (
    <>
      <Card className="p-5">
        <div className="mb-2 flex items-end justify-between">
          <p className="text-sm font-medium">Done, for you</p>
          <p className="text-2xl font-semibold">
            {done}
            <span className="text-base font-normal text-slate-400"> / {checklist.length}</span>
          </p>
        </div>
        <ProgressBar value={done} max={checklist.length} tone="pine" />
        {checklist.length === 0 ? (
          <Button
            className="mt-4"
            onClick={() => USUAL.forEach(([group, text]) => add(group, text, group !== 'before'))}
          >
            Start with the usual things
          </Button>
        ) : null}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {GROUPS.map(({ id, label, blurb, icon, own }) => (
          <Card key={id} className="p-5">
            <SectionHeader
              icon={icon}
              title={label}
              subtitle={trip.kind === 'solo' ? undefined : blurb}
            />
            <ul className="divide-y divide-alpine-50 dark:divide-slate-800">
              {checklist
                .filter((c) => c.group === id)
                .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
                .map((check) => (
                  <CheckRow
                    key={rowKey(check.id)}
                    tripId={trip.id}
                    check={check}
                    waiting={items.waiting.has(check.id)}
                  />
                ))}
            </ul>
            <AddLine label={label} onAdd={(text) => add(id, text, own)} />
          </Card>
        ))}
      </div>
    </>
  )
}

function AddLine({ label, onAdd }: { label: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    onAdd(text.trim())
    setText('')
  }
  return (
    <form onSubmit={submit} className="mt-3 flex gap-2">
      <TextInput
        aria-label={`Add to ${label}`}
        value={text}
        maxLength={200}
        placeholder="Add something"
        onChange={(e) => setText(e.target.value)}
      />
      <Button type="submit" icon={<Plus size={14} />} disabled={!text.trim()}>
        Add
      </Button>
    </form>
  )
}

function CheckRow({ tripId, check, waiting }: { tripId: string; check: Check; waiting: boolean }) {
  const { me, inTrip, person, solo } = useMoneyBook()
  const [editing, setEditing] = useState(false)
  const done = isDone(check, me)

  if (editing)
    return (
      <li className="py-3">
        <CheckForm tripId={tripId} check={check} onDone={() => setEditing(false)} />
      </li>
    )
  return (
    <li className="flex items-start gap-3 py-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={check.text}
        onClick={() => markItem('checklist', tripId, check, { by: me, on: !done })}
        className={cx(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition',
          done
            ? 'border-emerald-600 bg-emerald-600 text-white'
            : 'border-alpine-300 hover:border-alpine-500 dark:border-slate-600',
        )}
      >
        {done ? <Tick size={13} strokeWidth={3} /> : null}
      </button>
      <div className="min-w-0 flex-1 text-sm">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={
              done
                ? 'text-slate-500 line-through dark:text-slate-400'
                : 'text-slate-700 dark:text-slate-200'
            }
          >
            {check.text}
          </span>
          {check.due ? <Badge tone="neutral">by {formatShortDate(check.due)}</Badge> : null}
          {check.assignee ? <Badge tone="alpine">{person(check.assignee).shortName}</Badge> : null}
          {waiting ? <Badge tone="amber">Waiting to send</Badge> : null}
        </p>
        {solo ? null : check.perPerson ? (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {whoIsReady(check, inTrip, (id) => person(id).shortName)}
          </p>
        ) : done ? (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            ticked by{' '}
            {Object.keys(check.ticks)
              .map((id) => person(id).shortName)
              .join(', ')}
          </p>
        ) : null}
      </div>
      <RowActions
        name={check.text}
        onEdit={() => setEditing(true)}
        onDelete={() => removeItem('checklist', tripId, check)}
      />
    </li>
  )
}

function whoIsReady(check: Check, inTrip: string[], nameOf: (id: string) => string): string {
  const ready = inTrip.filter((id) => id in check.ticks)
  if (ready.length === 0) return 'Nobody has it yet'
  if (ready.length === inTrip.length) return 'Everybody has it'
  return `${ready.map(nameOf).join(', ')} of ${inTrip.length}`
}

function CheckForm({
  tripId,
  check: latest,
  onDone,
}: {
  tripId: string
  check: Check
  onDone: () => void
}) {
  const { people, inTrip, solo } = useMoneyBook()
  // As it was when the form opened, so a friend's save meanwhile counts as a clash.
  const [check] = useState(latest)
  const [text, setText] = useState(check.text)
  // One choice instead of two: everybody, or one of you, or whoever gets to it.
  const [whose, setWhose] = useState(check.perPerson ? 'everybody' : (check.assignee ?? 'anyone'))
  const [due, setDue] = useState(check.due ?? '')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    changeItem('checklist', tripId, {
      ...check,
      id: latest.id,
      text: text.trim(),
      perPerson: whose === 'everybody',
      assignee: whose === 'everybody' || whose === 'anyone' ? undefined : whose,
      due: due || undefined,
    })
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="What">
        {(id) => (
          <TextInput
            id={id}
            value={text}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
          />
        )}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {solo ? null : (
          <Field label="Who does it">
            {(id) => (
              <Select id={id} value={whose} onChange={(e) => setWhose(e.target.value)}>
                <option value="anyone">Anyone, once for all</option>
                <option value="everybody">Everybody, their own</option>
                {people
                  .filter((p) => inTrip.includes(p.id) || p.id === check.assignee)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.shortName}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Done by" hint="Optional">
          {(id) => (
            <TextInput id={id} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          )}
        </Field>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!text.trim()}>
          Save changes
        </Button>
      </div>
    </form>
  )
}
