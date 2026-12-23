# Caravan Trips: UI design spec

One file that says how the whole Caravan Trips web app should look and work,
written so an IDE assistant (Cursor or similar) can build from it. It collects
everything decided up to **18 Dec 2026**, updated on **21 Dec 2026** with
the work Utkarsh did on his own laptop from 18 to 21 Dec (his `PROGRESS.md`).

> **Where we are: the UI prototype phase.** [Decided, Utkarsh, 18 Dec] We
> design and build the **UI and the user flows first**, to settle how the app
> works for a person. Backend and AI come after the UI is agreed. So this file
> is about screens and flows. Backend and AI appear only as short notes on what
> a screen will need later (section 9). Every screen in this phase runs on
> local demo data and fake stores; nothing needs a server to work.

> **How to use this file in your IDE.** Add it to the chat as context and ask
> for one slice at a time, for example: "Build section 7.3, Sign in, in
> `frontend/apps/web`, following DESIGN.md." Each screen in section 7 has its
> route, purpose, layout, states and the rules it must keep. Section 12 lists
> what to build in what order.

---

## 0. How to read the tags

Every rule and screen carries one tag, so the assistant knows what is settled.

| Tag | Meaning | What the assistant should do |
| --- | --- | --- |
| **[Decided]** | Utkarsh decided it. The source and date are given. | Build it exactly like this. |
| **[Built]** | Already in the code. The file is given. | Reuse it; do not rebuild from scratch. |
| **[Proposed]** | Suggested in this file, not yet agreed by Utkarsh. | Build it this way, but keep it easy to change. |
| **[Open]** | Not decided. | Do not build past it. Leave a clearly marked placeholder. |
| **[Built locally]** | Utkarsh built it on his own laptop (18 to 21 Dec). **His copy is not under git yet, so the code is not in this repository.** | Use his copy once it is pushed (section 15). Until then, do not rebuild it from scratch. |
| **[Built in PR 8]** | Built in pull request 8, which is **still open** and not in `main`. | Wait for the reconciliation in section 15 before building on it. |

Everything in the pull requests Utkarsh merged counts as **accepted**, including
the choices the ADRs listed "for his OK" (Utkarsh, 18 Dec). Questions an ADR
listed as "not decided yet" stay [Open]. On 21 Dec GitHub still showed PRs 8,
9 and 10 as open, so ADR-0021 and everything "[Built in PR 8]" is not accepted
yet.

Sources used: `docs/adr/0001` to `0005`, `0018`, `0019`, `0020`, `0021`
(ADR-0021 is in PR 8), `0022` and `0023` (added 21 Dec), Utkarsh's
`PROGRESS.md` of 21 Dec, `docs/SOLO_AND_GROUP_TRAVEL.md` (PR 8),
`docs/PRODUCT_AND_ENGINEERING_ROADMAP.md`, `docs/PYTHON_BACKEND_ROADMAP.md`,
`docs/FREE_HOSTING_AND_FIRST_AI_BUILD.md`, `prototype/README.md`, the Figma file
"Caravan Trips: AI chat prototype", and Utkarsh's voice decisions on 18 Dec 2026.

---

## 1. The product in one minute

Caravan Trips plans a trip in one place: the day-by-day plan, bookings, money
and checklists. It works for **groups of friends** (one shared plan, costs split
fairly) and for **people travelling alone** (safety check-ins, a budget for one,
safe ways to meet people). It is a learning and portfolio project with zero
budget, not a business.

- **Web is the main platform; mobile comes second.** [Decided, 18 Dec] Build
  desktop first, but every screen must also work at 375 px wide.
- **Offline first.** Travel happens on bad networks. The trip is saved on the
  device and changes go out when back online. [Built, ADR-0003]
- **Money is exact.** Integer paise, never floats. [Built, ADR-0001]
- **AI only drafts.** Nothing the AI suggests is saved until a person presses
  Confirm. [Decided, ADR-0019]

Demo data:
- Group demo: **"The Himalayan"**, 4 friends, Kasol and Manali, 21 to 28 Dec
  2026. [Built, `frontend/apps/web/src/data/trip.json`]
- Solo demo: **Rishikesh**, 5 days, 26 to 30 Dec, demo clock at 1:10 PM on
  day 2. [Built in PR 8, `frontend/apps/web/src/data/soloTrip.ts`] Utkarsh's
  local solo demo was written fresh without PR 8, so its data may differ
  (section 15).

---

## 2. Tech the UI is built with

| Area | Choice | Tag |
| --- | --- | --- |
| Framework | React 19, TypeScript, Vite | [Built, ADR-0005] |
| Styling | Tailwind CSS 4 with the tokens in section 5 (`src/index.css` `@theme`) | [Built] |
| State | Zustand stores (`useTripStore` [Built]; `useSoloStore` [Built in PR 8]; `useAuthStore`, `useTripsStore` [Built locally]) | see each |
| Routing | `react-router-dom` 7, clean URLs (`BrowserRouter`), no `#/`; every path in `src/routes.ts` | [Built, ADR-0005]; `routes.ts` [Built locally] |
| Node | 22.12 or newer (`nvm use 22` where the default is older), pnpm 10.28 via corepack | [Built] |
| Icons | `lucide-react` | [Built] |
| Maps | Leaflet (`react-leaflet`), loaded lazily | [Built] |
| Charts | Recharts, loaded lazily | [Built] |
| Offline | PWA service worker, trip data in IndexedDB, outbox for changes | [Built, ADR-0003, ADR-0005] |
| Tests | Vitest and Testing Library | [Built] |

Backend (Python 3.13, FastAPI, MongoDB, ADR-0018) and hosting (Vercel, Render,
Atlas Free) exist or are planned, but **the UI prototype must not depend on
them**. See section 9 for what the screens will need from them later.

Where the code goes:
- The real app is `frontend/apps/web`. **Build everything there.**
- `prototype/` is a throwaway clickable mock of the AI chat (plain CSS). Copy its
  behaviour and layout into `frontend/apps/web`; do not extend `prototype/`.

---

## 3. People and roles

### 3.1 Who uses it
| Person | What they want first |
| --- | --- |
| **Visitor** (not signed in) | Understand the app in 10 seconds, try a demo with no account. |
| **Group organiser** | Make a trip, add friends, agree on money, plan together. |
| **Group member** | Join in under a minute, see the plan, add what they paid. |
| **Solo traveller** | Feel safe, know the fair price, keep a budget, meet people if they want. |
| **Trusted contact** (for a solo traveller) | Get an email if the traveller goes quiet. |

### 3.2 Trip roles: admin and crew, like a WhatsApp group [Decided, 18 Dec, ADR-0020]

1. Whoever creates a trip is its **first admin**. Everyone else joins as **crew**.
2. **Only an admin can add people.** New people always join as crew.
3. **Only an admin can make someone an admin.** A trip can have many admins.
   Crew can never make anyone admin, not even themselves.
4. **An admin can do everything the app lets a trip member do**, including
   removing people and taking admin away from another admin. "Admin" means
   admin of this one trip, as a user. It never means a maintainer of the app.
5. **A trip always keeps at least one admin.**

Crew can do everything else: edit the plan, add expenses, tick checklists,
comment, use the AI chat. Roles only control who is in the group.

Edge cases [Decided, ADR-0020, accepted when merged]:

| Situation | What the UI does |
| --- | --- |
| Last admin tries to step down | Button disabled, text: "Make someone else an admin first." |
| Admin removes another admin | Allowed, after an "Are you sure?" dialog. |
| Admin removes themselves | Not offered on the Crew page (that is "Leave trip", see Open). |
| Creator loses admin | Allowed, like anyone else. |
| Removed person had expenses | Their expenses and balances stay; they are left out of new expenses by default. |
| Removed person is signed in | They are signed out and sent to Get started. |
| Admin changes their mind | "Add back" returns the person as crew, money history intact. |
| Pending invite | Admin can "Cancel invite". |

[Open] Leaving a trip: can crew leave by themselves, and what happens when the
last admin wants to leave? Suggestion: the last admin must pick a new admin
first.

**Important:** hiding buttons in the UI is only a convenience. The backend must
check roles and answer 403. [Decided, ADR-0020; backend work comes after the UI phase]

### 3.3 Solo is a group of one [Proposed, ADR-0021 in PR 8; storage Open]
ADR-0021 suggests that a solo trip is a normal trip with `kind: 'solo'` and a
crew of one, the traveller is its admin, and **inviting a friend turns it into
a group trip** (only `kind` changes, nothing is copied). PR 8 is still open,
and Utkarsh has not yet answered whether a solo trip is **stored** as a group
of one (section 13). This line said "Decided" on 18 Dec; that was a mistake,
corrected on 21 Dec.

The UI only reads `trip.kind`; it never cares how the trip is stored. So the
screens can be built either way.

---

## 4. Information architecture

### 4.1 The big picture
This is the flow Utkarsh built locally (21 Dec, ADR-0023). The trip kind
rides inside the sign-in link, so the link decides the `OB` step.

```mermaid
flowchart TD
  W["/welcome Get started"] --> S["/start Solo or group?"]
  S --> SS["/start/solo"]
  S --> SG["/start/group"]
  SS --> SU["/signup"]
  SS --> SD["Solo demo /solo"]
  SG --> SU
  SG --> GD["Group demo: continue as a friend"]
  SU --> CK["/signin/check-email"]
  CK --> CB["/auth/callback"]
  CB --> OB{"kind in the link"}
  OB -->|solo| SSET["/solo/setup"] --> SOLO["/solo"]
  OB -->|group| GNEW["/trips/new: basics, crew, money agreement"] --> MY["/trips My trips"]
  W --> SI["/signin"] --> MY
  MY --> SOLO
  MY --> GROUP["Group trip pages (the demo trip for now)"]
```

### 4.2 Routes

| Route | Screen | Who can see it | Tag |
| --- | --- | --- | --- |
| `/welcome` | Get started (landing) | Everyone | [Built] |
| `/start` | Solo or group? | Everyone | [Built in PR 8] and [Built locally] |
| `/start/group` | Group start: create account or try demo | Everyone | [Built]; account door wired [Built locally] |
| `/start/solo` | Solo start: create account or try demo | Everyone | [Built in PR 8] and [Built locally] |
| `/signup` | Create an account | Signed out | [Built locally, ADR-0022] |
| `/signin` | Sign in | Signed out | [Built locally, ADR-0022] |
| `/signin/check-email` | "Check your email" | Signed out | [Built locally, ADR-0022] |
| `/auth/callback` | Finishes sign-in from the email link | Signed out | [Built locally, ADR-0022] |
| `/join/:inviteCode` | Accept an invite | Anyone with the link | To build [Open: link, code or phone] |
| `/trips` | My trips | Signed in | [Built locally, ADR-0023] |
| `/trips/new` | Create a group trip | Signed in | [Built locally, ADR-0023] |
| `/solo/setup` | Solo trip setup (4 steps) | Demo: anyone. Real: signed in | [Built in PR 8] and [Built locally] |
| `/solo` | Solo trip home | Demo: anyone. Real: signed in | [Built in PR 8] and [Built locally] |
| `/solo/safety`, `/solo/money`, `/solo/getting-around`, `/solo/people` | Solo trip pages | Demo: anyone. Real: signed in | [Built in PR 8] only; the local solo sidebar says "still to build" |
| `/`, `/itinerary`, `/itinerary/:dayId`, `/expenses`, `/checklists`, `/crew`, `/bookings` | Group trip pages | Signed in (demo sign-in today) | [Built] |
| `/money-agreement` | Group money agreement | Signed in, group trip | To build [Decided: first group money feature] |
| `/account` | Name, email, sign out, delete account | Signed in | To build |

[Proposed] Once there is more than one real trip, group and solo pages move
under `/trips/:tripId/...` (for example `/trips/abc/expenses`), and the layout
picks the group or solo menu from `trip.kind`. The demo keeps today's routes.
This waits for the backend; until then a created group trip's card opens the
demo trip and says so. Every route path lives in one file, `src/routes.ts`
(with `day(dayId)` and `routePath`), so this move is a small change.
[Built locally, ADR-0005 update] Never type a path as a string in a component.

### 4.3 Navigation
- **Signed out:** `PublicShell` header (logo, light/dark switch), page, footer.
  [Built, `pages/public/PublicShell.tsx`]
- **Group trip:** left sidebar 240 px (logo tile `alpine-800`, trip name,
  tagline), nav: Overview, Itinerary, Expenses, Checklists, Crew, Bookings.
  Sticky top bar: countdown ("6 days to go" / "Day 3 of the trip"), theme
  switch, person menu. Under `lg` the sidebar becomes a slide-over menu.
  [Built, `components/layout/AppLayout.tsx`] Add **Money agreement** under
  Expenses and an **Ask Caravan** button (Ctrl K) in the top bar.
- **Solo trip:** same frame, logo tile `bonfire-600`, nav: Today, Safety,
  Money, Getting around, Meet people. Top bar always shows the **next
  check-in pill** (pulsing orange dot when due). Sidebar footer shows the local
  emergency number. [Built in PR 8, `components/layout/SoloLayout.tsx`; a
  fresh `SoloLayout` with the same name is also Built locally, see section 15]
- **Person menu** (top right, signed in): avatar, name, role badge, My trips,
  Account, Sign out. Today it is the demo `TravellerSwitcher`; replace the
  "switch person" list with real account items once sign-in exists.

---

## 5. Visual design tokens

Take these from `frontend/apps/web/src/index.css`. Do not invent new colours.

### 5.1 Colour: "The Himalayan" palette [Built]
| Token | Hex | Use |
| --- | --- | --- |
| `alpine-50` | `#f2f7fb` | Page background (light) |
| `alpine-100` | `#e3edf6` | Card borders, hover fills, map background |
| `alpine-200` | `#c2d9eb` | Input borders, secondary button border |
| `alpine-300` | `#8fbcda` | Hover border on interactive cards, scrollbars |
| `alpine-400` | `#559ac5` | Empty state icons |
| `alpine-500` | `#337daf` | Input focus border |
| `alpine-600` | `#246494` | Icons on cards, primary button (dark mode) |
| `alpine-700` | `#1e5178` | **Primary button**, links |
| `alpine-800` | `#1d4564` | Active nav item, logo tile (group), headings on light tints |
| `alpine-900` | `#1d3b54` | |
| `alpine-950` | `#132637` | Map background (dark) |
| `bonfire-50` | `#fff6ed` | Warning row tint ("Book this week") |
| `bonfire-100` | `#ffead4` | Solo choice icon tile |
| `bonfire-500` | `#f96412` | "Check-in due" pulsing dot |
| `bonfire-600` | `#ea4908` | **Accent**: eyebrow text, solo logo tile, attention icons |
| `bonfire-700` | `#c23409` | Accent text on tints |
| `pine-500` / `pine-600` | `#10b981` / `#059669` | Success, "on track", settled |
| Tailwind `slate-*` | | Body text (`slate-800` light, `slate-100` dark), muted text (`slate-500`) |
| Tailwind `red-*` | | Danger buttons, errors |
| Tailwind `amber-*`, `violet-*` | | Badges; **violet = "AI draft"** |

Full scales for `alpine` and `bonfire` 50 to 900/950 are in `index.css`.

Meaning of colours:
- **Alpine blue** = the app, navigation, primary actions, group trips.
- **Bonfire orange** = attention, accent, solo trips, admin badge.
- **Pine green** = done, safe, settled.
- **Violet** = anything the AI drafted and you have not confirmed yet.
- **Red** = destructive or error only.

### 5.2 Dark mode [Built]
Class `dark` on `<html>`, switched from the header (sun/moon icon) and saved in
the store. Page `slate-950`, cards `slate-900`, borders `slate-800`, text
`slate-100`. Every new screen must look right in both modes.

### 5.3 Type [Built]
| Role | Font | Size and weight |
| --- | --- | --- |
| Display (page titles, trip names, hero) | `font-display`: Georgia, "Times New Roman", serif | Hero `text-4xl`/`sm:text-5xl` bold; page title `text-2xl` or `text-3xl` bold |
| Body | System sans (Tailwind default) | `text-sm` in cards, `text-base`/`text-lg` for lead text |
| Section title | Sans | `text-lg font-semibold tracking-tight` |
| Eyebrow | Sans | `text-sm font-semibold uppercase tracking-wide text-bonfire-600` |
| Hints, captions | Sans | `text-xs text-slate-500` |

### 5.4 Shape, spacing, depth [Built]
- Card radius `rounded-card` = 1rem (16 px). Buttons and inputs `rounded-lg`.
  Badges `rounded-full`.
- Page width `max-w-6xl`, padding `px-4 py-6`. Grid gaps `gap-4` to `gap-5`.
  Card padding `p-5` or `p-6`.
- Cards: 1 px `alpine-100` border, `shadow-sm`; interactive cards lift on
  hover (`hover:border-alpine-300 hover:shadow-md`).
- Breakpoints: Tailwind defaults. Sidebar shows from `lg` (1024 px).
- AI chat panel on web: **440 px wide, on the right**, stays open while you
  browse the trip. [Decided in the prototype, PR 3]

### 5.5 Motion
Keep it small: `transition` on hover, the pulsing dot for a due check-in.
Respect `prefers-reduced-motion`.

---

## 6. Core flows

### 6.1 First visit: Get started [Decided, 18 Dec]
1. The app **opens signed out** on `/welcome`. No mock user is signed in by
   default.
2. "Get started" goes to `/start`: **"Are you planning a solo trip or a group
   trip?"** The answer only picks where you start; a solo trip can invite
   friends later.
3. Solo and group each offer two doors: **create an account** (real trip) or
   **try the demo** (no account).
4. Any signed-in-only page visited while signed out sends you to `/welcome`
   and remembers where you were going. [Built, `RequireSignIn.tsx`]

### 6.2 Accounts, sign-up and sign-in
Decided:
- **A real solo trip needs an account from the start.** [Decided, 18 Dec]
- **The demos need no account.** [Decided, 18 Dec]
- **A group trip needs an account** to create and to join, because alerts go
  only to registered emails (rule 6.6) and roles need a real person.
  [Proposed, follows from the decisions]

Method: **sign in with an emailed magic link**. No passwords to store, free,
and it proves the email works, which the check-in alerts need. [Decided,
`PYTHON_BACKEND_ROADMAP.md` phase 3, accepted when PR 2 merged] "Continue with
Google" as a second button is [Open].

[Built locally, ADR-0022] Utkarsh built this flow on 18 to 21 Dec:
- The rules live in `lib/auth.ts` as plain functions (email check, masking,
  15-minute lifetime, single use, 30-second resend wait), like `lib/roles.ts`,
  so the backend can copy them.
- `store/useAuthStore.ts` keeps the session in `sessionStorage`. Nothing is
  emailed: "Check your email" shows the link so the flow can be clicked
  through offline. When the backend arrives, only `requestLink` changes.
- The account session is kept **apart** from the demo's `currentUserId`.
- The four screens share one `AuthCard` layout.

Screens for the proposed flow:
1. **Create account** (`/signup`): your name, your email, a short line "We'll
   email you a link. No password." Button "Email me a link". Small print link
   to "Already have an account? Sign in".
2. **Sign in** (`/signin`): email only, button "Email me a sign-in link".
3. **Check your email** (`/signin/check-email`): "We sent a link to
   n•••@gmail.com. It works for 15 minutes." Buttons: "Open my email app"
   (mailto), "Send it again" (disabled for 30 s with a countdown), "Use a
   different email".
4. **Callback** (`/auth/callback`): spinner "Signing you in...". Success:
   go to where they were heading, else `/trips`, else onboarding if they have
   no trip. Failure (expired or used link): "This link has expired" with
   "Send a new link".

After the link: a new solo account lands on `/solo/setup`, a new group
account on `/trips/new`, and someone only signing in on `/trips`. The trip
kind rides inside the pending link, so it cannot be flipped. [Built locally,
ADR-0023]

[Open] Exact onboarding questions after the first sign-in beyond the solo
setup and group create-trip steps below. Keep the screens in section 7 and
leave anything extra out until Utkarsh decides.

### 6.3 Create a group trip [Built locally, ADR-0023]
1. **Basics:** trip name, destination, first and last day, home currency
   (default INR). You become admin.
2. **Add your crew:** invite people (method [Open]: link, code or phone; the
   screen has a "Copy invite link" button, but no page accepts the link yet).
   Everyone invited joins as crew.
3. **Money agreement, inside creation:** see 6.5. It is part of creating the
   trip because its point is to be settled before anyone books. Steps 2 and 3
   can be skipped; a skipped agreement shows "No money agreement yet" on the
   trip card. **Whoever writes the agreement has agreed to it**; everyone else
   still ticks.
4. Land on My trips (`/trips`). The group trip's card opens the demo trip for
   now, and says so, until per-trip routes exist.

### 6.4 Solo trip setup [Built in PR 8] and [Built locally]
Four steps with a step bar: **Where and when** → **Your style** (pace: slow,
balanced, packed; sleep: hostel dorm, private room in a hostel, hotel;
company: happy to meet people or mostly on my own; budget per day in rupees) →
**Who should know you are safe** (contact name and email, morning or night
check-in; can skip) → **Check and finish** (summary). Then the solo Today page.
Utkarsh's local version uses the shared `StepForm` and `StepBar`.

### 6.5 Group money: the money agreement comes first [Decided, 18 Dec]
Build order: **1. money agreement (with dropout rules)**, then **2. private
budget comfort range**.

Money agreement (what the screen holds) [Proposed details]:
- **Split rule:** shared costs split equally, everyone pays their own extras
  (default, the most popular rule in the research), or another rule.
- **Rough spend per person** (for example ₹15,000), so nobody is surprised.
- **Deposit** amount and due date.
- **Opt-out date:** the last day someone can leave without paying their share.
- **Dropout rule:** what happens to a booked share after the opt-out date
  (the person still pays it / the group covers it / it is refunded only if
  someone takes the place).
- **Everyone ticks "I agree".** The card shows who has agreed (avatars with
  ticks) and who has not. An admin can edit the agreement; editing clears the
  ticks and everyone agrees again.
- Version history: "Changed by Utkarsh on 19 Dec".

Private budget comfort range (later) [Proposed]: each person enters a range
privately; the group sees only the overlap, never anyone's numbers.

### 6.6 Check-ins and safety alerts [Decided, 18 Dec]
- You promise to tap **"I'm OK"** by a time.
- If you miss it, Caravan reminds **you** first, then **emails** your people.
- **As close to instant as possible, 15 minutes at most** before anyone else
  is told. [Decided; was 30 minutes] The prototype reminds you at 0 and 5
  minutes and emails contacts at 15. [Built in PR 8, `lib/checkIns.ts`
  `GRACE_MINUTES = 15`; a fresh `lib/checkIns.ts` with the same rule is also
  Built locally, see section 15]
- **Email only.** No SMS, no WhatsApp. [Decided]
- **Only to registered Caravan users' emails.** For a group: every member on
  the trip. For a solo traveller: their trusted contacts. [Decided]
- The email holds today's plan and where the person is staying (only if that
  contact "sees my plan"). [Built in PR 8]
- [Open] Must a solo traveller's contact (for example Mom) make a Caravan
  account to get alerts? The rule above suggests yes. Build the "Add contact"
  form so it can show "They'll get an email to join Caravan" if so.
- Real alerts must be sent by the server, because a lost or flat phone sends
  nothing. Picking a free email sender is its own small ADR, after the UI
  phase. In the prototype, alerts are only shown on screen, never sent.

Every screen that sets up a check-in shows **"If you go quiet"**: the timeline
of who is told and when, so nobody is surprised. [Built in PR 8]

### 6.7 Meet people (solo) [Decided, 18 Dec]
Only **plans run by hostels and guides** (walking tours, shared taxis, communal
dinners), in public places, first names only, never phone numbers. No
traveller-to-traveller meetups for now.

### 6.8 Bring a friend: solo becomes group [Proposed, ADR-0021 in PR 8]
On Meet people, "Bring a friend along": invite someone → the trip becomes a
group trip, you stay admin, the menu switches to the group menu, nothing is
lost.

### 6.9 Add an expense (group) [Built]
Form: what, amount, who paid, split (equal, shares, exact, percentage), date,
category. Balances and "Settle up" update at once. Shares are worked out by
`src/lib/split.ts`; never do money maths in a component.

### 6.10 Ask Caravan, the AI chat [Decided, ADR-0019 and prototype PR 3]
Ten states, all from `prototype/` (screens W01 to W10):
1. **Closed:** "Ask Caravan" button in the top bar (and Ctrl K), plus nudges on
   pages ("Ask about bookings") that open the chat on that topic.
2. **Empty:** panel says what it knows about the trip and offers 3 to 4 starter
   questions, plus an **@** button.
3. **Answer:** every answer has four parts: a short sentence, a card with the
   facts, **where the facts came from** (source chips), and next-step buttons.
4. **Draft:** when the answer would change data (an expense, a plan change),
   it shows a **violet "AI draft"** card. Nothing is saved.
5. **Confirm dialog:** shows exactly what changes (for an expense, every
   balance before and after). Buttons "Confirm and add" and "Cancel".
6. **Saved with Undo:** a toast and a line in the chat, both with **Undo**. The
   page behind updates.
7. **Lookup:** lists such as the open bookings, most urgent first.
8. **@ the crew:** type @ to pick who the question is about.
9. **Offline:** lookups still answer from the saved trip; changes wait and are
   shown again before they go out.
10. **AI error:** plain message, your question is kept, and a way forward
    without the AI (for example "Add it by hand").

Rules: the AI never does money maths itself (it calls the balance tool), and a
person always presses Confirm. The solo Today page uses the same "AI draft"
card ("Caravan suggests a shared taxi, saves ₹300"). [Built in PR 8]

---

## 7. Screens

For each screen: purpose, layout, states, rules. "Empty", "loading" and
"error" states are required on every screen that loads data.

Shared states for every data screen:
- **Loading:** a centred "Loading..." in `text-sm text-slate-400` for lazy
  pages [Built], skeleton cards for lists.
- **Empty:** the `EmptyState` component: icon, one-line title, a hint that
  teaches what the page is for, and the one action that fills it. [Built]
- **Error:** a red-tinted card: what went wrong in plain words, "Try again",
  and nothing the user typed is lost.
- **Offline:** a small slate banner under the top bar: "You're offline.
  Changes are saved here and will go out when you're back." [Proposed]

### 7.1 Get started `/welcome` [Built, `pages/public/GetStarted.tsx`]
Purpose: say what Caravan is in 10 seconds; one clear next step.
Layout: two columns on `lg` (text left, a static trip preview card right).
Eyebrow "Solo or group trips, without the spreadsheet"; title "Plan the trip,
on your own or together."; lead text; buttons **Get started** (primary, to
`/start`) and **How it works** (secondary, scrolls). Four feature cards (One
plan everyone can see, Split costs fairly, Checklists for the crew, Works with
no signal). "How it works": 3 numbered steps (Create a trip, Add your crew,
Plan and split together) and the WhatsApp-style admin line. Closing band in
`alpine-800` with a second Get started button.
To add: a **Sign in** link in the header for returning users.

### 7.2 Solo or group? `/start` [Built in PR 8, `ChooseTripKind.tsx`; also Built locally]
Title "Are you planning a solo trip or a group trip?" and "This only picks
where you start." Two big clickable cards: **A solo trip** (bonfire icon tile,
four ticks: check-ins, arrival plan with fair taxi price, budget for one, ways
to meet travellers) and **A group trip** (alpine icon tile: one shared plan,
split to the last paisa, admins add people, shared checklists). Back link to
`/welcome`.

### 7.3 Start pages `/start/group` and `/start/solo` [Built; solo page in PR 8 and Built locally]
Two cards side by side:
- **New to Caravan Trips? / Plan a new solo trip:** "Create an account"
  (primary). In `main` it is still disabled with "coming with onboarding".
  [Built locally] it goes to `/signup`, and the trip kind travels inside the
  pending link (not as `?kind=`), ADR-0023.
- **Try the demo:** group: "Continue as Utkarsh / Ankit / ..." rows with avatar,
  home town and role badge. Solo: "Open the solo demo" (resets the demo).
The solo page also has "Try the setup without an account" (ghost button) for
the demo.

### 7.4 Create account, Sign in, Check your email, Callback [Built locally, ADR-0022]
See 6.2. Layout: `PublicShell`, a single centred card `max-w-md`, display
title, one field per row, primary button full width on mobile.
States: sending (button shows a spinner, disabled), sent, invalid email
(inline error under the field), too many tries ("Wait a minute and try
again"), link expired.
Rules: never show whether an email has an account (same message either way).
A link works once, for 15 minutes; "Send it again" waits 30 seconds.
Tests: `lib/auth.test.ts`, `test/auth.test.tsx` (sign-up to link to
onboarding, expired and used links, guarded pages). [Built locally]

### 7.5 My trips `/trips` [Built locally, ADR-0023]
Purpose: where a signed-in person lands. Lists every trip in `useTripsStore`,
solo and group together. Each card: name (display font), dates, destination,
kind badge (Solo in bonfire, Group in alpine), avatars, "You're admin" badge
if so, and **the one thing it wants from you**: "Nobody knows your plan yet",
"2 still to agree on money", or "All set". Buttons: "New group trip", "New solo
trip".
Empty: offers both ways to start.

### 7.6 Create group trip `/trips/new` [Built locally, ADR-0023]
Three-step `StepForm` (Basics, Add your crew, Money agreement), the same step
bar as solo setup. Validation: name required, last day not before first day.
"Skip for now" on steps 2 and 3. See 6.3.

### 7.7 Group Overview `/` [Built, `pages/Overview.tsx`]
Stat tiles (Spent so far, Bookings, Checklist, Route), "Book these first",
"What peak winter means here", "Where the money goes" chart, Crew wall.
To add: a **money agreement card** at the top until everyone has agreed, and
the "Ask Caravan" entry points.

### 7.8 Itinerary `/itinerary`, `/itinerary/:dayId` [Built]
Day list and a day page: Morning, Afternoon, Evening, Getting around, Where to
eat, Where to stay, Book or confirm, insider tip, **Plan B**, warnings, and a
Leaflet map of the day's route.

### 7.9 Expenses `/expenses` [Built]
New expense form, list with filters, Budget panel, Settle up panel ("who pays
whom"), "Where it goes" chart, "Costs people forget", export to Excel/PDF.

### 7.10 Money agreement `/money-agreement` [To build, Decided first; details Proposed]
The agreement can already be written while creating a group trip (7.6, Built
locally). This page is for reading and editing it afterwards, and is the next
screen to build.
Layout: one main card with the terms (section 6.5) as read-only rows, and a
right column "Who has agreed" with each member, a tick or "Not yet". Bottom:
**"I agree"** (primary) for the signed-in person. Admins see **"Edit
agreement"**. Edit mode: a form with the same fields, and a warning "Saving
asks everyone to agree again."
States: not created yet (EmptyState "Agree on money before you book" with
"Set up the agreement", admins only; crew see "Ask an admin to set it up"),
waiting for some, everyone agreed (pine banner "Everyone agreed on 19 Dec").

### 7.11 Checklists `/checklists` [Built]
Groups of items, shared or just for you, tick to done, export pack.

### 7.12 Crew `/crew` [Built, `components/crew/CrewRoles.tsx`]
"Members and admins": each person with avatar, name, role badge (Admin =
bonfire badge with shield icon, Crew = neutral). Admins see "Add someone",
and per person "Make admin", "Remove admin", "Step down", "Remove", each with
an "Are you sure?" dialog (the shared `ConfirmDialog`, Built locally; in `main`
it is still an inline panel). "Removed from the trip" list with "Add back".
Invites show "has not joined yet" and "Cancel invite". Crew see the same list
with no buttons and "Ask an admin: Utkarsh, Ankit". Also the Crew wall and
"Everything everyone said".

### 7.13 Bookings `/bookings` [Built]
Booked and to-book lists, "In the order Rajiv would attack them", offline copy
hint. Booking references come from a local private file and are never
committed.

### 7.14 Solo Today `/solo` [Built in PR 8] and [Built locally]
Today's title, the **check-in card** at the top ("Check-in due: lunch" with
"I'm OK" button), today's plan as a timeline, "Money today", **"Caravan
suggests"** (violet AI draft badge, Confirm / Not now), and the whole trip as
day cards. The local version also lets you expand **"If you go quiet"** to see
the 0, 5 and 15 minute timeline.

### 7.15 Solo Safety `/solo/safety` [Built in PR 8]
Missed check-in banner (red tint, "I'm OK now"), Check-ins list with status
(done, upcoming, due, missed), **"If you go quiet"** timeline, **"Who knows
where you are"** (each contact toggles "Sees my plan" / "Alerts only"),
**Emergency card** (country, emergency number, stay, hospital, insurance;
works with no signal). The demo has "Skip ahead 20 min" and "Reset demo".

### 7.16 Solo Money `/solo/money` [Built in PR 8]
Daily budget ("How much can I spend today?"), "What you spent", "Add a spend"
(with an optional "extra because I was alone" amount), **"Cut the solo tax"**
with tips.

### 7.17 Solo Getting around `/solo/getting-around` [Built in PR 8]
One card per leg: mode icon, from → to, times, **fair fare range**, step-by-step
arrival plan, "Watch out for" scam note, and "Send my ride to my contacts".

### 7.18 Solo Meet people `/solo/people` [Built in PR 8]
Meetup cards (title, host hostel or guide, where, time, spots left, safety
note), "Eating alone, made easy" tips, and **"Bring a friend along"**.

### 7.19 Ask Caravan panel [To build in the real app, from `prototype/`]
Right-side panel, 440 px on desktop, full screen sheet on mobile. Header: title
"Ask Caravan", new chat (pencil), close (X). Body: messages. Composer: text
box, @ button, send. Escape closes. See 6.10 for all ten states.

### 7.20 Account `/account` [To build]
Name, email (read only), theme, "Sign out", and "Delete my account" (danger,
asks to type the trip name or "delete"). [Proposed: data export and deletion
for every user, roadmap 3.3]

### 7.21 Join an invite `/join/:inviteCode` [To build, method Open]
Shows the trip name, dates, who invited you and "You'll join as crew". Signed
out: "Create an account to join". Signed in: "Join trip". Expired or cancelled
invite: "This invite no longer works. Ask an admin for a new one."

---

## 8. Components

Reuse these. All live in `frontend/apps/web/src/components/`. [Built]

| Component | File | Notes |
| --- | --- | --- |
| `Button` | `ui/Button.tsx` | Variants `primary`, `secondary`, `ghost`, `danger`; sizes `sm`, `md`; optional `icon`. Disabled = 50% opacity. |
| `Card`, `SectionHeader`, `Badge`, `EmptyState` | `ui/Card.tsx` | Badge tones: `neutral`, `alpine`, `bonfire`, `pine`, `amber`, `violet`. |
| `Field`, `TextInput`, `Select`, `TextArea` | `ui/Field.tsx` | Label above, hint or error below (error in red). |
| `Avatar` | `ui/Avatar.tsx` | Initials on the traveller's colour. |
| `ProgressBar` | `ui/ProgressBar.tsx` | |
| `RoleBadge` | `RoleBadge.tsx` | Admin (bonfire, shield) or Crew (neutral). Use everywhere a person is shown. |
| `CrewRoles` | `crew/CrewRoles.tsx` | Members and admins card. |
| `ExpenseForm`, `ExpenseRow`, `BudgetPanel`, `SettleUpPanel` | `expenses/` | |
| `MapView` | `MapView.tsx` | Leaflet, lazy. |
| `CommentThread`, `ChecklistRow`, `ExportMenu` | | |
| `AppLayout`, `SoloLayout`, `PublicShell`, `RequireSignIn`, `TravellerSwitcher` | `layout/`, `pages/public/` | |

New components to add:
- `StepBar` and `StepForm` (step bar, fields, Back and Continue). [Built locally]
- `ChoiceGroup` (pick one of a few options as readable cards, not a
  dropdown). [Built locally]
- `ConfirmDialog` (a real `role="dialog"`, focus trapped, Escape cancels, focus
  returns to the trigger; used for every "Are you sure?" and the AI confirm).
  [Built locally] `Button` now passes a `ref` through React 19's
  `ComponentPropsWithRef` so the dialog can move focus.
- `AuthCard` (shared layout of the four sign-in screens). [Built locally]
- `Toast` with an optional Undo action. [To build, deliberately waits until
  the AI chat needs it]
- `AiDraftCard` (violet badge "AI draft", source chips, Confirm / Not now).
- `ChatPanel`, `MessageBubble`, `SourceChip`, `MentionPicker`.
- `AgreementStatus` (avatars with ticks for the money agreement).
- `OfflineBanner` with `useOnlineStatus`. [Built locally]

---

## 9. Notes for later: what the screens will need from the backend and AI

Not for the UI phase. These notes only say what shape of data the screens
expect, so the fake stores match what the backend will send later.

| Thing | Shape (simplified) | Tag |
| --- | --- | --- |
| Trip | `{ id, name, kind: 'solo' \| 'group', startDate, endDate, homeCurrency, createdBy }` | `kind` [Built locally; ADR-0021 still Proposed]; rest [Built] |
| Member | `{ id, name, shortName, initials, color, role: 'admin' \| 'crew', removed? }` | Roles in the web app [Built], backend later [Decided, ADR-0020] |
| Money | Integer minor units (paise), with a currency code | [Built, ADR-0001] |
| Expense | amount, paidBy, split rule (stored) and shares | [Built, ADR-0002] |
| Check-in | `{ id, at (ISO with offset), label, doneAt? }` | [Built in PR 8] |
| Trusted contact | `{ id, name, relation, email, seesPlan }` | [Built in PR 8] |
| Money agreement | `{ splitRule, perPersonEstimate, deposit, depositDue, optOutDate, dropoutRule, agreedBy: {memberId: at}, version }` | To build [Proposed] |

Dates are `YYYY-MM-DD`; instants are ISO strings with an offset. Show times in
the place's local time ("lands 10:25 Chandigarh time"). [Decided, roadmap 3.3]

Later, for the AI: the chat will call backend tools for balances and use
retrieval over the trip's notes and bookings (ADR-0019). In the UI phase, the
chat panel shows hand-written answers, like `prototype/` does.

---

## 10. Rules the code must keep

1. **Never do money maths in a component.** Use `lib/money.ts` and
   `lib/split.ts`. Format with `Intl` (`₹2,400`).
2. **The AI only drafts.** Every AI change goes through the confirm dialog.
3. **Roles are checked in one place** (`lib/roles.ts`). Components ask
   `canAddMembers`, `canMakeAdmin`, and so on; they never compare strings.
4. **Show by `trip.kind`, in the layout, not in every component.**
5. **Removing is not deleting.** Removed members keep their money history.
6. **Alerts: email only, to registered users, 15 minutes at most.**
7. **Booking references, phone numbers and policy numbers are never sent to
   the AI and never committed.**
8. **Offline first:** every change goes through the outbox (`sync/outbox.ts`).
9. **Accessibility:** WCAG 2.2 AA. Every icon-only button has an
   `aria-label`; focus is visible (`focus-visible:outline-2`); dialogs trap
   focus; colour is never the only signal (status dots have text too); touch
   targets at least 44 px on mobile.
10. **Words:** plain and friendly, sentence case, no jargon. Say what happens
    next ("Saving asks everyone to agree again").
11. **Tests:** every new rule gets a unit test (like `roles.test.ts`,
    `checkIns.test.ts`), every new screen a render test.

---

## 11. Features list with priority

| # | Feature | For | Priority | Status |
| --- | --- | --- | --- | --- |
| 1 | Opens signed out, Get started, solo or group choice | Everyone | P0 | [Decided] [Built] |
| 2 | Accounts: sign up and sign in by magic link | Everyone | P0 | [Decided] [Built locally, fake sending, ADR-0022]; real emails after the UI phase |
| 3 | Demos with no account | Visitors | P0 | [Decided] [Built] |
| 4 | Admin and crew roles, WhatsApp style | Groups | P0 | [Decided] [Built in web app]; backend to build |
| 5 | Create a group trip and invite crew | Groups | P0 | [Built locally, ADR-0023]; joining by invite to build, method [Open] |
| 6 | **Money agreement with dropout rules** | Groups | P0 | [Decided: first] Written during trip creation [Built locally]; the page to read and edit it to build |
| 7 | Expenses, splits, settle up | Groups | P0 | [Built] |
| 8 | Itinerary with Plan B, bookings, checklists | Groups | P0 | [Built] |
| 9 | Solo setup and solo Today | Solo | P0 | [Built in PR 8] and [Built locally]; reconcile, section 15 |
| 10 | **Check-ins with email alerts within 15 minutes** | Solo, groups | P0 | [Decided] UI built in PR 8; real sending after the UI phase |
| 11 | Emergency card | Solo, groups | P1 | [Built in PR 8] |
| 12 | Arrival plans with fair fares | Solo | P1 | [Built in PR 8] |
| 13 | Budget for one and the solo tax | Solo | P1 | [Built in PR 8] |
| 14 | Meet people: hostel and guide-run plans only | Solo | P1 | [Decided] [Built in PR 8] |
| 15 | Ask Caravan AI chat (drafts, confirm, undo) | Both | P1 | [Decided] prototype built; UI in the real app to build with canned answers |
| 16 | Bring a friend: solo becomes group | Solo | P1 | [Decided] [Built in PR 8 demo] |
| 17 | **Private budget comfort range** | Groups | P2 | [Decided: after the agreement] |
| 18 | Polls with a deadline | Groups | P2 | Idea |
| 19 | Share the planning (job owners) | Groups | P2 | Idea |
| 20 | Free time blocks | Groups | P2 | Idea |
| 21 | Check-ins when someone splits off from the group | Groups | P2 | Idea |
| 22 | Account page, data export and delete | Everyone | P2 | To build |
| 24 | My trips: every trip, solo and group, with the one thing each needs | Everyone | P0 | [Built locally, ADR-0023] |
| 23 | Mobile app | Everyone | Later | [Decided: web first] |

---

## 12. Build order for the IDE

All of these run on local demo data and fake stores in this phase.

0. **First, put Utkarsh's local work under git and reconcile it with PR 8**
   (section 15). Nothing below should start on a copy that is not in git.
1. ~~Pull routes into `src/routes.ts`; add `OfflineBanner`, `ConfirmDialog`,
   `StepBar`.~~ Done locally. `Toast` waits for the AI chat.
2. ~~Sign-up, sign-in, check-your-email, callback screens (7.4) against a fake
   auth store.~~ Done locally.
3. ~~My trips (7.5) and Create group trip (7.6).~~ Done locally.
4. Money agreement page (7.10) and its Overview card. **Next.** Editing clears
   everyone's tick.
5. Decide how someone joins a trip, then build Join an invite (7.21).
   Suggestion on file: a link.
6. Per-trip routes under `/trips/:tripId/...`, so a created group trip opens
   its own pages instead of the demo. `routes.ts` was built for this.
7. Ask Caravan panel in the real app (7.19), using the prototype's ten states
   and canned answers. This is where `Toast` with Undo is built.
8. Account page (7.20).
9. Private budget comfort range.

Then, once the UI and flows are agreed: backend accounts and roles, real
check-in emails, and the AI (section 9).

After each step: `pnpm -C frontend typecheck`, `pnpm -C frontend test`,
`pnpm -C frontend build`, and check light and dark mode at 375 px and 1280 px.
Headless Chrome will not go below about 480 px wide, so do the 375 px check
in your browser's device toolbar. The local work was checked at 1280 px only;
a 375 px pass is still owed.

---

## 13. Still open (do not decide these in code)

| Question | Where it came from | Suggestion so far |
| --- | --- | --- |
| Is a solo trip stored as a group of one? | ADR-0021 (PR 8) | Yes (ADR-0021's suggestion); not answered yet |
| Which solo version to keep: PR 8's or the one built locally | Section 15 | Utkarsh to choose |
| Add "Continue with Google" next to the magic link? | Product roadmap 4.3 | Later, if at all |
| What onboarding asks after the first sign-in | Utkarsh, 18 Dec ("onboarding later") | Only what sections 6.3 and 6.4 list |
| How does someone join a trip: link, code or phone? | ADR-0020 | Link |
| Can crew leave a trip? What if the last admin leaves? | ADR-0020 | Last admin picks a new admin first |
| Must a solo traveller's contact make an account to get alerts? | `SOLO_AND_GROUP_TRAVEL.md` | Yes, because alerts go only to registered users |
| Which free email sender sends the alerts | ADR-0021 | After the UI phase |
| Multi-trip routes under `/trips/:tripId` | This file | Yes, when My trips is built |

---

## 14. Built today vs to build (21 Dec 2026)

**In `main` now:** Get started (`/welcome`), group start with demo sign-in,
admin and crew roles on the Crew page, all group trip pages, the Python
backend (no accounts or roles yet), the AI chat prototype in `prototype/`.

**In PR 8 (still open on GitHub on 21 Dec; arrives in `main` when merged):**
the solo or group question (`/start`), solo start, solo setup and all solo
pages (Today, Safety, Money, Getting around, Meet people), check-ins with the
15 minute rule, ADR-0021, `docs/SOLO_AND_GROUP_TRAVEL.md`.

**Built locally, on Utkarsh's laptop, not in git yet (18 to 21 Dec):**
`src/routes.ts`; `ConfirmDialog`, `OfflineBanner`, `StepBar`, `StepForm`,
`ChoiceGroup`, `AuthCard`; sign-in by emailed link (`/signup`, `/signin`,
`/signin/check-email`, `/auth/callback`, fake sending); `/start` with
`/start/solo` and `/start/group`; `/solo/setup`, `/solo`, `SoloLayout`,
`lib/checkIns.ts`; `/trips/new` with the money agreement inside; `/trips` My
trips. His report: typecheck, build and lint pass, and 163 tests pass across
12 files.

**Not built yet:** solo Safety, Money, Getting around and Meet people outside
PR 8; `Toast` with Undo; per-trip routes; joining by invite (`/join/:code`);
the standalone money agreement page; private budgets; the AI chat in the real
app; the account page; sending real emails (links and alerts); accounts and
roles in the backend.

---

## 15. Two solo versions, and getting the local work into git

**The local copy is not a git repository.** Utkarsh's working folder has no
`.git`, so none of the work in section 14's "Built locally" list is saved in
version control or on GitHub yet. Until it is, one lost laptop loses it, and
nobody else can build on it.

**PR 8 was never in that copy.** The local solo work was written fresh from
this file, not from PR 8. Both versions use some of the same file names, so
they will clash when both reach `main`:

| Same job | PR 8 (open on GitHub) | Built locally |
| --- | --- | --- |
| Solo or group question | `pages/public/ChooseTripKind.tsx` | the `/start` page |
| Solo start | `pages/public/SoloStart.tsx` | the `/start/solo` page |
| Solo setup | `pages/solo/SoloSetup.tsx` | the `/solo/setup` page, built on `StepForm` |
| Solo home | `pages/solo/SoloToday.tsx` | the `/solo` page |
| Solo frame | `components/layout/SoloLayout.tsx` | `SoloLayout` (same name) |
| Check-in rule | `lib/checkIns.ts` | `lib/checkIns.ts` (same name, same 15-minute rule) |
| Solo pages only PR 8 has | `SoloSafety`, `SoloMoney`, `SoloGettingAround`, `SoloMeet`, `soloMoney.ts`, `useSoloStore.ts`, `types/solo.ts`, `data/soloTrip.ts` | not built |
| Docs only PR 8 has | ADR-0021, `docs/SOLO_AND_GROUP_TRAVEL.md` | none |

[Open] Which to keep is Utkarsh's call. A simple path: push the local work
first on its own branch, then bring in the four solo pages and the docs that
only PR 8 has, keeping the local `/start`, setup, home, layout and
`checkIns.ts`, and close PR 8. Whichever way, ADR-0021 needs a line saying
which files are the real ones.

**Old data in MongoDB.** The local Mongo volume still held trips written by
the old Java backend (members keyed by `_id`, not `id`), which made every trip
request fail with `KeyError: 'id'`. The Python seeder only seeds when no trip
exists, so it did not replace them. Fix: back up and drop the `caravan`
database, then restart the API so it seeds its own demo trip. See
`backend/README.md`.
