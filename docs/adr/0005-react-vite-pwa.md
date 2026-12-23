# ADR-0005: Keep the React and Vite web app, as a PWA

- Status: Accepted by Utkarsh on Dec 18 2026 (merged in PR 1), built
- Code: `frontend/apps/web`

## Context
A working React 19 + Vite + TypeScript prototype already exists. Rewriting it
in another framework would cost weeks and teach less than building on it.

## Decision
- Keep React, Vite, Tailwind and Zustand, in a pnpm workspace under `frontend/`.
- Make it an installable PWA with `vite-plugin-pwa`; the service worker caches
  the built files, and trip data lives in IndexedDB.
- Use clean URLs (`BrowserRouter`) instead of `#/` links. The server sends
  `index.html` for any unknown path: nginx with `try_files`, GitHub Pages with
  a `404.html` copy.
- In Docker, nginx serves the app and forwards `/api` to the API, so they
  share an origin and need no CORS.

## Consequences
- `vite.config.ts` `base` is `/` by default; set `BASE_PATH` for a sub-path.

## What would change it
Search engine traffic that needs server rendering.

## Update, Dec 21 2026: every route path in one file
Utkarsh added `frontend/apps/web/src/routes.ts` on his laptop
(in this repository since Dec 23). It holds every path in the app, with a `day(dayId)` helper
for itinerary days and a `routePath` that drops the leading slash for
`<Route path>`. About ten files that typed paths by hand now import them from
there. Why: when trips get their own pages under `/trips/:tripId/...`, the
change happens in one file instead of a hunt through the code. Rule from now
on: never type a route path as a string in a component; import it from
`routes.ts`.

Also: the web app needs Node 22.12 or newer (`engines` in
`frontend/package.json`). On a machine whose default Node is older, run
`nvm use 22` in each terminal first.
