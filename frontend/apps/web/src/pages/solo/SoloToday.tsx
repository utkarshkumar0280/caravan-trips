import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BellRing, Check, ShieldCheck, Sparkles, Wallet } from 'lucide-react'
import { SoloLayout } from '../../components/layout/SoloLayout'
import { InviteLinkCard } from '../../components/trip/InviteLinkCard'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { soloDemo, type SoloTrip, type TrustedContact } from '../../data/soloTrip'
import { GRACE_MINUTES, whatHappensIfYouGoQuiet } from '../../lib/checkIns'
import { formatMoney } from '../../lib/money'
import { formatShortDate } from '../../lib/dates'
import { routes } from '../../routes'
import { useTripsStore, type SavedTrip } from '../../store/useTripsStore'

/**
 * The solo trip home: Today (DESIGN.md 7.14). The check-in sits at the top
 * because it is the one thing with a deadline, then today's plan, what today
 * costs, and what Caravan suggests.
 */
export function SoloToday({ trip: yours }: { trip?: SavedTrip }) {
  const [params] = useSearchParams()
  const triedOut = useTripsStore((s) => s.trips).find((t) => t.id === params.get('trip'))

  // Your own trip, one you tried out with no account, or the demo everyone can look at.
  const saved = yours ?? triedOut
  const trip: SoloTrip = saved
    ? {
        ...soloDemo,
        destination: saved.destination,
        startDate: saved.startDate,
        endDate: saved.endDate,
        style: saved.style ?? soloDemo.style,
        contacts: saved.contacts ?? [],
        checkIn: saved.checkIn ?? soloDemo.checkIn,
        // The demo's cafes are in Rishikesh. Yours starts empty.
        today: [],
      }
    : soloDemo

  const [checkedIn, setCheckedIn] = useState(false)
  const spentToday = trip.today.reduce((total, item) => total + (item.cost ?? 0), 0)

  return (
    <SoloLayout
      destination={trip.destination}
      emergencyNumber={saved ? undefined : trip.emergencyNumber}
      leaveTo={yours ? routes.trips : routes.welcome}
      checkInPill={
        saved ? (
          <span className="text-sm text-slate-500 dark:text-slate-400">
            Check-in alerts are not on yet
          </span>
        ) : (
          <CheckInPill done={checkedIn} when={trip.checkIn} />
        )
      }
    >
      <div className="space-y-5">
        <div>
          <p className="text-sm font-semibold tracking-wide text-bonfire-600 uppercase dark:text-bonfire-400">
            {saved ? 'Your trip' : 'Solo demo'}
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold">Today in {trip.destination}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {formatShortDate(trip.startDate)} to {formatShortDate(trip.endDate)} · on your own
          </p>
        </div>

        {saved ? (
          <AlertsNotOnYet contacts={trip.contacts} />
        ) : (
          <CheckInCard
            done={checkedIn}
            onCheckIn={() => setCheckedIn(true)}
            contactNames={trip.contacts.map((c) => c.name)}
          />
        )}

        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card className="p-5">
            <SectionHeader
              title="Today's plan"
              subtitle="Loose on purpose. Nothing here is booked."
              icon={<Check size={18} />}
            />
            {trip.today.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Nothing yet. Adding plans to your own trips is being built next.
              </p>
            ) : null}
            <ol className="space-y-3">
              {trip.today.map((item) => (
                <li key={item.id} className="flex gap-3">
                  <span className="w-12 shrink-0 pt-0.5 text-xs font-semibold text-slate-400">
                    {item.at}
                  </span>
                  <span className="min-w-0 flex-1 border-l border-alpine-100 pl-3 dark:border-slate-800">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{item.title}</span>
                      {item.cost ? (
                        <Badge tone="neutral">{formatMoney(item.cost)}</Badge>
                      ) : (
                        <Badge tone="pine">Free</Badge>
                      )}
                    </span>
                    {item.note ? (
                      <span className="mt-0.5 block text-sm text-slate-500 dark:text-slate-400">
                        {item.note}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ol>
          </Card>

          <div className="space-y-5">
            <Card className="p-5">
              <SectionHeader
                title="Money today"
                subtitle="What today costs against your daily budget."
                icon={<Wallet size={18} />}
              />
              <p className="font-display text-2xl font-bold">{formatMoney(spentToday)}</p>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                of {formatMoney(trip.style.dailyBudget)} planned
              </p>
              <ProgressBar
                value={spentToday}
                max={trip.style.dailyBudget}
                tone="bonfire"
                className="mt-3"
              />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {formatMoney(Math.max(0, trip.style.dailyBudget - spentToday))} left for today.
              </p>
            </Card>

            {yours?.members ? <InviteLinkCard trip={yours} /> : null}

            {/* A suggestion about Rishikesh makes no sense on somebody's real trip. */}
            {saved ? null : (
              <Card className="p-5">
                <div className="flex items-start gap-3">
                  <Sparkles
                    size={18}
                    className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-300"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold tracking-tight">Caravan suggests</h2>
                      <Badge tone="violet">AI draft</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      Share the taxi to Neer Garh with two people from your hostel and it costs you
                      ₹120 instead of ₹420.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="primary">
                        Confirm
                      </Button>
                      <Button size="sm" variant="ghost">
                        Not now
                      </Button>
                    </div>
                    <p className="mt-2 text-xs text-slate-400">
                      Nothing is saved until you press Confirm.
                    </p>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </SoloLayout>
  )
}

/**
 * On a real trip we must not pretend. Someone who believes their mother gets an
 * email would not text her. This card goes when step 8 of the build plan sends real ones.
 */
function AlertsNotOnYet({ contacts }: { contacts: readonly TrustedContact[] }) {
  const names = contacts.map((c) => c.name).join(' and ')
  return (
    <Card className="border-bonfire-200 bg-bonfire-50 p-5 dark:border-bonfire-900 dark:bg-bonfire-900/20">
      <SectionHeader
        title="Check-in alerts are not on yet"
        subtitle="Nobody is emailed if you go quiet, so tell your people your plan yourself for now."
        icon={<BellRing size={18} />}
      />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {contacts.length
          ? `We saved ${names} as your people for when alerts start.`
          : 'You have not picked anyone who should know you are safe.'}
      </p>
    </Card>
  )
}

function CheckInPill({ done, when }: { done: boolean; when: 'morning' | 'night' }) {
  if (done) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300">
        <ShieldCheck size={15} />
        Checked in. Your people know you are fine.
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-bonfire-500 opacity-70 motion-reduce:animate-none" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-bonfire-500" />
      </span>
      Check-in due {when === 'night' ? 'tonight' : 'this morning'}
    </span>
  )
}

/**
 * The one thing on this page with a deadline, and the timeline of who hears
 * what if it is missed, so an email never comes as a surprise.
 */
function CheckInCard({
  done,
  onCheckIn,
  contactNames,
}: {
  done: boolean
  onCheckIn: () => void
  contactNames: string[]
}) {
  const timeline = whatHappensIfYouGoQuiet(contactNames)

  return (
    <Card
      className={
        done
          ? 'p-5'
          : 'border-bonfire-200 bg-bonfire-50 p-5 dark:border-bonfire-900 dark:bg-bonfire-900/20'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BellRing size={18} className="text-bonfire-600 dark:text-bonfire-300" />
            <h2 className="text-lg font-semibold tracking-tight">
              {done ? 'You are checked in' : 'Check-in due: tonight'}
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {done
              ? 'Nothing more to do. The next one is tomorrow night.'
              : 'Tap when you are settled for the night. It takes one second.'}
          </p>
        </div>
        {done ? (
          <Badge tone="pine">
            <ShieldCheck size={13} />
            Done
          </Badge>
        ) : (
          <Button variant="primary" onClick={onCheckIn}>
            I'm OK
          </Button>
        )}
      </div>

      <details className="mt-4 border-t border-bonfire-200/60 pt-3 dark:border-slate-700">
        <summary className="cursor-pointer text-sm font-medium">If you go quiet</summary>
        <ol className="mt-2 space-y-1.5">
          {timeline.map((entry) => (
            <li key={`${entry.who}-${entry.minutesAfter}`} className="flex gap-3 text-sm">
              <span className="w-16 shrink-0 text-xs font-semibold text-slate-400">
                {entry.minutesAfter === 0 ? 'At once' : `+${entry.minutesAfter} min`}
              </span>
              <span className="text-slate-600 dark:text-slate-300">{entry.what}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Never more than {GRACE_MINUTES} minutes, and by email only.
        </p>
      </details>
    </Card>
  )
}
