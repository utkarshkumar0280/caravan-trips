import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useTripStore } from '../../store/useTripStore'

/**
 * The door to the trip pages. Nobody signed in? You go to the Get started
 * page, and we remember where you were heading so sign-in can send you back.
 */
export function RequireSignIn() {
  const currentUserId = useTripStore((s) => s.currentUserId)
  const location = useLocation()
  if (!currentUserId) return <Navigate to="/welcome" replace state={{ from: location.pathname }} />
  return <Outlet />
}
