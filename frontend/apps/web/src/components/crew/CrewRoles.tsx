import { useState, type FormEvent } from 'react'
import { Shield, UserPlus } from 'lucide-react'
import { trip, useTripStore } from '../../store/useTripStore'
import { getTraveller, useSignedInId } from '../../store/selectors'
import { canAddMembers, canMakeAdmin, roleOf } from '../../lib/roles'
import { relativeTime } from '../../lib/dates'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Card, SectionHeader } from '../ui/Card'
import { TextInput } from '../ui/Field'
import { RoleBadge } from '../RoleBadge'

/**
 * Who is in the crew and who manages it (ADR-0020), WhatsApp style:
 * admins see "Add someone" and "Make admin". Crew see the list and a note
 * saying who to ask. The rules themselves live in lib/roles.ts.
 */
export function CrewRoles() {
  const me = useSignedInId()
  const roles = useTripStore((s) => s.roles)
  const invites = useTripStore((s) => s.invites)
  const iAmAdmin = canAddMembers(roles, me)
  const admins = trip.travellers.filter((t) => roleOf(roles, t.id) === 'admin')

  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Shield size={18} />}
        title="Members and admins"
        subtitle={
          iAmAdmin
            ? 'You are an admin. You can add people and make crew members admins.'
            : `Only admins can add people or make admins. Ask ${admins.map((a) => a.shortName).join(' or ')}.`
        }
      />

      <ul className="divide-y divide-alpine-100 dark:divide-slate-800">
        {trip.travellers.map((traveller) => (
          <MemberRow key={traveller.id} travellerId={traveller.id} />
        ))}
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-3 py-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-slate-300 text-xs font-semibold text-slate-500 dark:border-slate-600">
              {invite.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{invite.name}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Added by {getTraveller(invite.invitedBy).shortName} {relativeTime(invite.invitedAt)} ·
                has not joined yet
              </span>
            </span>
            <RoleBadge role="crew" />
          </li>
        ))}
      </ul>

      {iAmAdmin ? <AddMemberForm /> : null}
    </Card>
  )
}

function MemberRow({ travellerId }: { travellerId: string }) {
  const me = useSignedInId()
  const roles = useTripStore((s) => s.roles)
  const promoteToAdmin = useTripStore((s) => s.promoteToAdmin)
  const [confirming, setConfirming] = useState(false)
  const traveller = getTraveller(travellerId)
  const isCreator = travellerId === trip.trip.createdBy

  return (
    <li className="py-2.5">
      <div className="flex items-center gap-3">
        <Avatar travellerId={travellerId} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {traveller.name}
            {travellerId === me ? <span className="text-slate-400"> (you)</span> : null}
          </span>
          {isCreator ? (
            <span className="block text-xs text-slate-500 dark:text-slate-400">Created the trip</span>
          ) : null}
        </span>
        <RoleBadge role={roleOf(roles, travellerId)} />
        {canMakeAdmin(roles, me, travellerId) && !confirming ? (
          <Button size="sm" onClick={() => setConfirming(true)}>
            Make admin
          </Button>
        ) : null}
      </div>
      {confirming ? (
        <div className="mt-2 ml-11 rounded-lg bg-alpine-50 p-3 text-sm dark:bg-slate-800">
          <p>
            Make {traveller.shortName} an admin? They will be able to add people and make other admins.
          </p>
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                promoteToAdmin(travellerId)
                setConfirming(false)
              }}
            >
              Yes, make admin
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

function AddMemberForm() {
  const addMember = useTripStore((s) => s.addMember)
  const [name, setName] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (addMember(name)) setName('')
  }

  return (
    <form
      onSubmit={submit}
      className="mt-4 flex flex-wrap items-end gap-2 border-t border-alpine-100 pt-4 dark:border-slate-800"
    >
      <label className="min-w-48 flex-1">
        <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
          Add someone (they join as crew)
        </span>
        <TextInput
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Their name"
        />
      </label>
      <Button type="submit" variant="primary" icon={<UserPlus size={15} />} disabled={!name.trim()}>
        Add
      </Button>
    </form>
  )
}
