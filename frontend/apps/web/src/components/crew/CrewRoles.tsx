import { trip, useTripStore } from '../../store/useTripStore'
import { getTraveller, useSignedInId } from '../../store/selectors'
import { relativeTime } from '../../lib/dates'
import { CrewPanel } from './CrewPanel'

/** The crew of the demo trip, which lives on this device. */
export function CrewRoles() {
  const me = useSignedInId()
  const s = useTripStore()

  return (
    <CrewPanel
      me={me}
      creatorId={trip.trip.createdBy}
      people={trip.travellers}
      roles={s.roles}
      removed={s.removed}
      invites={s.invites.map((invite) => ({
        id: invite.id,
        name: invite.name,
        note: `Added by ${getTraveller(invite.invitedBy).shortName} ${relativeTime(invite.invitedAt)}`,
      }))}
      onAdd={s.addMember}
      onCancelInvite={s.cancelInvite}
      onMakeAdmin={s.promoteToAdmin}
      onRemoveAdmin={s.demoteAdmin}
      onRemove={s.removeMember}
      onAddBack={s.addBackMember}
    />
  )
}
