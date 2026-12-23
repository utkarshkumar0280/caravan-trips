import { useEffect, useMemo } from 'react'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { LatLngBoundsExpression, LatLngTuple } from 'leaflet'
import { trip } from '../store/useTripStore'
import { getPlace } from '../store/selectors'
import { cx } from '../lib/cx'

/**
 * The whole route, with the selected day's leg highlighted. Uses circle
 * markers rather than Leaflet's default pin so there are no image assets to
 * resolve through the bundler.
 */
interface MapViewProps {
  /** Places drawn as the highlighted leg. Falls back to the full route. */
  highlightPlaceIds?: string[]
  focusPlaceId?: string | null
  onSelectPlace?: (placeId: string) => void
  className?: string
}

const FULL_ROUTE = [
  'chandigarh',
  'kiratpur',
  'bilaspur',
  'mandi',
  'aut',
  'bhuntar',
  'jari',
  'kasol',
  'manikaran',
  'barshaini',
  'tosh',
]

const MANALI_LEG = ['bhuntar', 'kullu', 'manali', 'old-manali', 'solang', 'atal-tunnel', 'sissu']

export function MapView({ highlightPlaceIds, focusPlaceId, onSelectPlace, className }: MapViewProps) {
  const highlight = useMemo(
    () =>
      (highlightPlaceIds ?? [])
        .map((id) => getPlace(id))
        .filter((place): place is NonNullable<typeof place> => Boolean(place)),
    [highlightPlaceIds],
  )

  const highlightIds = useMemo(() => new Set(highlight.map((place) => place.id)), [highlight])

  const line = (ids: string[]): LatLngTuple[] =>
    ids
      .map((id) => getPlace(id))
      .filter((place): place is NonNullable<typeof place> => Boolean(place))
      .map((place) => [place.lat, place.lon])

  const bounds: LatLngBoundsExpression =
    highlight.length > 1
      ? highlight.map((place): LatLngTuple => [place.lat, place.lon])
      : [
          [30.5, 76.4],
          [32.6, 77.6],
        ]

  return (
    <div className={cx('overflow-hidden rounded-card border border-alpine-100 dark:border-slate-800', className)}>
      <MapContainer
        center={[31.7, 77.1]}
        zoom={8}
        scrollWheelZoom={false}
        attributionControl={false}
        className="h-full w-full"
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap"
        />

        {/* The base route, drawn faintly behind everything else. */}
        <Polyline positions={line(FULL_ROUTE)} pathOptions={{ color: '#8fbcda', weight: 3, opacity: 0.55 }} />
        <Polyline positions={line(MANALI_LEG)} pathOptions={{ color: '#8fbcda', weight: 3, opacity: 0.55 }} />

        {highlight.length > 1 ? (
          <Polyline
            positions={line(highlight.map((place) => place.id))}
            pathOptions={{ color: '#f96412', weight: 4 }}
          />
        ) : null}

        {trip.places.map((place) => {
          const active = highlightIds.has(place.id)
          const focused = focusPlaceId === place.id
          return (
            <CircleMarker
              key={place.id}
              center={[place.lat, place.lon]}
              radius={focused ? 9 : active ? 7 : 4}
              pathOptions={{
                color: focused ? '#c23409' : active ? '#f96412' : '#246494',
                fillColor: focused ? '#f96412' : active ? '#fb8438' : '#8fbcda',
                fillOpacity: active || focused ? 0.95 : 0.6,
                weight: 2,
              }}
              eventHandlers={onSelectPlace ? { click: () => onSelectPlace(place.id) } : undefined}
            >
              <Tooltip direction="top" offset={[0, -6]}>
                <span className="font-medium">{place.name}</span>
                {place.altitude ? (
                  <span className="text-slate-500"> · {place.altitude} m</span>
                ) : null}
              </Tooltip>
            </CircleMarker>
          )
        })}

        <FitBounds bounds={bounds} />
      </MapContainer>
    </div>
  )
}

function FitBounds({ bounds }: { bounds: LatLngBoundsExpression }) {
  const map = useMap()
  useEffect(() => {
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 11 })
  }, [map, bounds])
  return null
}
