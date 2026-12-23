import { useState } from 'react'
import { Copy, Eye, EyeOff, ShieldCheck, Trash2, UserPlus } from 'lucide-react'
import type { TrustedContact } from '../../data/soloTrip'
import { isValidEmail } from '../../lib/auth'
import { routes } from '../../routes'
import { Button } from '../ui/Button'
import { Field, TextInput } from '../ui/Field'

/** The people who get an email if you go quiet: add, remove, and choose who sees your plan. */
export function ContactList({
  contacts,
  onChange,
  busy,
}: {
  contacts: TrustedContact[]
  onChange: (contacts: TrustedContact[]) => void
  busy?: boolean
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const typed = email.trim().toLowerCase()
  const twice = contacts.some((c) => c.email === typed)
  const canAdd = name.trim() !== '' && isValidEmail(email) && !twice && !busy

  const add = () => {
    if (!canAdd) return
    onChange([
      ...contacts,
      { id: typed, name: name.trim(), relation: '', email: typed, seesPlan: true },
    ])
    setName('')
    setEmail('')
  }

  return (
    <div>
      {contacts.length ? (
        <ul className="mb-3 divide-y divide-alpine-100 dark:divide-slate-800">
          {contacts.map((contact) => (
            <li key={contact.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{contact.name}</span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                  {contact.alertsGoTo ?? contact.email}
                </span>
                {contact.code ? <SaidYes contact={contact} /> : null}
              </span>
              <Button
                size="sm"
                variant={contact.seesPlan ? 'secondary' : 'ghost'}
                icon={contact.seesPlan ? <Eye size={14} /> : <EyeOff size={14} />}
                aria-pressed={contact.seesPlan}
                aria-label={`${contact.name} can see my plan`}
                disabled={busy}
                onClick={() =>
                  onChange(
                    contacts.map((c) =>
                      c.id === contact.id ? { ...c, seesPlan: !c.seesPlan } : c,
                    ),
                  )
                }
              >
                {contact.seesPlan ? 'Sees my plan' : 'Alerts only'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove ${contact.name}`}
                disabled={busy}
                onClick={() => onChange(contacts.filter((c) => c.id !== contact.id))}
                icon={<Trash2 size={14} />}
              />
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <Field label="Their name" className="min-w-36 flex-1">
          {(id) => (
            <TextInput
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="Mum"
            />
          )}
        </Field>
        <Field
          label="Their email"
          className="min-w-48 flex-1"
          error={twice ? 'They are on your list already.' : null}
        >
          {(id) => (
            <TextInput
              id={id}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mum@example.com"
            />
          )}
        </Field>
        <Button onClick={add} disabled={!canAdd} icon={<UserPlus size={15} />}>
          Add
        </Button>
      </div>
    </div>
  )
}

/** Nobody gets an alarm they didn't agree to. So until they say yes, you send them their link. */
function SaidYes({ contact }: { contact: TrustedContact }) {
  const [copied, setCopied] = useState(false)
  if (contact.alertsGoTo)
    return (
      <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
        <ShieldCheck size={12} />
        Said yes, and gets alerts
      </span>
    )
  const url = window.location.origin + routes.safetyLink(contact.code ?? '')
  const copy = () =>
    navigator.clipboard
      .writeText(
        `Will you be my safety contact while I travel? If I miss a check-in, you get an email. Say yes here: ${url}`,
      )
      .then(
        () => setCopied(true),
        () => setCopied(false),
      )
  return (
    <span className="mt-1 block space-y-1">
      <span className="block text-xs text-amber-800 dark:text-amber-300">
        Has not said yes yet, so gets no alerts. Send them this link.
      </span>
      <TextInput
        readOnly
        value={url}
        aria-label={`Link for ${contact.name}`}
        onFocus={(e) => e.target.select()}
        className="text-xs"
      />
      <Button size="sm" icon={<Copy size={13} />} onClick={() => void copy()}>
        {copied ? 'Copied' : `Copy a message for ${contact.name}`}
      </Button>
    </span>
  )
}
