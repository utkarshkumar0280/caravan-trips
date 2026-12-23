# ADR-0010: A clock and a list of emails in MongoDB send the check-in alerts

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Replaces the plan in the founding architecture (a queue on LocalStack).
- Builds on: [ADR-0007](0007-mongodb-for-a-money-app.md) (MongoDB),
  [ADR-0009](0009-free-hosting.md) (free hosting),
  [ADR-0021](0021-solo-and-group-trips-share-one-model.md) (safety contacts)
- Code: `backend/src/caravan/domain/check_ins.py`, `services/clockwork.py`,
  `services/safety.py`, `persistence/jobs.py`, `api/safety.py`,
  `frontend/apps/web/worker/index.ts`

## Context
You promise to press "I'm OK" by 21:00. If you don't, your people must get an email
within 15 minutes (Utkarsh, Dec 18). Until now everything our server did was an
answer to somebody's click. This time **nobody clicks**. That is the whole point: the
phone may be lost or flat. So the server has to notice by itself that time has passed.

And three things can go wrong at a bad moment: the server restarts, the mail
service is down, or two copies of the server run at once.

## Decision

### Like you are ten
A teacher waits at the bus. At nine she looks at her list: who is not back? She
writes a note for each parent and puts the notes in a tray. Another person takes
notes from the tray and phones. If nobody picks up, the note goes back in the tray for
later. If the teacher has to run off, the list and the tray are still there, and somebody
else carries on.

The list is `checkIns`. The tray is `jobs`. Both are in MongoDB.

### The clock
Every 15 seconds the API does two short rounds.

1. **Which check-ins are due?** Decide who must hear what, and write those emails
   down in `jobs`.
2. **Which emails are waiting?** Send them. If one fails, try again after 10 seconds,
   then 20, then 40, and so on, never more than 5 minutes apart.

| Minutes late | What happens |
| --- | --- |
| 0 | An email to you: time to check in |
| 5 | Another one to you |
| 14 | An email to your people, so that it has arrived by 15 |
| When you press "I'm OK" | What still waits is called off. Whoever may have been told gets "they are OK" |

### The rules
1. **Take it for a minute.** Whoever works on a check-in or an email first marks it
   as taken for one minute, in one step inside the database. A second copy of
   the API skips it. If the first one crashes, the minute runs out and another
   takes over. This is called a **lease**.
2. **At least once.** An email service can take our email and then the line drops
   before it says "got it". Did it go? We can't know. So we choose: maybe twice, or
   maybe never. For an alarm we choose twice.
3. **Every email has a fixed name**, like "this check-in, tell, Mum". Writing it down
   twice still makes one. That takes away nearly all the doubles. Only the one in
   rule 2 is left.
4. **One email for each person.** If Mum's fails, only Mum's is tried again.
5. **Old news is not sent.** A reminder is dropped once your people are being told.
   If the server was away for ten minutes, it skips to the newest step.
6. **A check-in is never edited.** You delete it and make a new one, so a change can't
   slip in while an alarm is going off.
7. **"I'm OK" opens three hours before.** Saying it at breakfast for tonight would promise
   something nobody can know.
8. **"I'm OK" counts when the server has it.** With no signal the app keeps it and says
   "has not reached us yet". It never says that all is clear when your people may
   be getting an email.

### Who hears it
- **Your safety contacts, after they said yes.** You send them a link. It says who
  is asking and what they would get. They sign in and press yes. The emails then go
  to the address **they** signed in with, not to what you typed. So a typing mistake
  can't send your plans to a stranger, and nobody gets an alarm they never
  agreed to. They can stop at any time, and then you are told.
- **On a group trip, also everyone on the trip** (Utkarsh, Dec 18).
- Contacts with "Sees my plan" also get that day's plan and where you sleep. Notes and
  booking codes are never in the email.
- With nobody to tell, the app says so in plain words.

### Keeping the free server awake
Render puts a free server to sleep after 15 quiet minutes, and a sleeping server
notices nothing. So Cloudflare, which never sleeps, knocks on `/health` every five
minutes. That is a free timer in the Worker we already have. It uses about 744 of
Render's 750 free hours a month: enough for this one server, not for a second.

## Why not
- **A real queue (SQS, RabbitMQ, Redis).** One more thing to run, and none is free
  forever where we host. MongoDB can already do "give me the next one, and nobody
  else".
- **A job library (Celery, APScheduler).** Celery needs one of those queues. APScheduler
  would work, but would hide exactly what this project wants to teach.
- **Let the phone send it.** A lost phone sends nothing.
- **Let Cloudflare's timer do the work, and let the server sleep.** Then the alarm is as
  late as the timer and the waking up together, and it waits for one single knock.
- **Email contacts without asking.** Quicker to set up. But an alarm from an app you
  never heard of looks like a scam, and people ignore it.

## What we gave up
- In rare cases an email comes twice.
- If Render or Atlas is down for longer than 15 minutes, the email comes late. The app
  is a help, not an emergency service, and must never say that it is one.
- An email lands in spam sometimes. The first one a contact should look for is your
  own message with the link, not the alarm.
- Reminders to yourself come by email. A notification on your phone would be better.
  That is a later step.

## What would change it
Thousands of emails a day, or a second kind of slow work (the AI's, in step 12). The
`jobs` list can carry other kinds, and a real queue can take its place behind the same
three functions: write down, take, end.
