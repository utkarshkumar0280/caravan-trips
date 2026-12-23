import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { RequireSignIn } from './components/layout/RequireSignIn'
import { RequireAccount } from './components/layout/RequireAccount'
import { GetStarted } from './pages/public/GetStarted'
import { ChooseTripKind } from './pages/public/ChooseTripKind'
import { StartSolo } from './pages/public/StartSolo'
import { StartGroup } from './pages/public/StartGroup'
import { SignUp } from './pages/public/SignUp'
import { SignIn } from './pages/public/SignIn'
import { CheckEmail } from './pages/public/CheckEmail'
import { AuthCallback } from './pages/public/AuthCallback'
import { JoinTrip } from './pages/public/JoinTrip'
import { SafetyLink } from './pages/public/SafetyLink'
import { MyTrips } from './pages/MyTrips'
import { CreateTrip } from './pages/CreateTrip'
import {
  SoloTripPage,
  TripAgreementPage,
  TripExpensesPage,
  TripInsidePage,
  TripPage,
  TripSafetyPage,
} from './pages/trip/TripPage'
import { TripBookings } from './pages/trip/TripBookings'
import { TripChecklists } from './pages/trip/TripChecklists'
import { TripPlan } from './pages/trip/TripPlan'
import { SoloSetup } from './pages/solo/SoloSetup'
import { SoloToday } from './pages/solo/SoloToday'
import { SoloSafety } from './pages/solo/SoloSafety'
import { SoloMoney } from './pages/solo/SoloMoney'
import { SoloGettingAround } from './pages/solo/SoloGettingAround'
import { SoloPeople } from './pages/solo/SoloPeople'
import { WakingUp } from './components/ui/WakingUp'
import { routePath, routes, soloPages } from './routes'
import { Overview } from './pages/Overview'
import { Checklists } from './pages/Checklists'
import { Crew } from './pages/Crew'
import { Assistants } from './pages/Assistants'
import { Bookings } from './pages/Bookings'
import { NotFound } from './pages/NotFound'

// Leaflet and Recharts are the two heavy dependencies. Loading their pages on
// demand keeps the first paint light on a hotel wifi connection.
const Itinerary = lazy(() => import('./pages/Itinerary').then((m) => ({ default: m.Itinerary })))
const Expenses = lazy(() => import('./pages/Expenses').then((m) => ({ default: m.Expenses })))

/** The same four pages for the demo under /solo, and for your own trip under /trips/:tripId. */
/** Safety is not here: group trips have it too. */
const SOLO_PAGES = [
  { path: soloPages.money, page: SoloMoney },
  { path: soloPages.gettingAround, page: SoloGettingAround },
  { path: soloPages.people, page: SoloPeople },
] as const

/**
 * Clean URLs such as /expenses (ADR-005). A refresh on a deep link works
 * because the server answers every unknown path with index.html: nginx does
 * it with try_files, and the build writes a 404.html copy for GitHub Pages.
 * The basename follows Vite's `base`, so the app also works under a sub-path.
 *
 * Three kinds of pages. The welcome, start and sign-in pages are open to
 * everyone. /trips needs a real account, so it sits behind RequireAccount, and
 * your own trips open under it. Everything else is a page of the demo trip
 * behind RequireSignIn, which sends anyone who is not signed in to /welcome
 * (the Get started page).
 *
 * Every path comes from routes.ts.
 */
export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path={routePath(routes.welcome)} element={<GetStarted />} />
        <Route path={routePath(routes.start)} element={<ChooseTripKind />} />
        <Route path={routePath(routes.startSolo)} element={<StartSolo />} />
        <Route path={routePath(routes.startGroup)} element={<StartGroup />} />
        <Route path={routePath(routes.signUp)} element={<SignUp />} />
        <Route path={routePath(routes.signIn)} element={<SignIn />} />
        <Route path={routePath(routes.checkEmail)} element={<CheckEmail />} />
        <Route path={routePath(routes.authCallback)} element={<AuthCallback />} />
        <Route path={routePath(routes.join(':code'))} element={<JoinTrip />} />
        <Route path={routePath(routes.safetyLink(':code'))} element={<SafetyLink />} />

        {/* The solo trip runs on demo data, so it needs no account yet. */}
        <Route path={routePath(routes.soloSetup)} element={<SoloSetup />} />
        <Route path={routePath(routes.solo)} element={<SoloToday />} />
        <Route path={routePath(`${routes.solo}/${soloPages.safety}`)} element={<SoloSafety />} />
        {SOLO_PAGES.map(({ path, page: Page }) => (
          <Route key={path} path={routePath(`${routes.solo}/${path}`)} element={<Page />} />
        ))}

        <Route element={<RequireAccount />}>
          <Route path={routePath(routes.trips)} element={<MyTrips />} />
          <Route path={routePath(routes.newTrip)} element={<CreateTrip />} />
          <Route path={routePath(routes.assistants)} element={<Assistants />} />
          <Route path={routePath(routes.trip(':tripId'))} element={<TripPage />} />
          <Route path={routePath(routes.agreement(':tripId'))} element={<TripAgreementPage />} />
          <Route
            path={routePath(routes.tripExpenses(':tripId'))}
            element={
              <Loading>
                <TripExpensesPage />
              </Loading>
            }
          />
          <Route path={routePath(routes.tripSafety(':tripId'))} element={<TripSafetyPage />} />
          <Route
            path={routePath(routes.tripPlan(':tripId'))}
            element={<TripInsidePage page={TripPlan} />}
          />
          <Route
            path={routePath(routes.tripBookings(':tripId'))}
            element={<TripInsidePage page={TripBookings} />}
          />
          <Route
            path={routePath(routes.tripChecklists(':tripId'))}
            element={<TripInsidePage page={TripChecklists} />}
          />
          {SOLO_PAGES.map(({ path, page }) => (
            <Route
              key={path}
              path={routePath(`${routes.trip(':tripId')}/${path}`)}
              element={<SoloTripPage page={page} />}
            />
          ))}
        </Route>
        <Route element={<RequireSignIn />}>
          <Route element={<AppLayout />}>
            <Route index element={<Overview />} />
            <Route
              path={routePath(routes.itinerary)}
              element={
                <Loading>
                  <Itinerary />
                </Loading>
              }
            />
            <Route
              path={routePath(routes.day(':dayId'))}
              element={
                <Loading>
                  <Itinerary />
                </Loading>
              }
            />
            <Route
              path={routePath(routes.expenses)}
              element={
                <Loading>
                  <Expenses />
                </Loading>
              }
            />
            <Route path={routePath(routes.checklists)} element={<Checklists />} />
            <Route path={routePath(routes.crew)} element={<Crew />} />
            <Route path={routePath(routes.bookings)} element={<Bookings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
      <WakingUp />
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
