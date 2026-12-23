import { useState } from 'react'
import { Copy, Link2, Share2 } from 'lucide-react'
import { formatShortDate } from '../../lib/dates'
import { routes } from '../../routes'
import type { SavedTrip } from '../../store/useTripsStore'
import { Button } from '../ui/Button'
import { Card, SectionHeader } from '../ui/Card'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { TextInput } from '../ui/Field'
import { useTripChange } from './useTripChange'

function addressOf(code: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  return `${window.location.origin}${base}${routes.join(code)}`
}

/** The one link that lets friends in (ADR-0024). Only admins ever see it. */
export function InviteLinkCard({ trip }: { trip: SavedTrip }) {
  const { change, busy, problem } = useTripChange()
  const [copied, setCopied] = useState(false)
  const [replacing, setReplacing] = useState(false)
  const link =
    trip.joinLink && Date.parse(trip.joinLink.expiresAt) > Date.now() ? trip.joinLink : null
  const url = link ? addressOf(link.code) : ''

  const newLink = () => {
    setCopied(false)
    setReplacing(false)
    void change((server) => server.newJoinLink(trip.id))
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false) // The link is on screen, so it can still be copied by hand.
    }
  }
  const share = () =>
    // Closing the share sheet without picking anyone also counts as an error.
    navigator
      .share({ title: trip.name, text: `Join ${trip.name} on Caravan Trips`, url })
      .catch(() => undefined)

  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Link2 size={18} />}
        title={trip.kind === 'solo' ? 'Bring a friend along' : 'Invite with a link'}
        subtitle={
          trip.kind === 'solo'
            ? 'When a friend joins, this becomes a group trip. Your budget and safety contacts stay private.'
            : 'Send it to your friends. Whoever opens it can join as crew.'
        }
      />
      {link ? (
        <>
          <TextInput
            readOnly
            value={url}
            aria-label="Invite link"
            onFocus={(event) => event.target.select()}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={copy} icon={<Copy size={14} />}>
              {copied ? 'Link copied' : 'Copy link'}
            </Button>
            {typeof navigator.share === 'function' ? (
              <Button size="sm" onClick={share} icon={<Share2 size={14} />}>
                Share
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setReplacing(true)}>
              Make a new link
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void change((server) => server.stopJoinLink(trip.id))}
            >
              Turn it off
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Works until {formatShortDate(link.expiresAt)}.
          </p>
        </>
      ) : (
        <Button variant="primary" size="sm" disabled={busy} onClick={newLink}>
          Make an invite link
        </Button>
      )}
      {problem ? (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {problem}
        </p>
      ) : null}
      {replacing ? (
        <ConfirmDialog
          title="Make a new link?"
          question="The old one stops working at once. Friends who have it but have not joined yet will need the new one."
          confirmLabel="Yes, make a new link"
          onConfirm={newLink}
          onCancel={() => setReplacing(false)}
        />
      ) : null}
    </Card>
  )
}
