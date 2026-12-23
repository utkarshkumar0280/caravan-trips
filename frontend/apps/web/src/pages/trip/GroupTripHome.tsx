import { HandCoins, MessageCircle } from 'lucide-react'
import { TripComments } from '../../components/CommentBook'
import { CommentThread } from '../../components/CommentThread'
import { CrewPanel } from '../../components/crew/CrewPanel'
import { InviteLinkCard } from '../../components/trip/InviteLinkCard'
import { useTripChange } from '../../components/trip/useTripChange'
import { personFrom } from '../../components/ui/Avatar'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import { formatMoney } from '../../lib/money'
import { isTripAdmin, stillToAgree, type SavedTrip } from '../../store/useTripsStore'
import { useTripItems } from '../../store/useTripData'
import { routes } from '../../routes'
import { TripShell } from './TripShell'

/**
 * The home of a group trip you made or joined: what you agree about money, who is
 * coming, and the crew wall.
 */
export function GroupTripHome({ trip }: { trip: SavedTrip }) {
  return (
    <TripShell trip={trip} home>
      <AgreementCard trip={trip} />
      {trip.members ? (
        <>
          {isTripAdmin(trip) ? <InviteLinkCard trip={trip} /> : null}
          <TripCrew trip={trip} />
          <Wall trip={trip} />
        </>
      ) : (
        <Card className="p-5">
          <SectionHeader
            title="Your crew"
            subtitle="This trip lives on this device only, so friends cannot join it."
          />
        </Card>
      )}
    </TripShell>
  )
}

/** Talk that belongs to no day and no booking. */
function Wall({ trip }: { trip: SavedTrip }) {
  const { comments, known } = useTripItems(trip.id)
  if (!known) return null
  return (
    <Card className="p-5">
      <SectionHeader
        icon={<MessageCircle size={18} />}
        title="Crew wall"
        subtitle="Anything about the trip. Everyone in it can read this."
      />
      <TripComments trip={trip} comments={comments}>
        <CommentThread targetType="general" targetId="" placeholder="Say something to the crew" />
      </TripComments>
    </Card>
  )
}

function AgreementCard({ trip }: { trip: SavedTrip }) {
  const { agreement } = trip
  const waiting = stillToAgree(trip)
  const youHaveNot = agreement && trip.you && !agreement.agreedBy[trip.you]
  const link = (label: string, primary = false) => (
    <ButtonLink
      to={routes.agreement(trip.id)}
      size="sm"
      variant={primary ? 'primary' : 'secondary'}
    >
      {label}
    </ButtonLink>
  )

  if (!agreement)
    return (
      <Card className="p-5">
        <SectionHeader
          icon={<HandCoins size={18} />}
          title="Agree on money before you book"
          subtitle="How costs are split, and what happens if someone drops out."
          action={link(isTripAdmin(trip) ? 'Set up the agreement' : 'Take a look', true)}
        />
      </Card>
    )
  return (
    <Card className="p-5">
      <SectionHeader
        icon={<HandCoins size={18} />}
        title="Money agreement"
        subtitle={
          agreement.perPersonEstimate
            ? `About ${formatMoney(agreement.perPersonEstimate)} each.`
            : undefined
        }
        action={youHaveNot ? link('Read and agree', true) : link('Read it')}
      />
      {youHaveNot ? (
        <Badge tone="amber">You have not agreed yet</Badge>
      ) : waiting > 0 ? (
        <Badge tone="amber">{waiting} still to agree</Badge>
      ) : (
        <Badge tone="pine">Everyone agreed</Badge>
      )}
    </Card>
  )
}

function TripCrew({ trip }: { trip: SavedTrip }) {
  const { change, busy, problem } = useTripChange()
  const members = trip.members ?? []
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? 'an admin'

  return (
    <>
      <CrewPanel
        me={trip.you ?? ''}
        creatorId={trip.createdBy ?? ''}
        people={members.map(personFrom)}
        roles={Object.fromEntries(members.map((m) => [m.id, m.role]))}
        removed={members.filter((m) => m.removed).map((m) => m.id)}
        invites={(trip.invites ?? []).map((i) => ({
          id: i.id,
          name: i.name,
          note: `Added by ${nameOf(i.invitedBy)}`,
        }))}
        busy={busy}
        onAdd={(name) => void change((s) => s.invite(trip.id, name))}
        onCancelInvite={(id) => void change((s) => s.cancelInvite(trip.id, id))}
        onMakeAdmin={(id) => void change((s) => s.makeAdmin(trip.id, id))}
        onRemoveAdmin={(id) => void change((s) => s.removeAdmin(trip.id, id))}
        onRemove={(id) => void change((s) => s.removeMember(trip.id, id))}
        onAddBack={(id) => void change((s) => s.addBack(trip.id, id))}
      />
      {problem ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {problem}
        </p>
      ) : null}
    </>
  )
}
