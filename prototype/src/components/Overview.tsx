import { ChevronRight, Clock, MapPin, Sparkles, Wallet } from 'lucide-react'
import { days, inr, newDinner, trip } from '../data'
import { Badge, Button, Card } from './ui'

/*
  The trip overview page. It stays in place while the chat is open,
  so you can read the answer and the page side by side.
*/

type Props = { dinnerAdded: boolean; onAskBookings: () => void }

export function Overview({ dinnerAdded, onAskBookings }: Props) {
  const spent = trip.spent + (dinnerAdded ? newDinner.amount : 0)

  return (
    <div className="content">
      <div className="grid-2">
        <Card className="hero">
          <span className="eyebrow light">{trip.tagline}</span>
          <h2 className="display">{trip.name}</h2>
          <p>
            {trip.dates} · starts in <strong>{trip.daysToGo} days</strong>
          </p>
          <div className="hero-stats">
            <div>
              <strong>8</strong>
              <span>days</span>
            </div>
            <div>
              <strong>{trip.booked}</strong>
              <span>booked</span>
            </div>
            <div>
              <strong>{trip.toBook}</strong>
              <span>to book</span>
            </div>
          </div>
        </Card>

        <Card className={dinnerAdded ? 'flash' : ''}>
          <div className="card-head">
            <Wallet size={18} />
            <span>Money</span>
          </div>
          <div className="big-number">{inr(spent)}</div>
          <p className="muted small">Total of paid and planned costs for the crew</p>
          {dinnerAdded && <Badge tone="good">+ {inr(newDinner.amount)} dinner, just now</Badge>}
        </Card>
      </div>

      <div className="grid-2">
        {/* Entry point 2: a nudge that opens the chat already on the right topic. */}
        <Card className="nudge">
          <div className="card-head">
            <Sparkles size={18} />
            <span>Caravan noticed</span>
          </div>
          <p>
            <strong>{trip.toBook} bookings are still open.</strong> Good winter drivers in Kullu are booked out by mid-December,
            so the taxi matters most.
          </p>
          <Button kind="primary" onClick={onAskBookings} icon={<Sparkles size={15} />}>
            Ask about bookings
          </Button>
        </Card>

        <Card>
          <div className="card-head">
            <Clock size={18} />
            <span>Next up</span>
          </div>
          <p>
            <strong>Day 1 · Mon 21 Dec</strong>
          </p>
          <p className="muted">Everyone meets in Chandigarh, then the drive to Kasol.</p>
          <p className="muted small">
            <MapPin size={13} /> Chandigarh → Kasol
          </p>
        </Card>
      </div>

      <Card className="plan">
        <div className="plan-head">
          <strong>The plan, day by day</strong>
          <a href="#/w01" className="link">
            Open itinerary <ChevronRight size={14} />
          </a>
        </div>
        {days.map((d) => (
          <div key={d.n} className="plan-row">
            <span className="plan-day">Day {d.n}</span>
            <span className="plan-date muted">{d.date}</span>
            <span className="plan-title">{d.title}</span>
            {d.n === 6 && <Badge tone="warn">Weather plan B ready</Badge>}
          </div>
        ))}
      </Card>
    </div>
  )
}
