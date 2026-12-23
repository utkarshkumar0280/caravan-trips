import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useTripStore } from '../../store/useTripStore'
import { routes } from '../../routes'

/**
 * The door to the trip pages. Nobody signed in? You go to the Get started
 * page, and we remember where you were heading so sign-in can send you back.
 * Someone an admin removed from the trip is signed out and sent there too.
 */
export function RequireSignIn() {
  const currentUserId = useTripStore((s) => s.currentUserId)
  const wasRemoved = useTripStore((s) => !!s.currentUserId && s.removed.includes(s.currentUserId))
  const signOut = useTripStore((s) => s.signOut)
  const location = useLocation()

  useEffect(() => {
    if (wasRemoved) signOut()
  }, [wasRemoved, signOut])

  if (!currentUserId || wasRemoved)
    return <Navigate to={routes.welcome} replace state={{ from: location.pathname }} />
  return <Outlet />
}
