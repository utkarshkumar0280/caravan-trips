import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { useSoloDemo } from '../store/useSoloDemo'

// jsdom has no layout engine, so Leaflet and Recharts cannot measure anything.
// Both are replaced with inert stand-ins; the tests here are about whether the
// pages render and the numbers are right, not about pixels.
vi.mock('react-leaflet', () => {
  const passthrough = ({ children }: { children?: unknown }) => children ?? null
  return {
    MapContainer: passthrough,
    TileLayer: () => null,
    Polyline: () => null,
    CircleMarker: passthrough,
    Tooltip: passthrough,
    useMap: () => ({ fitBounds: () => {} }),
  }
})

vi.mock('recharts', () => {
  const passthrough = ({ children }: { children?: unknown }) => children ?? null
  return {
    ResponsiveContainer: passthrough,
    PieChart: passthrough,
    Pie: () => null,
    Cell: () => null,
    Tooltip: () => null,
    Legend: () => null,
  }
})

// jsdom has no viewport to scroll.
window.scrollTo = () => {}

globalThis.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as typeof globalThis.matchMedia

afterEach(() => {
  cleanup()
  useSoloDemo.getState().reset()
  localStorage.clear()
  sessionStorage.clear()
})
