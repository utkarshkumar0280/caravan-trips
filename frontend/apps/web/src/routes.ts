/**
 * Every path the app knows, in one place.
 *
 * Your own trips live under /trips/:tripId. The demo trip lives at the top level
 * (/expenses, /crew), and shows the same screens with made-up data.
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
  assistants: '/assistants',
  trip: (tripId: string) => `/trips/${tripId}`,
  safetyLink: (code: string) => `/safety/${code}`,
  tripSafety: (tripId: string) => `/trips/${tripId}/safety`,
  tripPlan: (tripId: string) => `/trips/${tripId}/plan`,
  tripBookings: (tripId: string) => `/trips/${tripId}/bookings`,
  tripChecklists: (tripId: string) => `/trips/${tripId}/checklists`,
  tripExpenses: (tripId: string) => `/trips/${tripId}/expenses`,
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
