import { useState, type FormEvent } from 'react'
import { CircleCheck, Coffee, HeartHandshake, ShieldCheck, UserPlus, Users } from 'lucide-react'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Field, TextInput } from '../../components/ui/Field'
import { soloTripSeed } from '../../data/soloTrip'
import { useSoloStore } from '../../store/useSoloStore'
import { formatShortDate } from '../../lib/dates'

/*
  Meet people: company when you want it, never forced.

  Loneliness and eating alone came third in the research, after safety and
  money. The answer here is small, open plans in public places (a hostel
  walk, a shared taxi, a communal dinner) rather than a dating-style
  "find a buddy" profile, which raises safety questions we are not ready for.

  Decided by Utkarsh on Dec 18: Meet people stays as plans run by hostels and
  guides. No traveller-to-traveller meetups for now.

  At the bottom: invite a friend. This is the bridge between the two kinds of
  trip. The moment you invite someone, this trip becomes a group trip and you
  are its admin (ADR-0020, ADR-0021). Nothing is copied or moved.
*/

export function SoloMeet() {
  const joined = useSoloStore((s) => s.joined)
  const join = useSoloStore((s) => s.join)
  const leave = useSoloStore((s) => s.leave)
  const kind = useSoloStore((s) => s.kind)
  const invited = useSoloStore((s) => s.invited)
  const inviteFriend = useSoloStore((s) => s.inviteFriend)
  const [friend, setFriend] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    inviteFriend(friend)
    setFriend('')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Meet people</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          Small plans you can join, run by hostels and guides, in public places. Only first names are shared, never phone numbers.
        </p>
      </div>

      <ul className="grid gap-4 md:grid-cols-2">
        {soloTripSeed.meetups.map((m) => {
          const isIn = joined.includes(m.id)
          return (
            <li key={m.id}>
              <Card className="flex h-full flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatShortDate(m.date)} · {m.time}
                    </p>
                    <p className="mt-0.5 font-semibold">{m.title}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {m.host} · {m.where}
                    </p>
                  </div>
                  <Badge tone={isIn ? 'pine' : 'neutral'}>{isIn ? 'You are in' : `${m.spotsLeft} spots`}</Badge>
                </div>
                <p className="mt-3 flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  {m.safetyNote}
                </p>
                <div className="flex-1" />
                <div className="mt-4">
                  {isIn ? (
                    <Button size="sm" variant="ghost" onClick={() => leave(m.id)}>
                      Leave this plan
                    </Button>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => join(m.id)}>
                      Join
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          )
        })}
      </ul>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <SectionHeader title="Eating alone, made easy" icon={<Coffee size={18} />} />
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li>Cafes with long shared tables are marked on your day plan.</li>
            <li>Go a little early and ask for a seat at the counter. Solo diners are rarely turned away then.</li>
            <li>The communal dinner above is for exactly this.</li>
          </ul>
        </Card>

        <Card className="p-5" >
          <SectionHeader
            title="Bring a friend along"
            subtitle="Invite someone and this becomes a group trip. You stay its admin."
            icon={kind === 'solo' ? <UserPlus size={18} /> : <Users size={18} />}
          />
          {kind === 'group' ? (
            <p className="mb-3 flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
              <CircleCheck size={16} className="mt-0.5 shrink-0" />
              This is now a group trip with {invited.join(', ')}. Your plan, money and check-ins stay as they were, and
              splitting costs switches on.
            </p>
          ) : null}
          <form onSubmit={submit} className="flex items-end gap-2">
            <Field label="Friend's name" className="flex-1">
              {(id) => <TextInput id={id} value={friend} onChange={(e) => setFriend(e.target.value)} placeholder="Ankit" />}
            </Field>
            <Button type="submit" variant="primary" icon={<HeartHandshake size={16} />} disabled={!friend.trim()}>
              Invite
            </Button>
          </form>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Demo only: no invite is sent.</p>
        </Card>
      </div>
    </div>
  )
}
