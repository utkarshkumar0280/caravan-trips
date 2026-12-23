# ADR-0020: Trip roles, admin and crew (like a WhatsApp group)

- Status: Accepted by Utkarsh on Dec 18 2026 (merged in PR 5). Built in the
  web app, and in the backend since Dec 23. The two are not connected yet.
- Code: `frontend/apps/web/src/lib/roles.ts` (the rules),
  `frontend/apps/web/src/components/crew/CrewRoles.tsx` (the screen)

## Context
A trip is shared by a group of friends. Someone has to decide who is in the
group, and not everyone should be able to add strangers or hand out power.
Everyone already knows how a WhatsApp group works, so we copy it.

## Decision
Every member of a trip has one role: **admin** or **crew**.

1. **Whoever creates the trip is its first admin.** Everyone else starts as
   crew. The trip stores who created it (`trip.createdBy`).
2. **Only an admin can add people.** A new person always joins as crew.
3. **Only an admin can make a crew member an admin.** A trip can have many
   admins, and a new admin can make more, but crew can never make anyone an
   admin, themselves included.
4. **An admin can do everything the app lets a trip member do** (Utkarsh,
   Dec 18). That includes removing people and taking admin away from another
   admin. "Admin" means admin of this one trip, as a user. It never means a
   maintainer of the whole app.
5. **A trip always keeps at least one admin.**

Crew can still do everything else: edit the plan, add expenses, tick
checklists and comment. Roles are only about who is in the group.

### Edge cases and what we chose
These follow from rule 4 and 5. They are proposals for Utkarsh's OK.

| Situation | What happens | Why |
| --- | --- | --- |
| The last admin tries to step down | Not allowed. The screen says "make someone else an admin first". | Rule 5. WhatsApp picks a new admin by itself, but a quiet surprise admin is worse than one clear message. |
| An admin removes another admin | Allowed. | WhatsApp allows it, and rule 4 says admins can do it all. The admin doing it stays, so the trip still has one. |
| An admin removes themselves | Not offered on this screen. | That is "leave the trip", which needs its own rules (see below). |
| The creator loses admin | Allowed, like anyone else. | WhatsApp does the same. The creator is only the first admin. |
| A removed person had expenses or owes money | Their expenses and balances stay, and they can still be settled with. New expenses no longer include them by default. | Money must always add up. Deleting their share would change everyone else's balance. |
| A removed person is signed in | They are signed out and cannot pick themselves on the demo sign-in. | They are no longer in the trip. |
| An admin changes their mind | "Add back" returns the person as crew. Their old money history is still there. | Removing is not deleting. |
| A pending invite | An admin can cancel it. | Same as removing someone who never joined. |
| Two admins act at once | In the web app everything is on one device, so this cannot happen yet. The backend must check rule 5 inside the same database write. | Otherwise two admins could each take admin from the other and leave none. |

On screen (the Crew page, "Members and admins"):
- Admins see an "Add someone" box, and next to each person the buttons that
  apply: "Make admin" for crew, "Remove admin" for other admins, "Step down"
  for themselves when another admin exists, and "Remove" for everyone but
  themselves. Each one asks "are you sure?" first. Removed people show under
  "Removed from the trip" with "Add back". Invites have "Cancel invite".
- Crew see the same list with Admin and Crew badges, no buttons, and a line
  that says which admins to ask.

In the web app, "adding" someone makes an invite ("has not joined yet").
They become a real member, with a place in the money split, once onboarding
lets them sign up and join.

## Not decided yet (questions for Utkarsh)
- Leaving a trip: can crew leave by themselves, and what if the last admin
  wants to leave? Our suggestion: the last admin must pick a new admin first.
- How does someone join: a link, a code, or a phone number?

Answered on Dec 18: admins can remove people and take admin away (rule 4),
and the creator can lose admin like anyone else.

## The backend (built on Dec 23 2026, step 4 of the build plan)
Code: `caravan/domain/roles.py` (the rules), `caravan/services/trips.py`,
`caravan/api/crew.py`.

| Address | What it does |
| --- | --- |
| `GET /api/trips`, `POST /api/trips` | Your trips; start one and become its admin |
| `POST /api/trips/{id}/invites`, `DELETE .../invites/{inviteId}` | Ask someone along, or cancel it |
| `PUT` and `DELETE /api/trips/{id}/members/{memberId}/admin` | Make admin, take admin away, step down |
| `DELETE /api/trips/{id}/members/{memberId}` | Remove someone |
| `POST /api/trips/{id}/members/{memberId}/add-back` | Bring them back, as crew |

- **The same rules on both sides.** `test-vectors/roles.json` holds examples
  with the right answers, and both the Python and the TypeScript tests must
  match them.
- **Two admins pressing at once.** Think of one notebook with a page number on
  it. You read page 7, decide, and write "changes page 7". If someone turned the
  page meanwhile, your change is refused, you read page 8, and every rule is
  checked again. So two admins can never take admin from each other at the same
  moment and leave nobody in charge.
- **A removed person cannot be made an admin** until they are added back.
  Otherwise the last real admin could step down and leave only someone who is
  gone.
- **Joining is not built.** An invite is only a name until Utkarsh picks how
  people join (step 6).

## Update, Dec 21 2026 (Utkarsh's own build, in this repository since Dec 23)
- Every "are you sure?" on the Crew page now uses the shared `ConfirmDialog`:
  a real dialog that traps focus, cancels on Escape and gives focus back to
  the button that opened it. It replaced an inline panel that had neither,
  which DESIGN.md section 10 rule 9 requires.
- Creating a group trip (`/trips/new`, ADR-0023) follows rules 1 and 2: the
  creator is admin, and everyone added there joins as crew.
- "Copy invite link" exists, but the page that accepts an invite
  (`/join/:code`) does not, because how someone joins is still open (above).

## Consequences
- The rules are a handful of small functions with tests, so they are easy to read and
  easy to port.
- Hiding buttons in the web app is only a convenience. Real protection comes
  when the backend checks roles.
