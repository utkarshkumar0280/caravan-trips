# ADR-0024: Friends join a trip with a link

- Status: Utkarsh chose the link on Dec 23 2026 (over a code or a phone
  number). The details below are Proposed, for his OK in this PR. Built.
- Code: `backend/src/caravan/services/joining.py`,
  `backend/src/caravan/api/joining.py`,
  `frontend/apps/web/src/pages/public/JoinTrip.tsx`,
  `frontend/apps/web/src/components/trip/InviteLinkCard.tsx`
- Related: ADR-0020 (roles), ADR-0021 (solo is a group of one), ADR-0022
  (sign-in by emailed link)

## Context
An admin wants four friends in a trip. They already talk on WhatsApp, so
whatever we build should be one message there.

## Decision
Simply put: **a trip has one invite link. Whoever has it can join as crew.**

1. **One link per trip**, `/join/<code>`. Only admins see it, because only
   admins add people (ADR-0020). A group trip has one from the start. A solo
   trip gets one when its owner asks for it.
2. **Knowing the link is the invitation.** The code is 144 random bits, so
   guessing one is hopeless.
3. **It lasts 14 days.** An admin can make a new one, which kills the old one at
   once, or turn it off.
4. **Opening it never joins you.** Chat apps open links by themselves to draw a
   preview. The page shows the trip, then you sign in, then you press **Join
   trip**. Pressing twice is harmless.
5. **Before you sign in you see** the trip's name, place, dates, who invited you
   and how many are in it. After you sign in you also see the names an admin
   already added, and can say "that is me", so the trip stops waiting for you.
6. **You join as crew.** Never as an admin.
7. **Someone who was removed cannot come back through a link.** Only "Add back"
   returns them. Removing someone also stops the current link, because they have
   it and could pass it on.
8. **One answer for every dead link**: "This invite no longer works." It does not
   say whether it was wrong, old, replaced or switched off.

## Why not the others
| Way | Why not |
| --- | --- |
| A short code to type | Easy to read out loud, but short enough to guess, so it needs limits on trying. The link already works by copy and paste. |
| Phone number | Needs SMS, which costs money, and we would hold everyone's number. |
| An email to each friend | You would have to know their emails, and it is one more message nobody reads. |

## Why the code is kept as it is, not as a fingerprint
A sign-in link is stored only as a fingerprint (ADR-0022), because it opens a whole
account. This one is different: an admin must be able to copy the same link again
tomorrow. It opens one trip as crew, it runs out, and it can be stopped. Someone
who stole the database would already have the trip itself.

The code travels in the body of a request to our API, not in its address, so it stays out of
the API's logs.

## What we gave up
- Anyone the link is forwarded to can join. The admin sees them in the crew and can
  remove them. If that is not enough, "an admin approves each person" can be
  added later without changing the link.
