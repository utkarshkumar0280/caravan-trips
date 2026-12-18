import { AtSign, Lock, Mic, Send, SquarePen, Sparkles, WifiOff, X } from 'lucide-react'
import { crew, me, trip } from '../data'
import type { ScreenId } from '../screens'
import { BookingAnswer, ErrorAnswer, ExpenseDraft, ExpenseSaved, ItineraryAnswer, OfflineAnswer } from './Answers'
import { CrewPicker } from './Overlays'
import { Avatar, Chip, UserMsg } from './ui'

/*
  The chat lives in a panel on the right of the page, not on its own page.
  You can keep it open while you look at the trip, like a colleague beside you.
*/

type Props = { screen: ScreenId; go: (id: ScreenId) => void }

export function ChatPanel({ screen, go }: Props) {
  const offline = screen === 'w09'

  return (
    <aside className="chat" aria-label="Ask Caravan">
      <header className="chat-head">
        <span className="chat-mark">
          <Sparkles size={18} />
        </span>
        <div className="chat-title">
          <strong>Ask Caravan</strong>
          <span className="muted small">
            <Lock size={11} /> Knows {trip.name} · private to you
          </span>
        </div>
        <button type="button" className="icon-btn" title="New chat" onClick={() => go('w02')}>
          <SquarePen size={18} />
        </button>
        <button type="button" className="icon-btn" title="Close (Esc)" onClick={() => go('w01')}>
          <X size={18} />
        </button>
      </header>

      {offline && (
        <div className="offline-banner">
          <WifiOff size={18} />
          <span>You're offline. I can answer from the trip saved on this device. Changes wait until you're back online.</span>
        </div>
      )}

      <div className="chat-body">
        <Conversation screen={screen} go={go} />
      </div>

      <div className="composer-wrap">
        {screen === 'w08' && <CrewPicker onPick={() => go('w04')} onClose={() => go('w02')} />}
        <Composer screen={screen} onMention={() => go('w08')} />
        <p className="composer-note muted">Caravan asks before it changes anything the crew can see.</p>
      </div>
    </aside>
  )
}

function Conversation({ screen, go }: Props) {
  switch (screen) {
    case 'w02':
    case 'w08':
      return <EmptyState go={go} />
    case 'w03':
      return (
        <>
          <UserMsg>What if it snows on 26 Dec?</UserMsg>
          <ItineraryAnswer go={go} />
        </>
      )
    case 'w04':
    case 'w05':
      return (
        <>
          <UserMsg>Ankit paid ₹2,400 for dinner, split it 4 ways</UserMsg>
          <ExpenseDraft go={go} />
        </>
      )
    case 'w06':
      return (
        <>
          <UserMsg>Ankit paid ₹2,400 for dinner, split it 4 ways</UserMsg>
          <ExpenseSaved go={go} />
        </>
      )
    case 'w07':
      return (
        <>
          <UserMsg>What is still not booked?</UserMsg>
          <BookingAnswer go={go} />
        </>
      )
    case 'w09':
      return <OfflineAnswer go={go} />
    case 'w10':
      return (
        <>
          <UserMsg>Make Day 2 easier</UserMsg>
          <ErrorAnswer go={go} />
        </>
      )
    default:
      return null
  }
}

function EmptyState({ go }: { go: (id: ScreenId) => void }) {
  return (
    <div className="empty">
      <span className="empty-mark">
        <Sparkles size={22} />
      </span>
      <h2 className="display">Hi {me.short}, what do you need for the trip?</h2>
      <p className="muted">
        I know your dates, the crew, the day-by-day plan, bookings and expenses. I'll always ask before I change anything.
      </p>

      <div className="context-card">
        <div className="crew-stack">
          {crew.map((p) => (
            <Avatar key={p.id} p={p} size={26} />
          ))}
        </div>
        <span className="small">
          <strong>{trip.name}</strong> · {trip.dates} · 4 people
        </span>
      </div>

      <span className="eyebrow">Try asking</span>
      <div className="starters">
        <Chip onClick={() => go('w03')}>What if it snows on 26 Dec?</Chip>
        <Chip onClick={() => go('w10')}>Make Day 2 easier</Chip>
        <Chip onClick={() => go('w04')}>Ankit paid ₹2,400 for dinner, split it 4 ways</Chip>
        <Chip>Who owes who?</Chip>
        <Chip onClick={() => go('w07')}>What is still not booked?</Chip>
        <Chip>What should I pack for Tosh?</Chip>
      </div>
    </div>
  )
}

function Composer({ screen, onMention }: { screen: ScreenId; onMention: () => void }) {
  const text = screen === 'w08' ? '@' : ''
  return (
    <div className="composer">
      <button type="button" className={`icon-btn${screen === 'w08' ? ' on' : ''}`} title="Mention someone in the crew" onClick={onMention}>
        <AtSign size={18} />
      </button>
      <input className="composer-input" placeholder="Ask about the trip, or type @ for a person" defaultValue={text}
        key={screen}
        // Typing @ opens the crew picker, the same as the @ button.
        onChange={(e) => e.target.value.endsWith('@') && onMention()}
      />
      <button type="button" className="icon-btn" title="Speak">
        <Mic size={18} />
      </button>
      <button type="button" className="send-btn" title="Send">
        <Send size={16} />
      </button>
    </div>
  )
}
