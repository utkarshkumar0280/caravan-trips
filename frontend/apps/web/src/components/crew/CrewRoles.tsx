import { useState, type FormEvent } from "react";
import { Shield, UserPlus } from "lucide-react";
import { trip, useTripStore } from "../../store/useTripStore";
import { getTraveller, useSignedInId } from "../../store/selectors";
import {
  adminCount,
  canAddBack,
  canAddMembers,
  canMakeAdmin,
  canRemoveAdmin,
  canRemoveMember,
  roleOf,
} from "../../lib/roles";
import { relativeTime } from "../../lib/dates";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Card, SectionHeader } from "../ui/Card";
import { TextInput } from "../ui/Field";
import { RoleBadge } from "../RoleBadge";

/**
 * Who is in the crew and who manages it (ADR-0020), WhatsApp style.
 * Admins can do everything a trip member can do here: add people, make or
 * unmake admins, remove people, add them back and cancel invites. Crew see
 * the list and a note saying who to ask. The rules live in lib/roles.ts.
 */
export function CrewRoles() {
  const me = useSignedInId();
  const roles = useTripStore((s) => s.roles);
  const invites = useTripStore((s) => s.invites);
  const removed = useTripStore((s) => s.removed);
  const cancelInvite = useTripStore((s) => s.cancelInvite);
  const iAmAdmin = canAddMembers(roles, me);
  const members = trip.travellers.filter((t) => !removed.includes(t.id));
  const gone = trip.travellers.filter((t) => removed.includes(t.id));
  const admins = members.filter((t) => roleOf(roles, t.id) === "admin");

  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Shield size={18} />}
        title="Members and admins"
        subtitle={
          iAmAdmin
            ? "You are an admin. You can add and remove people, and choose who else is an admin."
            : `Only admins can add or remove people or change who is an admin. Ask ${admins.map((a) => a.shortName).join(" or ")}.`
        }
      />

      <ul className="divide-y divide-alpine-100 dark:divide-slate-800">
        {members.map((traveller) => (
          <MemberRow key={traveller.id} travellerId={traveller.id} />
        ))}
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-3 py-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-slate-300 text-xs font-semibold text-slate-500 dark:border-slate-600">
              {invite.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {invite.name}
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Added by {getTraveller(invite.invitedBy).shortName}{" "}
                {relativeTime(invite.invitedAt)} · has not joined yet
              </span>
            </span>
            <RoleBadge role="crew" />
            {iAmAdmin ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => cancelInvite(invite.id)}
              >
                Cancel invite
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {iAmAdmin && adminCount(roles) === 1 && roleOf(roles, me) === "admin" ? (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          You are the only admin. A trip always keeps one, so make someone else
          an admin before you step down.
        </p>
      ) : null}

      {gone.length ? (
        <div className="mt-4 border-t border-alpine-100 pt-3 dark:border-slate-800">
          <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Removed from the trip
          </p>
          <ul className="mt-1">
            {gone.map((traveller) => (
              <RemovedRow key={traveller.id} travellerId={traveller.id} />
            ))}
          </ul>
        </div>
      ) : null}

      {iAmAdmin ? <AddMemberForm /> : null}
    </Card>
  );
}

type Pending = "promote" | "demote" | "remove" | null;

function MemberRow({ travellerId }: { travellerId: string }) {
  const me = useSignedInId();
  const roles = useTripStore((s) => s.roles);
  const removed = useTripStore((s) => s.removed);
  const promoteToAdmin = useTripStore((s) => s.promoteToAdmin);
  const demoteAdmin = useTripStore((s) => s.demoteAdmin);
  const removeMember = useTripStore((s) => s.removeMember);
  const [pending, setPending] = useState<Pending>(null);
  const traveller = getTraveller(travellerId);
  const isCreator = travellerId === trip.trip.createdBy;
  const isMe = travellerId === me;
  const name = traveller.shortName;

  const question: Record<Exclude<Pending, null>, string> = {
    promote: `Make ${name} an admin? They will be able to do everything an admin can, including removing people.`,
    demote: isMe
      ? "Step down as admin? You stay in the trip as crew."
      : `Take admin away from ${name}? They stay in the trip as crew.`,
    remove: `Remove ${name} from the trip? They can no longer sign in to it. Their expenses and balances stay, so the money still adds up.`,
  };
  const confirmLabel: Record<Exclude<Pending, null>, string> = {
    promote: "Yes, make admin",
    demote: isMe ? "Yes, step down" : "Yes, take admin away",
    remove: "Yes, remove",
  };
  const run = (action: Exclude<Pending, null>) => {
    if (action === "promote") promoteToAdmin(travellerId);
    if (action === "demote") demoteAdmin(travellerId);
    if (action === "remove") removeMember(travellerId);
    setPending(null);
  };

  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar travellerId={travellerId} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {traveller.name}
            {isMe ? <span className="text-slate-400"> (you)</span> : null}
          </span>
          {isCreator ? (
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Created the trip
            </span>
          ) : null}
        </span>
        <RoleBadge role={roleOf(roles, travellerId)} />
        {pending === null ? (
          <span className="flex gap-1.5">
            {canMakeAdmin(roles, me, travellerId) ? (
              <Button size="sm" onClick={() => setPending("promote")}>
                Make admin
              </Button>
            ) : null}
            {canRemoveAdmin(roles, me, travellerId) ? (
              <Button size="sm" onClick={() => setPending("demote")}>
                {isMe ? "Step down" : "Remove admin"}
              </Button>
            ) : null}
            {canRemoveMember(roles, removed, me, travellerId) ? (
              <Button
                size="sm"
                variant="danger"
                onClick={() => setPending("remove")}
              >
                Remove
              </Button>
            ) : null}
          </span>
        ) : null}
      </div>
      {pending ? (
        <div className="mt-2 ml-11 rounded-lg bg-alpine-50 p-3 text-sm dark:bg-slate-800">
          <p>{question[pending]}</p>
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              variant={pending === "remove" ? "danger" : "primary"}
              onClick={() => run(pending)}
            >
              {confirmLabel[pending]}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function RemovedRow({ travellerId }: { travellerId: string }) {
  const me = useSignedInId();
  const roles = useTripStore((s) => s.roles);
  const removed = useTripStore((s) => s.removed);
  const addBackMember = useTripStore((s) => s.addBackMember);
  const traveller = getTraveller(travellerId);

  return (
    <li className="flex items-center gap-3 py-2 opacity-70">
      <Avatar travellerId={travellerId} size="sm" />
      <span className="min-w-0 flex-1 truncate text-sm">{traveller.name}</span>
      {canAddBack(roles, removed, me, travellerId) ? (
        <Button size="sm" onClick={() => addBackMember(travellerId)}>
          Add back
        </Button>
      ) : null}
    </li>
  );
}

function AddMemberForm() {
  const addMember = useTripStore((s) => s.addMember);
  const [name, setName] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (addMember(name)) setName("");
  };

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
      <Button
        type="submit"
        variant="primary"
        icon={<UserPlus size={15} />}
        disabled={!name.trim()}
      >
        Add
      </Button>
    </form>
  );
}
