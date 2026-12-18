import { CalendarDays, CloudOff, Compass, LayoutDashboard, ListChecks, Sparkles, Ticket, Users, Wallet } from 'lucide-react'
import { crew, me, trip } from '../data'
import { Avatar, Badge } from './ui'

/* The left sidebar and the top bar. They look the same on every screen. */

const nav = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Itinerary', icon: CalendarDays },
  { label: 'Expenses', icon: Wallet },
  { label: 'Checklists', icon: ListChecks },
  { label: 'Crew', icon: Users },
  { label: 'Bookings', icon: Ticket },
]

export function Sidebar({ offline }: { offline: boolean }) {
  return (
    <aside className="sidebar">
      <div className="logo">
        <span className="logo-mark">
          <Compass size={20} />
        </span>
        <span className="display">Caravan Trips</span>
      </div>

      <div className="trip-switch">
        <span className="eyebrow">Current trip</span>
        <strong>{trip.name}</strong>
        <span className="muted small">
          {trip.dates} · {crew.length} people
        </span>
      </div>

      {/* Only Overview is part of this prototype, so the other items do nothing. */}
      <nav className="nav">
        {nav.map(({ label, icon: Icon }) => (
          <div key={label} className={`nav-item${label === 'Overview' ? ' active' : ''}`}>
            <Icon size={18} />
            <span>{label}</span>
            {label === 'Bookings' && <Badge tone="warn">{trip.toBook} open</Badge>}
          </div>
        ))}
      </nav>

      <div className="grow" />

      {offline && (
        <div className="sync-note">
          <CloudOff size={16} />
          <span>Offline · 1 change waiting to send</span>
        </div>
      )}

      <div className="me">
        <Avatar p={me} size={34} />
        <div>
          <strong>{me.short}</strong>
          <div className="muted small">Trip organiser</div>
        </div>
      </div>
    </aside>
  )
}

type TopBarProps = { chatOpen: boolean; offline: boolean; onAsk: () => void }

export function TopBar({ chatOpen, offline, onAsk }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-title">
        <h1 className="display">Overview</h1>
        <span className="muted small">
          {trip.today} · {trip.daysToGo} days to go
        </span>
      </div>
      {offline && <Badge tone="warn">Offline</Badge>}
      <div className="crew-stack">
        {crew.map((p) => (
          <Avatar key={p.id} p={p} size={30} />
        ))}
      </div>
      {/* Entry point 1. Hidden while the chat is open, because the panel is already there. */}
      {!chatOpen && (
        <button type="button" className="ask-btn" onClick={onAsk}>
          <Sparkles size={16} />
          Ask Caravan
          <kbd>Ctrl K</kbd>
        </button>
      )}
    </header>
  )
}
