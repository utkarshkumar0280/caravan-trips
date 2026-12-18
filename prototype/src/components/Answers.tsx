import { CalendarDays, Check, Clock, CloudOff, Database, RefreshCw, Snowflake, Sparkles, Ticket, TriangleAlert, Undo2, Users, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { crew, inr, newDinner, openBookings, person } from '../data'
import type { ScreenId } from '../screens'
import { Avatar, Badge, Button, Chip, UserMsg } from './ui'

/*
  Every AI answer has the same four parts:
  1. a short sentence with the answer,
  2. a card with the facts,
  3. where the facts came from,
  4. buttons for the next step.
*/

type Go = { go: (id: ScreenId) => void }

function AiMsg({ children }: { children: ReactNode }) {
  return (
    <div className="msg-ai">
      <span className="ai-label">
        <Sparkles size={13} /> Caravan
      </span>
      {children}
    </div>
  )
}

function Source({ children }: { children: ReactNode }) {
  return (
    <p className="source">
      <Database size={12} /> {children}
    </p>
  )
}

/* w03 */
export function ItineraryAnswer({ go }: Go) {
  return (
    <AiMsg>
      <p>If the Atal Tunnel closes, switch Day 6 to the slow-day plan. Nothing else on the trip has to move.</p>
      <div className="answer-card">
        <div className="answer-card-head">
          <CalendarDays size={16} />
          <strong>Day 6 · Sat 26 Dec · Snow day or slow day</strong>
        </div>
        <div className="plan-ab">
          <div>
            <Badge tone="info">Plan A · tunnel open</Badge>
            <ul className="timeline">
              <li><b>07:30</b> Check the tunnel status</li>
              <li><b>08:30</b> Drive to Solang</li>
              <li><b>11:30</b> Atal Tunnel to Sissu</li>
              <li><b>16:00</b> Back through before dark</li>
            </ul>
          </div>
          <div>
            <Badge tone="warn">
              <Snowflake size={11} /> Plan B · tunnel shut
            </Badge>
            <ul className="timeline">
              <li>Hadimba Temple, early</li>
              <li>Vashisht hot springs</li>
              <li>Naggar Castle for lunch</li>
              <li>Old Manali cafes</li>
            </ul>
          </div>
        </div>
      </div>
      <Source>From Day 6 in your itinerary. The tunnel can close at short notice, so check at 07:30 that morning.</Source>
      <div className="actions">
        <Button kind="secondary" onClick={() => go('w01')}>Open Day 6</Button>
      </div>
      <div className="followups">
        <Chip onClick={() => go('w04')}>Split a dinner</Chip>
        <Chip>What should we pack for snow?</Chip>
      </div>
    </AiMsg>
  )
}

/* w04 and w05: the AI only drafts. Nothing is saved yet. */
export function ExpenseDraft({ go }: Go) {
  const payer = person(newDinner.paidBy)
  return (
    <AiMsg>
      <p>Here is the expense, ready for you to check. I haven't saved it yet.</p>
      <div className="answer-card draft">
        <div className="answer-card-head">
          <Wallet size={16} />
          <strong>New expense</strong>
          <Badge tone="warn">Draft, not saved</Badge>
        </div>
        <dl className="kv">
          <dt>What</dt>
          <dd>{newDinner.title}</dd>
          <dt>Amount</dt>
          <dd>{inr(newDinner.amount)}</dd>
          <dt>Paid by</dt>
          <dd className="with-avatar">
            <Avatar p={payer} size={20} /> {payer.short}
          </dd>
          <dt>Split</dt>
          <dd>Equally, 4 ways · {inr(newDinner.share)} each</dd>
          <dt>Day</dt>
          <dd>{newDinner.day}</dd>
        </dl>
        <div className="crew-row">
          {crew.map((p) => (
            <span key={p.id} className="share">
              <Avatar p={p} size={20} /> {inr(newDinner.share)}
            </span>
          ))}
        </div>
      </div>
      <div className="actions">
        <Button kind="primary" onClick={() => go('w05')}>Review and add</Button>
        <Button kind="ghost">Edit</Button>
      </div>
    </AiMsg>
  )
}

/* w06 */
export function ExpenseSaved({ go }: Go) {
  return (
    <AiMsg>
      <div className="answer-card saved">
        <div className="answer-card-head">
          <span className="ok-dot">
            <Check size={14} />
          </span>
          <strong>Added: Dinner, {inr(newDinner.amount)}, paid by Ankit</strong>
        </div>
        <p className="small">
          <Users size={13} /> Synced to the crew. Everyone sees it in Expenses now.
        </p>
      </div>
      <div className="actions">
        <Button kind="secondary" onClick={() => go('w01')}>View in Expenses</Button>
        <Button kind="ghost" icon={<Undo2 size={15} />} onClick={() => go('w04')}>
          Undo
        </Button>
      </div>
      <div className="followups">
        <Chip>Who owes who now?</Chip>
        <Chip onClick={() => go('w07')}>What is still not booked?</Chip>
      </div>
    </AiMsg>
  )
}

/* w07 */
export function BookingAnswer({ go }: Go) {
  return (
    <AiMsg>
      <p>
        6 things are still open. Book the taxi first: good winter drivers in Kullu are booked out by mid-December.
      </p>
      <div className="answer-card">
        <div className="answer-card-head">
          <Ticket size={16} />
          <strong>Still to book</strong>
          <Badge>3 booked · 6 open</Badge>
        </div>
        <ol className="bookings">
          {openBookings.map((b) => (
            <li key={b.title}>
              <span>{b.title}</span>
              <Badge tone={b.urgent ? 'warn' : 'neutral'}>{b.when}</Badge>
            </li>
          ))}
        </ol>
      </div>
      <Source>From Bookings and the "book first" list in your trip.</Source>
      <div className="actions">
        <Button kind="secondary" onClick={() => go('w01')}>Open Bookings</Button>
        <Button kind="ghost" onClick={() => go('w09')}>Remind the crew</Button>
      </div>
    </AiMsg>
  )
}

/* w09: offline. Lookups use the trip saved on this device; changes wait. */
export function OfflineAnswer({ go }: Go) {
  return (
    <>
      <UserMsg>When do we leave Kasol on Day 4?</UserMsg>
      <AiMsg>
        <p>
          Breakfast and check out at <strong>08:30</strong>, then the drive to the trailhead at <strong>10:00</strong>.
        </p>
        <Source>From the trip saved on this device, last synced 9:12 AM.</Source>
      </AiMsg>
      <UserMsg
        status={
          <>
            <Clock size={12} /> Waiting to send
          </>
        }
      >
        Remind the crew to book the taxi
      </UserMsg>
      <AiMsg>
        <p>
          <CloudOff size={14} /> I can't reach the crew while you're offline. I've kept this as a draft and will show it to
          you before it goes out.
        </p>
      </AiMsg>
      <div className="followups">
        <Chip onClick={() => go('w10')}>
          <RefreshCw size={13} /> Try again now
        </Chip>
      </div>
    </>
  )
}

/* w10: the AI model is not answering. */
export function ErrorAnswer({ go }: Go) {
  return (
    <AiMsg>
      <div className="answer-card error">
        <div className="answer-card-head">
          <TriangleAlert size={16} />
          <strong>I couldn't get an answer just now</strong>
        </div>
        <p className="small">The AI model isn't responding. Your question is saved, so you don't have to type it again.</p>
        <p className="small muted">Running Caravan on your laptop? Check that Ollama is running.</p>
      </div>
      <div className="actions">
        <Button kind="primary" icon={<RefreshCw size={15} />} onClick={() => go('w02')}>
          Try again
        </Button>
        <Button kind="secondary" onClick={() => go('w01')}>Open Day 2 plan</Button>
      </div>
    </AiMsg>
  )
}
