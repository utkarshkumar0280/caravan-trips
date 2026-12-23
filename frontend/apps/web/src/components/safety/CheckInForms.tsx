import { useState, type FormEvent } from 'react'
import { deviceZone, momentOf } from '../../lib/checkIns'
import { datesBetween, toISODate } from '../../lib/dates'
import { addItem } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import { Button } from '../ui/Button'
import { Field, Select, TextInput } from '../ui/Field'

/** A long trip gets its first month. More can be added later, one by one. */
const MOST_DAYS = 30

function plan(tripId: string, date: string, time: string, zone: string, label: string): boolean {
  const at = momentOf(date, time, zone)
  if (Date.parse(at) <= Date.now()) return false
  addItem('checkIns', tripId, {
    date,
    time,
    zone,
    label,
    at,
    told: 0,
    createdAt: new Date().toISOString(),
  })
  return true
}

function ZoneField({ zone, onChange }: { zone: string; onChange: (zone: string) => void }) {
  const [zones] = useState(() => {
    const known = Intl.supportedValuesOf?.('timeZone') ?? []
    return [...new Set([deviceZone(), ...known])]
  })
  return (
    <Field label="Time zone" hint="Where you will be. Your phone's own zone is picked already.">
      {(id) => (
        <Select id={id} value={zone} onChange={(e) => onChange(e.target.value)}>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replaceAll('_', ' ')}
            </option>
          ))}
        </Select>
      )}
    </Field>
  )
}

/** Every morning, every night, or both, for the days of the trip that are left. */
export function SwitchOnCheckIns({ trip }: { trip: SavedTrip }) {
  const [morning, setMorning] = useState(trip.checkIn === 'morning')
  const [night, setNight] = useState(trip.checkIn !== 'morning')
  const [morningAt, setMorningAt] = useState('09:00')
  const [nightAt, setNightAt] = useState('21:00')
  const [zone, setZone] = useState(deviceZone)
  const today = toISODate()
  const from = trip.startDate > today ? trip.startDate : today
  const days = datesBetween(from, trip.endDate).slice(0, MOST_DAYS)
  const ready = (morning && morningAt !== '') || (night && nightAt !== '')

  if (days.length === 0)
    return (
      <p className="text-sm text-slate-600 dark:text-slate-300">
        This trip is over, so there is nothing to check in for.
      </p>
    )

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    for (const day of days) {
      if (morning) plan(trip.id, day, morningAt, zone, 'Morning')
      if (night) plan(trip.id, day, nightAt, zone, 'Night')
    }
  }
  const row = (
    label: string,
    on: boolean,
    setOn: (on: boolean) => void,
    at: string,
    setAt: (at: string) => void,
  ) => (
    <div className="flex items-center gap-3">
      <label className="flex w-40 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => setOn(e.target.checked)}
          className="h-4 w-4 accent-alpine-700"
        />
        {label}
      </label>
      <TextInput
        type="time"
        aria-label={`${label} at`}
        value={at}
        disabled={!on}
        onChange={(e) => setAt(e.target.value)}
        className="w-32"
      />
    </div>
  )

  return (
    <form onSubmit={submit} className="space-y-4">
      {row('Every morning', morning, setMorning, morningAt, setMorningAt)}
      {row('Every night', night, setNight, nightAt, setNightAt)}
      <ZoneField zone={zone} onChange={setZone} />
      <Button type="submit" variant="primary" disabled={!ready}>
        Switch on check-ins
      </Button>
    </form>
  )
}

/** One extra promise, like "back from the trek by 17:00". */
export function AddCheckIn({ trip, onDone }: { trip: SavedTrip; onDone: () => void }) {
  const today = toISODate()
  const [label, setLabel] = useState('')
  const [date, setDate] = useState(trip.startDate > today ? trip.startDate : today)
  const [time, setTime] = useState('')
  const [zone, setZone] = useState(deviceZone)
  const [problem, setProblem] = useState<string | null>(null)
  const ready = label.trim() !== '' && date !== '' && time !== ''

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    if (plan(trip.id, date, time, zone, label.trim())) onDone()
    else setProblem('That time has already passed.')
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="What for?">
        {(id) => (
          <TextInput
            id={id}
            value={label}
            autoFocus
            maxLength={80}
            placeholder="Back from the trek"
            onChange={(e) => setLabel(e.target.value)}
          />
        )}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Day">
          {(id) => (
            <TextInput id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          )}
        </Field>
        <Field label="By" error={problem}>
          {(id) => (
            <TextInput id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          )}
        </Field>
      </div>
      <ZoneField zone={zone} onChange={setZone} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!ready}>
          Add check-in
        </Button>
      </div>
    </form>
  )
}
