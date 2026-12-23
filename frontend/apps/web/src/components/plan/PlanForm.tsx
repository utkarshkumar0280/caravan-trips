import { useState, type FormEvent } from 'react'
import type { Plan, PlanKind } from '../../types/plan'
import { addItem, changeItem } from '../../store/useTripData'
import { Button } from '../ui/Button'
import { Field, Select, TextArea, TextInput } from '../ui/Field'

export const PLAN_KINDS: Record<PlanKind, string> = {
  activity: 'Something to do',
  food: 'Food',
  travel: 'Getting around',
  rest: 'Rest',
}

interface PlanFormProps {
  tripId: string
  /** The day it starts on. It can be moved to another. */
  date: string
  plan?: Plan
  onDone: () => void
}

export function PlanForm({ tripId, date, plan: latest, onDone }: PlanFormProps) {
  // As it was when the form opened, so a friend's save meanwhile counts as a clash.
  const [plan] = useState(latest)
  const [title, setTitle] = useState(plan?.title ?? '')
  const [kind, setKind] = useState<PlanKind>(plan?.kind ?? 'activity')
  const [day, setDay] = useState(plan?.date ?? date)
  const [time, setTime] = useState(plan?.time ?? '')
  const [place, setPlace] = useState(plan?.place ?? '')
  const [note, setNote] = useState(plan?.note ?? '')
  const ready = title.trim() !== '' && day !== ''

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    const typed = {
      title: title.trim(),
      kind,
      date: day,
      time: time || undefined,
      place: place.trim() || undefined,
      note: note.trim() || undefined,
    }
    if (plan) changeItem('plans', tripId, { ...plan, ...typed, id: latest?.id ?? plan.id })
    else addItem('plans', tripId, { ...typed, createdAt: new Date().toISOString() })
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What is the plan?" className="sm:col-span-2">
          {(id) => (
            <TextInput
              id={id}
              value={title}
              autoFocus
              maxLength={200}
              placeholder="Walk up to Key Monastery"
              onChange={(e) => setTitle(e.target.value)}
            />
          )}
        </Field>
        <Field label="Day">
          {(id) => (
            <TextInput id={id} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          )}
        </Field>
        <Field label="Time" hint="Optional. Leave it empty for any time that day.">
          {(id) => (
            <TextInput id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          )}
        </Field>
        <Field label="Kind">
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as PlanKind)}>
              {Object.entries(PLAN_KINDS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Where" hint="Optional">
          {(id) => (
            <TextInput
              id={id}
              value={place}
              maxLength={500}
              onChange={(e) => setPlace(e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field label="Note" hint="Optional">
        {(id) => (
          <TextArea
            id={id}
            rows={2}
            value={note}
            maxLength={2000}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!ready}>
          {plan ? 'Save changes' : 'Add to the plan'}
        </Button>
      </div>
    </form>
  )
}
