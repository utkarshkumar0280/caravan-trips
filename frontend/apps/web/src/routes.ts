/**
 * Every path the app knows, in one place.
 *
 * Your own trips live under /trips/:tripId. The demo trip still lives at the top
 * level (/expenses, /crew). Those pages move under /trips/:tripId/... when days,
 * bookings and expenses are saved on the server (step 7 of docs/BUILD_PLAN.md).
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
  join: (code: string) => `/join/${code}`,

  // Needs an account.
  trips: '/trips',
  newTrip: '/trips/new',
  trip: (tripId: string) => `/trips/${tripId}`,
  agreement: (tripId: string) => `/trips/${tripId}/money-agreement`,

  // The solo trip. Open to everyone while it runs on the demo.
  solo: '/solo',
  soloSetup: '/solo/setup',

  // The demo trip.
  overview: '/',
  itinerary: '/itinerary',
  day: (dayId: string) => `/itinerary/${dayId}`,
  expenses: '/expenses',
  checklists: '/checklists',
  crew: '/crew',
  bookings: '/bookings',
} as const

/** The pages of a solo trip, after the trip's own address or after /solo in the demo. */
export const soloPages = {
  safety: 'safety',
  money: 'money',
  gettingAround: 'getting-around',
  people: 'people',
} as const

/**
 * `<Route path>` wants the path without the leading slash, because it is
 * matched relative to its parent.
 */
export function routePath(path: string): string {
  return path.replace(/^\//, '')
}
