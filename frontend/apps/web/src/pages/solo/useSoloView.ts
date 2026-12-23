import { useSearchParams } from 'react-router-dom'
import { soloDemo, type SoloTrip } from '../../data/soloTrip'
import { useSoloDemo } from '../../store/useSoloDemo'
import { useTripsStore, type SavedTrip } from '../../store/useTripsStore'
import { routes, type soloPages } from '../../routes'

/**
 * Which solo trip a page is about. Every solo page shows one of three:
 *
 * - **demo**: Rishikesh, for everyone. Made-up fares, a made-up clock.
 * - **tried**: one you set up with no account. It lives on this device.
 * - **yours**: a real one, saved on the server.
 *
 * Only the demo has made-up content. A real trip must never show an invented
 * fare or say that someone was told you are safe.
 */
export interface SoloView {
  kind: 'demo' | 'tried' | 'yours'
  trip: SoloTrip
  /** The saved trip behind it, for changing things. Only when it is yours. */
  yours?: SavedTrip
  /** The address of one of its pages, or of its Today page. */
  linkTo: (page?: (typeof soloPages)[keyof typeof soloPages]) => string
}

export interface SoloPageProps {
  trip?: SavedTrip
}

export function useSoloView(yours: SavedTrip | undefined): SoloView {
  const [params] = useSearchParams()
  const tried = useTripsStore((s) => s.trips).find((t) => t.id === params.get('trip'))
  const demoContacts = useSoloDemo((s) => s.contacts)

  const saved = yours ?? tried
  const base = yours ? routes.trip(yours.id) : routes.solo
  const search = !yours && tried ? `?trip=${tried.id}` : ''
  const linkTo: SoloView['linkTo'] = (page) => `${base}${page ? `/${page}` : ''}${search}`

  if (!saved) return { kind: 'demo', trip: { ...soloDemo, contacts: demoContacts }, linkTo }
  return {
    kind: yours ? 'yours' : 'tried',
    yours,
    linkTo,
    trip: {
      ...soloDemo,
      destination: saved.destination,
      startDate: saved.startDate,
      endDate: saved.endDate,
      style: saved.style ?? soloDemo.style,
      contacts: saved.contacts ?? [],
      checkIn: saved.checkIn ?? soloDemo.checkIn,
      today: [],
      stay: '',
    },
  }
}
