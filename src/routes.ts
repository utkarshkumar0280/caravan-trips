/**
 * Every path the app knows, in one place.
 *
 * Today a single trip lives at the top level (/expenses, /crew). Once there is
 * more than one real trip these move under /trips/:tripId/..., and this file is
 * the only place that has to change.
 */
export const routes = {
  // Open to everyone.
  welcome: '/welcome',
  start: '/start',
  startSolo: '/start/solo',
  startGroup: '/start/group',
  signUp: '/signup',
  signIn: '/signin',
  checkEmail: '/signin/check-email',
  authCallback: '/auth/callback',

  // Needs an account.
  trips: '/trips',
  newTrip: '/trips/new',

  // The solo trip. Open to everyone while it runs on the demo.
  solo: '/solo',
  soloSetup: '/solo/setup',

  // The trip itself.
  overview: '/',
  itinerary: '/itinerary',
  day: (dayId: string) => `/itinerary/${dayId}`,
  expenses: '/expenses',
  checklists: '/checklists',
  crew: '/crew',
  bookings: '/bookings',
} as const

/**
 * `<Route path>` wants the path without the leading slash, because it is
 * matched relative to its parent.
 */
export function routePath(path: string): string {
  return path.replace(/^\//, '')
}
