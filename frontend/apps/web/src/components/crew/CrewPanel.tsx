import { useState, type FormEvent } from 'react'
import { Shield, UserPlus } from 'lucide-react'
import {
  adminCount,
  canAddBack,
  canAddMembers,
  canMakeAdmin,
  canRemoveAdmin,
  canRemoveMember,
  roleOf,
  type Roles,
} from '../../lib/roles'
import { PersonAvatar, type Person } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Card, SectionHeader } from '../ui/Card'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { TextInput } from '../ui/Field'
import { RoleBadge } from '../RoleBadge'

/**
 * Who is in the crew and who manages it (ADR-0020), WhatsApp style.
 * Admins can do everything a trip member can do here: add people, make or
 * unmake admins, remove people, add them back and cancel invites. Crew see
 * the list and a note saying who to ask. The rules live in lib/roles.ts.
 *
 * It only draws what it is given, so the demo trip and your real trips share it.
 */
export interface CrewPanelProps {
  me: string
  creatorId: string
  people: Person[]
  roles: Roles
  removed: readonly string[]
  /** `note` says who added them and when. */
  invites: { id: string; name: string; note: string }[]
  /** True while a change is on its way, so nobody presses twice. */
  busy?: boolean
  onAdd: (name: string) => void
  onCancelInvite: (inviteId: string) => void
  onMakeAdmin: (id: string) => void
  onRemoveAdmin: (id: string) => void
  onRemove: (id: string) => void
  onAddBack: (id: string) => void
}

export function CrewPanel(props: CrewPanelProps) {
  const { me, people, roles, removed, invites, busy, onAddBack } = props
  const iAmAdmin = canAddMembers(roles, me)
  const members = people.filter((p) => !removed.includes(p.id))
  const gone = people.filter((p) => removed.includes(p.id))
  const admins = members.filter((p) => roleOf(roles, p.id) === 'admin')

  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Shield size={18} />}
        title="Members and admins"
        subtitle={
          iAmAdmin
            ? 'You are an admin. You can add and remove people, and choose who else is an admin.'
            : `Only admins can add or remove people or change who is an admin. Ask ${admins.map((a) => a.shortName).join(' or ')}.`
        }
      />

      <ul className="divide-y divide-alpine-100 dark:divide-slate-800">
        {members.map((person) => (
          <MemberRow key={person.id} person={person} {...props} />
        ))}
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-3 py-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-slate-300 text-xs font-semibold text-slate-500 dark:border-slate-600">
              {invite.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{invite.name}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                {invite.note} · has not joined yet
              </span>
            </span>
            <RoleBadge role="crew" />
            {iAmAdmin ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => props.onCancelInvite(invite.id)}
              >
                Cancel invite
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {iAmAdmin && adminCount(roles) === 1 && members.length > 1 ? (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          You are the only admin. A trip always keeps one, so make someone else an admin before you
          step down.
        </p>
      ) : null}

      {gone.length ? (
        <div className="mt-4 border-t border-alpine-100 pt-3 dark:border-slate-800">
          <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Removed from the trip
          </p>
          <ul className="mt-1">
            {gone.map((person) => (
              <li key={person.id} className="flex items-center gap-3 py-2 opacity-70">
                <PersonAvatar person={person} />
                <span className="min-w-0 flex-1 truncate text-sm">{person.name}</span>
                {canAddBack(roles, removed, me, person.id) ? (
                  <Button size="sm" disabled={busy} onClick={() => onAddBack(person.id)}>
                    Add back
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {iAmAdmin ? <AddMemberForm busy={busy} onAdd={props.onAdd} /> : null}
    </Card>
  )
}

type Pending = 'promote' | 'demote' | 'remove' | null

function MemberRow({
  person,
  me,
  creatorId,
  roles,
  removed,
  busy,
  onMakeAdmin,
  onRemoveAdmin,
  onRemove,
}: CrewPanelProps & { person: Person }) {
  const [pending, setPending] = useState<Pending>(null)
  const isMe = person.id === me
  const name = person.shortName

  const asked: Record<
    Exclude<Pending, null>,
    { title: string; question: string; confirmLabel: string }
  > = {
    promote: {
      title: `Make ${name} an admin?`,
      question: `They will be able to do everything an admin can, including removing people.`,
      confirmLabel: 'Yes, make admin',
    },
    demote: {
      title: isMe ? 'Step down as admin?' : `Take admin away from ${name}?`,
      question: isMe ? 'You stay in the trip as crew.' : `${name} stays in the trip as crew.`,
      confirmLabel: isMe ? 'Yes, step down' : 'Yes, take admin away',
    },
    remove: {
      title: `Remove ${name} from the trip?`,
      question: `They can no longer sign in to it. Their expenses and balances stay, so the money still adds up.`,
      confirmLabel: 'Yes, remove',
    },
  }
  const run = (action: Exclude<Pending, null>) => {
    if (action === 'promote') onMakeAdmin(person.id)
    if (action === 'demote') onRemoveAdmin(person.id)
    if (action === 'remove') onRemove(person.id)
    setPending(null)
  }

  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <PersonAvatar person={person} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {person.name}
            {isMe ? <span className="text-slate-400"> (you)</span> : null}
          </span>
          {person.id === creatorId ? (
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Created the trip
            </span>
          ) : null}
        </span>
        <RoleBadge role={roleOf(roles, person.id)} />
        <span className="flex gap-1.5">
          {canMakeAdmin(roles, me, person.id) ? (
            <Button size="sm" disabled={busy} onClick={() => setPending('promote')}>
              Make admin
            </Button>
          ) : null}
          {canRemoveAdmin(roles, me, person.id) ? (
            <Button size="sm" disabled={busy} onClick={() => setPending('demote')}>
              {isMe ? 'Step down' : 'Remove admin'}
            </Button>
          ) : null}
          {canRemoveMember(roles, removed, me, person.id) ? (
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setPending('remove')}>
              Remove
            </Button>
          ) : null}
        </span>
      </div>
      {pending ? (
        <ConfirmDialog
          title={asked[pending].title}
          question={asked[pending].question}
          confirmLabel={asked[pending].confirmLabel}
          danger={pending === 'remove'}
          onConfirm={() => run(pending)}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </li>
  )
}

function AddMemberForm({ busy, onAdd }: { busy?: boolean; onAdd: (name: string) => void }) {
  const [name, setName] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || busy) return
    onAdd(name.trim())
    setName('')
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
          maxLength={80}
          placeholder="Their name"
        />
      </label>
      <Button
        type="submit"
        variant="primary"
        icon={<UserPlus size={15} />}
        disabled={!name.trim() || busy}
      >
        Add
      </Button>
    </form>
  )
}
