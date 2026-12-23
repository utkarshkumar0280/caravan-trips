import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/useAuthStore'
import { routes } from '../../routes'

/**
 * The door to the pages that need a real account, as opposed to the demo
 * trip's pretend sign-in (RequireSignIn). Nobody signed in goes to the sign-in
 * page, and we remember where they were heading.
 */
export function RequireAccount() {
  const account = useAuthStore((s) => s.account)
  const location = useLocation()

  if (!account) return <Navigate to={routes.signIn} replace state={{ from: location.pathname }} />
  return <Outlet />
}
