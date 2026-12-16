import type { Booking, PrivateRefs, TripData } from '../types/trip'
import seed from './trip.json'

/**
 * Booking references (PNRs, confirmation codes, the driver's number) are kept
 * out of the repo. If `private.local.json` exists it is merged into the
 * matching booking's details here, at load time only.
 */
const privateModules = import.meta.glob<{ default: PrivateRefs }>('./private.local.json', {
  eager: true,
})

const privateRefs: PrivateRefs = Object.values(privateModules)[0]?.default ?? {}

export const hasPrivateRefs = Object.keys(privateRefs).some((key) => !key.startsWith('_'))

function withPrivateDetails(booking: Booking): Booking {
  const extra = booking.refKey ? privateRefs[booking.refKey] : undefined
  if (!extra?.length) return booking
  return { ...booking, details: [...booking.details, ...extra] }
}

export function loadTrip(): TripData {
  const data = seed as unknown as TripData
  return { ...data, bookings: data.bookings.map(withPrivateDetails) }
}

export const tripSeed = loadTrip()
