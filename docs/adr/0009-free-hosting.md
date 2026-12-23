# ADR-0009: Where it runs, for free

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Replaces: LocalStack and the all-local cloud of the founding architecture, and
  Vercel in the Dec 18 hosting plan. Utkarsh asked for Cloudflare.
- Code: `render.yaml`, `frontend/wrangler.jsonc`, `frontend/apps/web/worker/`,
  `BrevoMail` in `backend/src/caravan/services/mail.py`
- Step by step: [DEPLOYMENT.md](../DEPLOYMENT.md)

## Context
The budget is zero. On a laptop, Docker Compose runs everything. Online we need a
place for the web app, the Python API, the data and the emails.

## Decision
| Piece | Laptop | Online |
| --- | --- | --- |
| Web app | nginx | Cloudflare Workers, static files |
| `/api` | nginx passes it on | A small Worker passes it on |
| API | Docker | The same Docker image, on Render |
| Data | MongoDB in Docker | MongoDB Atlas Free |
| Email | Mailpit, a pretend inbox | Brevo, over HTTPS |

Four rules come with it:

1. **One address.** The browser only ever talks to Cloudflare. So the session
   cookie belongs to one site, and the API needs no list of friendly sites.
2. **The Worker shows a badge.** It tells the API the real address of a visitor,
   next to a secret only the two of them know. The API believes the address only
   with the right secret. Otherwise anyone could call Render directly, invent an
   address each time, and dodge the limit on sign-in emails.
3. **Settings, not code.** The same code runs in both places. Every address and
   key comes from the environment. No secret is in the repo.
4. **No shared demo.** Online the demo trip lives on each visitor's own device. A
   shared one would be a wall that any stranger can write on.

## Why not everything on Cloudflare
Containers need its paid plan. Its free Python only runs packages made for it,
and its docs don't mention PyMongo. We would rewrite the database layer to save
nothing.

## What we gave up
- **The API naps.** After 15 quiet minutes Render stops it, and the next visitor
  waits about a minute. The web app says so. The timer in step 8 makes it rare.
- **Emails may land in spam** until we own a domain, because we send from a free
  address through Brevo.
- **Brevo counts clicks** by swapping links for its own, and that cannot be
  switched off for these emails. So the sign-in link goes in as plain words,
  which leaves nothing to swap.

## What would change it
Real users, who should not wait a minute: a paid Render plan, from
$7 a month when read on Dec 23, with no change to the code. Or a second free service, which
the 750 free hours have no room for.
