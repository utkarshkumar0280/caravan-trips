import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, Copy, KeyRound } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, EmptyState } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { Field, TextInput } from '../components/ui/Field'
import { formatDateTime, relativeTime } from '../lib/dates'
import {
  loadKeys,
  makeKey,
  switchOffKey,
  useAssistants,
  type AssistantKey,
} from '../store/useAssistants'
import { routes } from '../routes'
import { PublicShell } from './public/PublicShell'

/** Keys that let Claude, Cursor and others read your trips, and never change one (ADR-0014). */
export function Assistants() {
  const { possible, keys, problem } = useAssistants()
  const [secret, setSecret] = useState<string | null>(null)

  useEffect(() => void loadKeys(), [])

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-2xl space-y-6 py-8">
        <Link
          to={routes.trips}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft size={14} /> Your trips
        </Link>
        <div>
          <h1 className="font-display text-3xl font-bold">Assistants</h1>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            Let an assistant that you already use, like Claude Code or Cursor, answer questions
            about your trips. It can read, and never change anything.
          </p>
        </div>

        {problem ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {problem}
          </p>
        ) : null}

        {!possible ? (
          <p>This needs the Caravan server, and this copy of the app runs without one.</p>
        ) : secret ? (
          <NewKey secret={secret} onDone={() => setSecret(null)} />
        ) : (
          <MakeKey onMade={setSecret} />
        )}
        {possible && keys ? <Keys keys={keys} /> : null}
      </div>
    </PublicShell>
  )
}

function MakeKey({ onMade }: { onMade: (secret: string) => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const make = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const secret = await makeKey(name.trim())
    setBusy(false)
    if (secret) onMade(secret)
  }

  return (
    <Card className="p-5">
      <form onSubmit={make} className="space-y-4">
        <Field
          label="Where will the key live?"
          hint="So that you know later which one to switch off."
        >
          {(id) => (
            <TextInput
              id={id}
              value={name}
              maxLength={60}
              placeholder="Claude Code on my laptop"
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          The assistant reads what you can read: plans, bookings, checklists, expenses, comments and
          notes, your friends' too. If a note holds a booking code, it reads that as well. It passes
          them to the company that runs it.
        </p>
        <Button type="submit" variant="primary" disabled={!name.trim() || busy}>
          Make a key
        </Button>
      </form>
    </Card>
  )
}

function NewKey({ secret, onDone }: { secret: string; onDone: () => void }) {
  const address = `${window.location.origin}/api/mcp`
  const claude = `claude mcp add --transport http caravan ${address} --header "Authorization: Bearer ${secret}"`
  const cursor = JSON.stringify(
    { mcpServers: { caravan: { url: address, headers: { Authorization: `Bearer ${secret}` } } } },
    null,
    2,
  )
  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="text-lg font-semibold">Your new key</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Copy it now. We keep only a fingerprint of it, so nobody can show it to you again. It is
          like a password: don't put it in a chat or on GitHub.
        </p>
      </div>
      <Copyable label="Claude Code: run this in a terminal" text={claude} />
      <Copyable label="Cursor: put this in ~/.cursor/mcp.json" text={cursor} />
      <Copyable label={`Anything else that speaks MCP: ${address}, with this key`} text={secret} />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Then ask it something like "Who owes whom on my trip?"
      </p>
      <Button onClick={onDone}>I have copied it</Button>
    </Card>
  )
}

function Copyable({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false) // Not allowed here. The text can still be selected by hand.
    }
  }
  return (
    <div>
      <p className="mb-1 text-sm font-medium">{label}</p>
      <pre className="overflow-x-auto rounded-lg bg-slate-100 p-3 text-xs whitespace-pre-wrap break-all select-all dark:bg-slate-800">
        {text}
      </pre>
      <Button
        size="sm"
        className="mt-1.5"
        icon={copied ? <Check size={13} /> : <Copy size={13} />}
        aria-label={`Copy. ${label}`}
        onClick={copy}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  )
}

function Keys({ keys }: { keys: AssistantKey[] }) {
  const [asking, setAsking] = useState<AssistantKey | null>(null)
  if (keys.length === 0)
    return (
      <EmptyState
        icon={<KeyRound size={24} />}
        title="No keys yet"
        hint="Nobody but you and your friends can read your trips."
      />
    )
  return (
    <section>
      <h2 className="text-lg font-semibold">Your keys</h2>
      <ul className="mt-3 space-y-2">
        {keys.map((key) => (
          <li key={key.id}>
            <Card className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{key.name}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {key.lastUsedAt ? `Last used ${relativeTime(key.lastUsedAt)}` : 'Never used'}.
                  Stops {formatDateTime(key.expiresAt)}.
                </p>
              </div>
              <Button size="sm" variant="danger" onClick={() => setAsking(key)}>
                Switch off
              </Button>
            </Card>
          </li>
        ))}
      </ul>
      {asking ? (
        <ConfirmDialog
          title={`Switch off "${asking.name}"?`}
          question="The assistant that uses it can read nothing from that moment. You can't switch the same key on again, but you can make a new one."
          confirmLabel="Switch it off"
          danger
          onConfirm={() => {
            void switchOffKey(asking.id)
            setAsking(null)
          }}
          onCancel={() => setAsking(null)}
        />
      ) : null}
    </section>
  )
}
