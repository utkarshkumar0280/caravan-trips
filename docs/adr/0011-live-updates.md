# ADR-0011: The server rings a bell, and the app looks again

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Changes the plan in the founding architecture: one stream from MongoDB for the
  whole server, not one for each browser.
- Builds on: [ADR-0007](0007-mongodb-for-a-money-app.md) (MongoDB),
  [ADR-0017](0017-one-trip-never-sees-another.md) (one door to a trip),
  [ADR-0025](0025-changes-never-overwrite-each-other.md) (versions and clashes)
- Code: `backend/src/caravan/persistence/changes.py`, `services/live.py`,
  `api/live.py`, `frontend/apps/web/src/lib/liveLine.ts`, `store/useLiveTrip.ts`

## Context
Ankit adds the dinner. Your screen shows it only after you click back into the
window. Two people who sit side by side and plan a trip see two different trips.

## Decision

### Like you are ten
You wait for a parcel. You could walk to the door every minute to look. That is
tiring, and mostly for nothing. Or the postman rings the bell, and then you go and look.
The bell doesn't tell you what is in the parcel. It only says: go and look.

### How the bell rings
1. MongoDB tells our server about every change, at the moment it is saved. This is called
   a **change stream**.
2. Our server knows who has which trip open. It rings for them: "something about the
   plans is different".
3. The app asks for the plans, as it always does.

On a test machine this took about 20 thousandths of a second from saving to ringing.

### The rules
1. **The bell never says what changed.** The app asks for it through the same door,
   with the same checks (ADR-0017). So this second way in can't leak anything, and
   there is only one place where "may you see this?" is decided.
2. **One stream from MongoDB for the whole server.** A free database allows 500
   connections. A stream for each person would use them up. Our server listens once
   and passes it on.
3. **After every break, look at everything.** While the line was down, anything may have
   happened. We don't try to remember what each phone missed. We say "look at
   everything", and that is always right.
4. **A bell that rings ten times is one bell.** Each open screen keeps a small set of
   what to look at, not a queue. A slow phone never makes a long line.
5. **Removed from the trip? The line closes.** When the trip itself changes, the server asks
   again whether you are still in it.
6. **The line is hung up every ten minutes or so**, and the browser calls back. So someone who
   signed out on another device does not stay on it.
7. **Your private things ring only for you.** One exception: when a private expense is
   changed, everybody hears "expenses", because it may have been shared until then and must
   leave their screens. They hear no more than that word.
8. **Nobody looks, nobody listens.** A tab in the background hangs up after 30 seconds.
9. **An open form keeps the version it started with.** The page behind it may change. When
   you save, you still get the question "keep mine or theirs?"

### Why server-sent events
The line goes one way: from the server to you. That is all we need, because your own changes
already have a way (the pile, ADR-0003). **Server-sent events** are a plain web answer that
never ends. The browser can do it by itself, calls back by itself, and it goes
through Cloudflare, nginx and Render like any other page.

## Why not
- **Ask every few seconds (polling).** Simple. But 5 people asking every 3 seconds is
  100 questions a minute, nearly all for nothing, and the free database allows 100
  small jobs a second.
- **WebSockets.** A line that goes both ways. We would have to build the calling back,
  the sign-in check and the proxies' settings ourselves, for a way back that we don't need.
- **Send the change itself down the line.** One request less. But then the rules about who
  may see what exist twice, and one day they differ.
- **A message service like Redis or Kafka.** One more thing to run. MongoDB already knows
  about every change.

## What we gave up
- A change costs one small request for each person who has that trip open.
- A phone in the background, or closed, hears nothing. That needs notifications, which
  is a later step.
- When our server restarts, open lines break. They come back within half a minute, and
  then look at everything.

## What would change it
Trips with hundreds of people, or a "who is typing" feature. Then a line that goes both
ways starts to pay for itself.
