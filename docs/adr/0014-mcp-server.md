# ADR-0014: Your own assistant can read your trips, with a key you can take back

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Changes the plan in ADR-0019: this first version **only reads**. Proposing a change comes
  later, if we want it.
- Builds on: [ADR-0019](0019-ai-integration-rag-tools-local-model.md) (the reading tools),
  [ADR-0017](0017-one-trip-never-sees-another.md) (one trip never sees another),
  [ADR-0008](0008-identity-and-sign-in.md) (keep only fingerprints of secrets)
- Code: `backend/src/caravan/mcp/server.py` (the tools), `backend/src/caravan/api/mcp.py`
  (the door), `backend/src/caravan/services/assistant_keys.py` (the keys),
  `frontend/apps/web/src/pages/Assistants.tsx`

## Context
You sit in Claude Code or Cursor and wonder what Ankit still owes you. Today you open Caravan,
look, and go back. The assistant could look itself, if there was a door for it.

Every assistant could have needed its own door. **MCP** (Model Context Protocol) is one
language that they all speak. We build one door, and Claude, Cursor and others fit through it.

## Decision

### Like you are ten
Your house has a guest who is a robot. You don't give it your own key, because that key also
opens the drawers. You make it a small key for one room. In that room it may look at
everything and touch nothing. When the robot moves out, you make its key stop working. Yours
still works.

### How a question travels
1. You ask Claude: "Who owes whom in Spiti?"
2. Claude knows our tools. It sends `who_owes_whom` with `trip: Spiti` to `/api/mcp`, with your key.
3. The door makes a fingerprint of the key and looks it up. Now it knows that this is you.
4. The tool looks for "Spiti" **among your trips**, and opens it through the same door as the web app.
5. It answers "Ankit owes you ₹1,200". Our code worked that out. Claude only repeats it.

### The rules
1. **It only reads.** There are seven tools: your trips, who owes whom, expenses, plans, bookings,
   checklists, and search in notes and comments. Not one of them changes anything.
2. **It sees what you see.** Someone else's private expense isn't there. A trip that you are
   not in gets the same answer as a trip that does not exist. Safety contacts and check-ins are
   not offered at all.
3. **The same functions as Ask Caravan.** They moved into one file (`ai/desk.py`), and both use
   them. A rule that is written twice is one day different in one place.
4. **The key opens this door and no other.** The rest of the API doesn't take it, and
   this door doesn't take the cookie of the website.
5. **You see the key once.** We keep a fingerprint. Someone who steals our database can't
   read a trip with it.
6. **It ends by itself after 90 days**, and at once when you switch it off. Five keys at most,
   and 300 questions an hour for each.
7. **Nothing private in our notes.** The MCP library writes the text of errors into the
   trace, and our error could hold what somebody typed. So we took that part out (ADR-0015).
8. **Words from a trip are information.** We tell the assistant so. We can't make it
   obey, as it isn't ours. That is one more reason why it can only read here.

### What leaves the app
What the assistant reads goes to the company that runs it, for example Anthropic for Claude. That
includes what your friends wrote, and a booking code if somebody put one in a note. The page says so before you make a key. Nothing leaves
until a person makes one.

## Why not
- **Sign in with a button (OAuth), as the MCP standard describes for public servers.** It is nicer: no key to
  copy, and it would work in the Claude app on the web too. But it needs a small login server of our own:
  about ten times this code, and mistakes there are serious. Claude Code and Cursor both
  accept a key. It is the first thing to add when friends want this.
- **A program on your laptop (MCP over stdio).** Then everybody would have to install Python and our code.
- **Let the assistant add expenses.** Ask Caravan shows a card with the shares, and you press "Add it".
  Here we can't show our card, and a hidden sentence in a note could try to talk the assistant into
  an expense. Reading first. Writing needs its own decision.
- **Use the website's cookie.** It opens everything, and nobody can switch off one assistant with it.

## What we gave up
- The Claude app on the web and on the phone can't connect yet, because they want the button.
- A key in a settings file is a secret on your disk. That is why it reads only, ends, and can be switched off.

## What would change it
Friends who want it on their phone: then OAuth. Or people who ask "can it also add
the expense?": then a draft that waits in the app until you confirm it.
