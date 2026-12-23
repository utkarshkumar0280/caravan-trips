import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Send, Sparkles, SquarePen, X } from 'lucide-react'
import { useAuthStore } from '../../store/useAuthStore'
import {
  allowLeaving,
  askCaravan,
  askOnceMore,
  showAsk,
  startAgain,
  useAsk,
  type AskPage,
  type Turn,
} from '../../store/useAsk'
import type { SavedTrip } from '../../store/useTripsStore'
import { cx } from '../../lib/cx'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { routes } from '../../routes'
import { Button } from '../ui/Button'
import { TextInput } from '../ui/Field'
import { DraftCard } from './DraftCard'

/**
 * Ask Caravan: a panel on the right, beside the page you are on, like a colleague next
 * to you (prototype W02 to W10). On a phone it covers the page.
 */
export function BesideAsk({ trip, children }: { trip: SavedTrip; children: ReactNode }) {
  const { on, open } = useAsk()
  if (!on) return children
  return (
    <>
      <div className={cx(open && 'lg:pr-96')}>{children}</div>
      {open ? <Panel trip={trip} /> : <OpenButton />}
    </>
  )
}

/** Closing puts the keyboard back where it was. On the first visit it takes nothing away. */
let wasOpen = false

function OpenButton() {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (wasOpen) button.current?.focus()
    wasOpen = false
  }, [])
  return (
    <div className="no-print fixed right-4 bottom-4 z-30">
      <Button
        ref={button}
        variant="primary"
        className="shadow-lg"
        icon={<Sparkles size={16} />}
        onClick={() => showAsk(true)}
      >
        Ask Caravan
      </Button>
    </div>
  )
}

const NO_TURNS: Turn[] = []

function Panel({ trip }: { trip: SavedTrip }) {
  const talk = useAsk((s) => s.talks[trip.id]) ?? NO_TURNS
  const leaves = useAsk((s) => s.leaves)
  const email = useAuthStore((s) => s.account?.email) ?? ''
  const allowed = useAsk((s) => s.mayLeave[email])
  const [text, setText] = useState('')
  const online = useOnlineStatus()
  const input = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)

  const mustAgree = leaves !== null && !allowed
  const thinking = talk.some((t) => !t.answer && !t.problem)
  const left = talk.findLast((t) => t.answer)?.answer?.leftToday

  useEffect(() => {
    wasOpen = true
    input.current?.focus()
  }, [mustAgree])
  useEffect(() => end.current?.scrollIntoView?.({ block: 'end' }), [talk])

  const ask = (question: string) => {
    if (question.trim() && !thinking) void askCaravan(trip.id, question.trim())
  }
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim() || thinking) return
    ask(text)
    setText('')
  }

  return (
    <aside
      aria-label="Ask Caravan"
      onKeyDown={(event) => event.key === 'Escape' && showAsk(false)}
      className="no-print fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-alpine-100 bg-white shadow-xl sm:w-96 dark:border-slate-800 dark:bg-slate-900"
    >
      <header className="flex items-center gap-2 border-b border-alpine-100 p-3 dark:border-slate-800">
        <Sparkles size={18} className="shrink-0 text-alpine-600 dark:text-alpine-300" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Ask Caravan</h2>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            Knows {trip.name}. Only you see this chat.
          </p>
        </div>
        {talk.length ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label="New chat"
            icon={<SquarePen size={18} />}
            onClick={() => {
              startAgain(trip.id)
              input.current?.focus()
            }}
          />
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          aria-label="Close Ask Caravan"
          icon={<X size={18} />}
          onClick={() => showAsk(false)}
        />
      </header>

      <div role="log" className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {mustAgree ? <BeforeYouAsk /> : talk.length === 0 ? <Start trip={trip} ask={ask} /> : null}
        {talk.map((turn) => (
          <TurnView key={turn.id} turn={turn} trip={trip} busy={thinking} />
        ))}
        <div ref={end} />
      </div>

      <form
        onSubmit={send}
        className="space-y-2 border-t border-alpine-100 p-3 dark:border-slate-800"
      >
        <div className="flex gap-2">
          <TextInput
            ref={input}
            aria-label="Your question"
            placeholder={online ? 'Ask about the trip' : 'Asking needs a signal'}
            value={text}
            maxLength={1000}
            disabled={mustAgree}
            onChange={(e) => setText(e.target.value)}
          />
          <Button
            type="submit"
            variant="primary"
            aria-label="Send"
            disabled={!text.trim() || thinking || mustAgree || !online}
            icon={<Send size={16} />}
          />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {left !== undefined && left <= 5
            ? `${left} ${left === 1 ? 'question' : 'questions'} left today. `
            : ''}
          It can be wrong, and it never saves anything by itself.
        </p>
      </form>
    </aside>
  )
}

/** Only with a model outside this app. Nothing was sent before this. */
function BeforeYouAsk() {
  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Before you ask</h3>
      <p>
        Google answers here. It gets your question, and the parts of this trip that the answer
        needs: names, expenses, plans, bookings, lists and comments.
      </p>
      <p>
        On its free plan Google may keep that, let people read it, and learn from it. Nothing has
        been sent so far.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={allowLeaving}>
          That's fine
        </Button>
        <Button onClick={() => showAsk(false)}>Not now</Button>
      </div>
    </div>
  )
}

function Start({ trip, ask }: { trip: SavedTrip; ask: (question: string) => void }) {
  const solo = trip.kind === 'solo'
  const starters = [
    solo ? 'How much have I spent?' : 'Who owes whom?',
    'What is planned for tomorrow?',
    'What is still not booked?',
    'What do I still have to pack?',
    ...(solo ? [] : ['What did we decide about food?']),
  ]
  return (
    <div className="space-y-3">
      <h3 className="font-display text-lg font-semibold">What do you need for the trip?</h3>
      <ul className="flex flex-wrap gap-2">
        {starters.map((question) => (
          <li key={question}>
            <Button size="sm" onClick={() => ask(question)}>
              {question}
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-slate-500 dark:text-slate-400">
        Or say what was paid, like "{solo ? 'I paid 250 for lunch' : 'I paid 1,200 for dinner'}".
        You get a draft to check first.
      </p>
    </div>
  )
}

function pageOf(page: AskPage, trip: SavedTrip): { to: string; label: string } {
  switch (page) {
    case 'expenses':
      return {
        to: routes.tripExpenses(trip.id),
        label: trip.kind === 'solo' ? 'Money' : 'Expenses',
      }
    case 'plan':
      return { to: routes.tripPlan(trip.id), label: 'Plan' }
    case 'bookings':
      return { to: routes.tripBookings(trip.id), label: 'Bookings' }
    case 'checklists':
      return { to: routes.tripChecklists(trip.id), label: 'Checklists' }
    case 'crew':
      return { to: routes.trip(trip.id), label: 'Crew wall' }
  }
}

/** On a phone the panel covers the page, so going to one closes it. */
const makeRoom = () => {
  if (window.innerWidth < 1024) showAsk(false)
}

function TurnView({ turn, trip, busy }: { turn: Turn; trip: SavedTrip; busy: boolean }) {
  const { answer, problem } = turn
  return (
    <div className="space-y-2">
      <p className="ml-8 w-fit max-w-full justify-self-end rounded-lg bg-alpine-100 px-3 py-2 break-words dark:bg-alpine-900/50">
        <span className="sr-only">You: </span>
        {turn.question}
      </p>
      {answer ? (
        <div className="space-y-2">
          <p className="break-words whitespace-pre-line">{answer.text}</p>
          {answer.draft ? <DraftCard turn={turn} trip={trip} onLeave={makeRoom} /> : null}
          {answer.lookedAt.length ? (
            <p className="flex flex-wrap gap-x-2 text-xs text-slate-500 dark:text-slate-400">
              Looked at
              {answer.lookedAt.map((page) => {
                const { to, label } = pageOf(page, trip)
                return (
                  <Link key={page} to={to} onClick={makeRoom} className="underline">
                    {label}
                  </Link>
                )
              })}
            </p>
          ) : null}
        </div>
      ) : problem ? (
        <div className="space-y-2">
          <p role="alert">{problem}</p>
          <Button size="sm" disabled={busy} onClick={() => askOnceMore(trip.id, turn)}>
            Try again
          </Button>
        </div>
      ) : (
        <p className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />
          Looking at your trip. This can take a minute.
        </p>
      )}
    </div>
  )
}
