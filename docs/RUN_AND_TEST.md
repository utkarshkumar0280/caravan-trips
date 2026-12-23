# Run it on your laptop, and test it

For Utkarsh, from a fresh copy. Everything here runs on your own machine, and
the emails never leave it.

## 1. Get a fresh copy

Your old folder is not connected to GitHub, so start a new one and keep the old
one as a backup.

```bash
git clone https://github.com/utkarshkumar0280/caravan-trips.git
cd caravan-trips
```

If you use private booking codes, copy your `private.local.json` into
`frontend/apps/web/src/data/`. Git ignores that file.

## 2. Start everything

Open Docker Desktop first, then:

```bash
docker compose -f infra/compose/docker-compose.yml up --build
```

The first time takes a few minutes. When the lines stop, ask it whether
everything is connected, in a second terminal:

```bash
bash infra/compose/check.sh
```

It should end with "Everything is up and connected."

| What | Where |
| --- | --- |
| The app | http://localhost:3000 |
| The inbox where sign-in emails land | http://localhost:8025 |
| The API's own pages | http://localhost:8080/docs |

## 3. Click through it

Use two windows: a normal one (you) and a private one (your friend).

**Sign in**
- [ ] Get started, then a group trip, then create an account with any email.
- [ ] Open the link from the inbox. You are signed in.
- [ ] Open the same link again. It should say that it no longer works.
- [ ] Refresh the page. You are still signed in.

**A group trip**
- [ ] Make a trip with a money agreement.
- [ ] Copy the invite link and open it in the private window. It should ask your
      friend to sign in, and then come back to the invite.
- [ ] Your friend joins, and ticks "I agree".
- [ ] In your window, make your friend an admin, then remove them. In their
      window the trip is gone.
- [ ] Open the old invite link again. It should not let them back in.

**A solo trip**
- [ ] Set one up, and look at Safety, Money, Getting around and Meet people.
- [ ] Make an invite link on it. When a friend joins, it turns into a group trip,
      and your budget and contacts are not shown to them.

**On your phone's size, and in the dark**
- [ ] Make the window narrow, or use the phone view in your browser's tools.
- [ ] Switch your computer to dark mode.

## 4. When something is wrong

Write down three things: the page's address, what you pressed, and what you saw.
A screenshot is best. Then send it in the chat.

| You see | Try |
| --- | --- |
| `port is already allocated` | Something else uses that port. Stop it, or stop an older Caravan with `docker compose -f infra/compose/docker-compose.yml down` |
| The app opens but sign-in fails | `docker compose -f infra/compose/docker-compose.yml logs api` |
| You want to start from zero | `docker compose -f infra/compose/docker-compose.yml down -v`. This deletes the trips saved on your laptop |

## What does not work yet

Expenses, days, bookings and checklists on **your own** trips, and check-in
emails. The demo trip shows how they will look. The order they arrive in is in
[the build plan](BUILD_PLAN.md).
