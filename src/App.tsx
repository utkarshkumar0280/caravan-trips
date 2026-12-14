import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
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
 * HashRouter rather than BrowserRouter: GitHub Pages serves static files and
 * would 404 on a deep link like /expenses after a refresh.
 */
export default function App() {
  return (
    <HashRouter>
      <Routes>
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
      </Routes>
    </HashRouter>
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
