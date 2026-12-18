# ADR-0020: Trip roles, admin and crew (like a WhatsApp group)

- Status: Proposed by Utkarsh on Dec 18 2026. Built in the web app, not yet in
  the backend.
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

Crew can still do everything else: edit the plan, add expenses, tick
checklists and comment. Roles are only about who is in the group.

On screen (the Crew page, "Members and admins"):
- Admins see an "Add someone" box and a "Make admin" button next to each crew
  member. Making someone an admin asks "are you sure?" first.
- Crew see the same list with Admin and Crew badges, no buttons, and a line
  that says which admins to ask.

In the web app, "adding" someone makes an invite ("has not joined yet").
They become a real member, with a place in the money split, once onboarding
lets them sign up and join.

## Not decided yet (questions for Utkarsh)
- Can an admin take admin away from another admin, or remove a member?
  WhatsApp says yes to both. We left both out for now.
- What happens if the last admin leaves? WhatsApp picks a new admin itself.
- Can the trip's creator ever lose admin?
- How does someone join: a link, a code, or a phone number?

## The backend today
The Python backend has no roles yet. A trip's members are only `{id, name}`
(`caravan.persistence.documents.MemberDocument`), and the API has no sign-in,
so it cannot tell who is asking. Adding roles there is not a small change, so
this ADR does not change the backend. The proposal, for after onboarding
brings real sign-in:

- Store `createdBy` on the trip and `role: "admin" | "crew"` on each member
  (a numbered migration sets the creator to admin and everyone else to crew).
- Copy `roles.ts` into `caravan.domain.roles` as plain functions, with the
  same tests, so the web app and the server can never disagree.
- `POST /api/trips/{id}/members` and `POST /api/trips/{id}/members/{memberId}/admin`
  check the caller is an admin and answer 403 if not. The web app hides the
  buttons, but only the server can really enforce the rule.

## Consequences
- The rules are three small functions with tests, so they are easy to read and
  easy to port.
- Hiding buttons in the web app is only a convenience. Real protection comes
  when the backend checks roles.
