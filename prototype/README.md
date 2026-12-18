# Caravan Trips · AI chat prototype (web)

A clickable prototype of the AI chat for the **web app**, built in React.
It has 10 screens and fake data. There is no backend and no AI model behind it:
every answer is written by hand, so we can agree on how the chat should look and
behave before we build the real thing.

The mobile version of the same flow is in Figma:
https://www.figma.com/design/UeWxI3Gnrmh3PHzJOeZKER

## Run it

You need Node 22.

```bash
cd prototype
npm install
npm run dev
```

Then open http://localhost:5174. It uses port 5174, so it can run next to the real
app on 5173. It is built for a laptop screen, 1280 pixels wide or more.

## Click through it

A dark bar at the bottom shows which screen you are on and lets you jump to any of
them. Each screen also has its own link, like `http://localhost:5174/#/w05`.

| Screen | What it shows | Click to move on |
| --- | --- | --- |
| W01 Trip overview, chat closed | The page with two ways into the chat | **Ask Caravan** (or Ctrl K) → W02. **Ask about bookings** → W07 |
| W02 Chat open: empty state | What Caravan knows, and starter questions | A starter question → W03, W04, W07 or W10. The **@** button → W08 |
| W03 Answer: itinerary | Day 6 with Plan A and Plan B | **Split a dinner** → W04 |
| W04 Answer: expense draft | The AI drafts the expense. Nothing is saved | **Review and add** → W05 |
| W05 Confirm before changing | Dialog with every balance before and after | **Confirm and add** → W06. **Cancel** → W04 |
| W06 Change saved, with undo | Saved and synced. The Money card updates | **Undo** → W04 |
| W07 Answer: booking lookup | The 6 open bookings, most urgent first | **Remind the crew** → W09 |
| W08 Group context: @ the crew | Pick who the question is about | **Ankit Kumar** → W04 |
| W09 Offline | Answers from the saved trip. Changes wait | **Try again now** → W10 |
| W10 Error: AI not answering | Plain message, the question is kept | **Try again** → W02 |

**Escape** steps back. The **X** in the chat closes it. The pencil starts a new chat.

## The design rules, in simple words

1. **The chat sits beside the page.** On a big screen you can read an answer and
   the trip at the same time, like a friend looking over your shoulder.
2. **Two ways in.** A button that is always there (Ctrl K too), and nudges on the
   page that open the chat already on the right topic.
3. **Every answer has four parts:** a short sentence, a card with the facts, where
   the facts came from, and buttons for the next step.
4. **The AI only drafts.** Anything the crew will see (money, the plan) waits for
   you to press Confirm. The dialog shows exactly what changes.
5. **Undo is right there** after a change, in the chat and on the page.
6. **It knows the group.** Type @ to say who a question is about.
7. **Offline is honest.** Lookups still work from the trip saved on your device.
   Changes wait and are shown to you again before they go out.
8. **Errors never lose your words.** Your question is kept, and there is a way
   forward that doesn't need the AI.

## How the code is laid out

```
src/
  App.tsx              the layout (sidebar | page | chat) and which screen you are on
  screens.ts           the list of 10 screens
  data.ts              fake data, copied from the demo trip in frontend/apps/web
  styles.css           plain CSS with the app's Himalayan colours
  components/
    Shell.tsx          sidebar and top bar
    Overview.tsx       the trip overview page
    ChatPanel.tsx      the chat panel, empty state and composer
    Answers.tsx        the AI answers for each screen
    Overlays.tsx       confirm dialog, @ picker, "saved" toast
    ScreenGuide.tsx    the reviewer bar at the bottom (not part of the product)
    ui.tsx             small pieces: Avatar, Button, Chip, Badge, Card, message bubble
```

This folder is separate from `frontend/`. It has its own `package.json`, and CI does
not build it. Balances in W05 are worked out from `trip.json` and include planned costs.
