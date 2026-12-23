import { BellRing, ShieldCheck, Siren } from 'lucide-react'
import { cx } from '../../lib/cx'
import {
  EARLIEST_OK_HOURS,
  GRACE_MINUTES,
  canSayOk,
  checkInNow,
  statusOf,
  type PlannedCheckIn,
} from '../../lib/checkIns'
import { formatShortDate, formatTime } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { markItem } from '../../store/useTripData'
import type { SavedTrip } from '../../store/useTripsStore'
import type { TripMoney } from '../expenses/MoneyBook'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { Card } from '../ui/Card'
import { routes } from '../../routes'

const when = (c: PlannedCheckIn) => `${formatShortDate(c.date)}, ${c.time}`

/** Who would be told: contacts who said yes and, on a group trip, everyone else in it. */
export function whoIsTold(trip: SavedTrip): string[] {
  const contacts = (trip.contacts ?? []).filter((c) => c.alertsGoTo).map((c) => c.name)
  const crew = (trip.members ?? []).filter((m) => !m.removed && m.id !== trip.you)
  return [...contacts, ...crew.map((m) => m.name.split(' ')[0])]
}

/** The one thing with a deadline: say "I'm OK", or see when to say it next. */
export function CheckInNow({ trip, items }: { trip: SavedTrip; items: TripMoney }) {
  const now = useNow()
  const checkIn = checkInNow(items.checkIns, now)
  if (!checkIn) {
    // Said a moment ago and still on its way: silence here would look like it worked.
    const unsent = items.checkIns.find((c) => c.doneAt && items.waiting.has(c.id))
    if (unsent) return <NotSentYet />
    return items.checkIns.length ? (
      <Card className="flex items-center gap-3 p-5">
        <ShieldCheck size={18} className="text-emerald-600" />
        <p className="text-sm">You are all clear. There are no more check-ins on this trip.</p>
      </Card>
    ) : null
  }

  const status = statusOf(checkIn, now)
  const missed = status === 'missed'
  const told = whoIsTold(trip)
  const people = told.join(' and ')
  const justSaid = items.checkIns.some((c) => c.doneAt && items.waiting.has(c.id))

  return (
    <>
      {justSaid ? <NotSentYet /> : null}
      <Card
        role={missed ? 'alert' : undefined}
        className={cx(
          'p-5',
          missed
            ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/30'
            : canSayOk(checkIn, now) &&
                'border-bonfire-200 bg-bonfire-50 dark:border-bonfire-900 dark:bg-bonfire-900/20',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            {missed ? (
              <Siren size={20} className="mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
            ) : (
              <BellRing size={20} className="mt-0.5 shrink-0 text-bonfire-600" />
            )}
            <div>
              <h2 className="text-lg font-semibold tracking-tight">
                {missed ? 'You missed a check-in' : 'Next check-in'}: {checkIn.label}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {when(checkIn)}.{' '}
                {missed
                  ? checkIn.toldAt
                    ? `We emailed ${checkIn.told === 1 ? '1 person' : `${checkIn.told} people`} at ${formatTime(checkIn.toldAt)}. Press the button and they hear that you are fine.`
                    : people
                      ? `We email ${people} about now, unless you press the button.`
                      : 'Nobody was told, because nobody has said yes to being your contact.'
                  : canSayOk(checkIn, now)
                    ? people
                      ? `If you don't press the button, ${people} will get an email within ${GRACE_MINUTES} minutes after that.`
                      : 'Nobody has said yes to being your contact yet, so nobody would be told.'
                    : `You can say you are OK from ${EARLIEST_OK_HOURS} hours before.`}
              </p>
            </div>
          </div>
          {canSayOk(checkIn, now) ? (
            <Button
              variant="primary"
              onClick={() =>
                markItem('checkIns', trip.id, checkIn, { by: trip.you ?? '', on: true })
              }
            >
              I'm OK
            </Button>
          ) : null}
        </div>
      </Card>
    </>
  )
}

function NotSentYet() {
  return (
    <Card
      role="alert"
      className="border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200"
    >
      Your "I'm OK" has not reached us yet, because there is no connection. We keep trying while
      this page is open. Until it arrives, your people may get an email.
    </Card>
  )
}

/** On the other pages of a group trip: only when you must do something now. */
export function CheckInReminder({ trip, items }: { trip: SavedTrip; items: TripMoney }) {
  const now = useNow()
  const checkIn = checkInNow(items.checkIns, now)
  if (!checkIn || statusOf(checkIn, now) === 'upcoming') return null
  return (
    <Card className="flex flex-wrap items-center gap-3 border-bonfire-200 bg-bonfire-50 p-4 dark:border-bonfire-900 dark:bg-bonfire-900/20">
      <BellRing size={18} className="text-bonfire-600" />
      <p className="flex-1 text-sm">
        {statusOf(checkIn, now) === 'missed' ? 'You missed a check-in' : 'Check in soon'}:{' '}
        {checkIn.label}, {when(checkIn)}
      </p>
      <ButtonLink to={routes.tripSafety(trip.id)} size="sm" variant="primary">
        Open Safety
      </ButtonLink>
    </Card>
  )
}
