import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { RequireSignIn } from './components/layout/RequireSignIn'
import { GetStarted } from './pages/public/GetStarted'
import { Start } from './pages/public/Start'
import { Overview } from './pages/Overview'
import { Checklists } from './pages/Checklists'
import { Crew } from './pages/Crew'
import { Bookings } from './pages/Bookings'
import { NotFound } from './pages/NotFound'

// Leaflet and Recharts are the two heavy dependencies. Loading their pages on
// demand keeps the first paint light on a hotel wifi connection.
const Itinerary = lazy(() => import('./pages/Itinerary').then((m) => ({ default: m.Itinerary })))
const Expenses = lazy(() => import('./pages/Expenses').then((m) => ({ default: m.Expenses })))

/**
 * Clean URLs such as /expenses (ADR-005). A refresh on a deep link works
 * because the server answers every unknown path with index.html: nginx does
 * it with try_files, and the build writes a 404.html copy for GitHub Pages.
 * The basename follows Vite's `base`, so the app also works under a sub-path.
 *
 * Two kinds of pages: /welcome and /start are open to everyone. Everything
 * else is a trip page and sits behind RequireSignIn, which sends anyone who
 * is not signed in to /welcome (the Get started page).
 */
export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="welcome" element={<GetStarted />} />
        <Route path="start" element={<Start />} />
        <Route element={<RequireSignIn />}>
          <Route element={<AppLayout />}>
            <Route index element={<Overview />} />
            <Route
              path="itinerary"
              element={
                <Loading>
                  <Itinerary />
                </Loading>
              }
            />
            <Route
              path="itinerary/:dayId"
              element={
                <Loading>
                  <Itinerary />
                </Loading>
              }
            />
            <Route
              path="expenses"
              element={
                <Loading>
                  <Expenses />
                </Loading>
              }
            />
            <Route path="checklists" element={<Checklists />} />
            <Route path="crew" element={<Crew />} />
            <Route path="bookings" element={<Bookings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

function Loading({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24 text-sm text-slate-400">
          Loading...
        </div>
      }
    >
      {children}
    </Suspense>
  )
}
