import { useState, type FormEvent } from 'react'
import type { Ticket, TicketType } from '../../types/plan'
import { addItem, changeItem } from '../../store/useTripData'
import { useMoneyBook } from '../expenses/MoneyBook'
import { Button } from '../ui/Button'
import { Field, Select, TextArea, TextInput } from '../ui/Field'

export const TICKET_TYPES: Record<TicketType, string> = {
  flight: 'Flight',
  train: 'Train',
  bus: 'Bus',
  taxi: 'Taxi',
  stay: 'Place to stay',
  activity: 'Activity',
}

export function TicketForm({
  tripId,
  date,
  ticket: latest,
  onDone,
}: {
  tripId: string
  date: string
  ticket?: Ticket
  onDone: () => void
}) {
  const { people, inTrip, solo, me } = useMoneyBook()
  // As it was when the form opened, so a friend's save meanwhile counts as a clash.
  const [ticket] = useState(latest)
  const [form, setForm] = useState({
    type: ticket?.type ?? ('stay' as TicketType),
    title: ticket?.title ?? '',
    booked: ticket?.booked ?? true,
    date: ticket?.date ?? date,
    time: ticket?.time ?? '',
    endDate: ticket?.endDate ?? '',
    endTime: ticket?.endTime ?? '',
    bookBy: ticket?.bookBy ?? '',
    provider: ticket?.provider ?? '',
    address: ticket?.address ?? '',
    note: ticket?.note ?? '',
  })
  const [who, setWho] = useState(ticket?.who ?? (solo ? [me] : inTrip))
  const set = (part: Partial<typeof form>) => setForm((now) => ({ ...now, ...part }))
  const choices = people.filter((p) => inTrip.includes(p.id) || ticket?.who.includes(p.id))

  const starts = `${form.date} ${form.time || '00:00'}`
  const ends = `${form.endDate || form.date} ${form.endTime || '23:59'}`
  const problem = !form.title.trim()
    ? 'Give it a name'
    : !form.date
      ? 'Pick a date'
      : ends < starts
        ? 'It cannot end before it starts'
        : who.length === 0
          ? 'Pick who it is for'
          : null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (problem) return
    const typed = {
      type: form.type,
      title: form.title.trim(),
      booked: form.booked,
      date: form.date,
      time: form.time || undefined,
      endDate: form.endDate || undefined,
      endTime: form.endTime || undefined,
      bookBy: (!form.booked && form.bookBy) || undefined,
      who,
      provider: form.provider.trim() || undefined,
      address: form.address.trim() || undefined,
      note: form.note.trim() || undefined,
    }
    if (ticket) changeItem('bookings', tripId, { ...ticket, ...typed, id: latest?.id ?? ticket.id })
    else addItem('bookings', tripId, { ...typed, createdAt: new Date().toISOString() })
    onDone()
  }

  const text = (
    label: string,
    name: 'date' | 'time' | 'endDate' | 'endTime' | 'bookBy' | 'provider' | 'address',
    type: 'text' | 'date' | 'time',
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      {(id) => (
        <TextInput
          id={id}
          type={type}
          value={form[name]}
          maxLength={type === 'text' ? 500 : undefined}
          onChange={(e) => set({ [name]: e.target.value })}
        />
      )}
    </Field>
  )

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What is it?" className="sm:col-span-2">
          {(id) => (
            <TextInput
              id={id}
              value={form.title}
              autoFocus
              maxLength={200}
              placeholder="Night bus to Manali"
              onChange={(e) => set({ title: e.target.value })}
            />
          )}
        </Field>
        <Field label="Type">
          {(id) => (
            <Select
              id={id}
              value={form.type}
              onChange={(e) => set({ type: e.target.value as TicketType })}
            >
              {Object.entries(TICKET_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Is it booked?">
          {(id) => (
            <Select
              id={id}
              value={form.booked ? 'yes' : 'no'}
              onChange={(e) => set({ booked: e.target.value === 'yes' })}
            >
              <option value="yes">Yes, booked</option>
              <option value="no">Still to book</option>
            </Select>
          )}
        </Field>
        {text(form.type === 'stay' ? 'First night' : 'Date', 'date', 'date')}
        {text(form.type === 'stay' ? 'Check-in time' : 'Time', 'time', 'time', 'Optional')}
        {text(form.type === 'stay' ? 'Day you leave' : 'Ends on', 'endDate', 'date', 'Optional')}
        {text(form.type === 'stay' ? 'Check-out time' : 'Ends at', 'endTime', 'time', 'Optional')}
        {form.booked ? null : text('Book it by', 'bookBy', 'date', 'Optional')}
        {text('Company or host', 'provider', 'text', 'Optional')}
        {text('Address', 'address', 'text', 'Optional')}
      </div>
      {solo ? null : (
        <fieldset>
          <legend className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Who is it for?
          </legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {choices.map((person) => (
              <label key={person.id} className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={who.includes(person.id)}
                  onChange={(e) =>
                    setWho((now) =>
                      e.target.checked ? [...now, person.id] : now.filter((id) => id !== person.id),
                    )
                  }
                  className="h-4 w-4 accent-alpine-700"
                />
                {person.shortName}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Field
        label="Note"
        hint={
          solo
            ? 'Leave out booking codes. A friend who joins later can read this.'
            : 'Leave out booking codes. Everyone in the trip can read this.'
        }
      >
        {(id) => (
          <TextArea
            id={id}
            rows={2}
            value={form.note}
            maxLength={2000}
            onChange={(e) => set({ note: e.target.value })}
          />
        )}
      </Field>
      <div className="flex items-center justify-end gap-2">
        <p className="mr-auto text-xs text-red-600 dark:text-red-400">
          {form.title.trim() ? problem : null}
        </p>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={problem !== null}>
          {ticket ? 'Save changes' : 'Add booking'}
        </Button>
      </div>
    </form>
  )
}
