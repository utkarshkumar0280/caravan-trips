import { BellRing, ShieldCheck } from 'lucide-react'
import type { TrustedContact } from '../../data/soloTrip'
import { GRACE_MINUTES, whatHappensIfYouGoQuiet } from '../../lib/checkIns'
import { Button } from '../ui/Button'
import { Badge, Card, SectionHeader } from '../ui/Card'

/** On a trip with no account behind it, we must not pretend. Someone could count on it. */
export function AlertsNeedAnAccount({ contacts }: { contacts: readonly TrustedContact[] }) {
  const names = contacts.map((c) => c.name).join(' and ')
  return (
    <Card className="border-bonfire-200 bg-bonfire-50 p-5 dark:border-bonfire-900 dark:bg-bonfire-900/20">
      <SectionHeader
        title="Check-in alerts need an account"
        subtitle="Nobody is emailed if you go quiet, so tell your people your plan yourself for now."
        icon={<BellRing size={18} />}
      />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {names
          ? `We saved ${names} on this device. With an account, they can say yes and get an email when you miss a check-in.`
          : 'With an account you can pick people who get an email when you miss a check-in.'}
      </p>
    </Card>
  )
}

/**
 * The one thing on this page with a deadline, and the timeline of who hears
 * what if it is missed, so an email never comes as a surprise.
 */
export function CheckInCard({
  done,
  missed,
  onCheckIn,
  contactNames,
}: {
  done: boolean
  missed?: boolean
  onCheckIn: () => void
  contactNames: string[]
}) {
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
              {done
                ? 'You are checked in'
                : missed
                  ? 'You missed a check-in: tonight'
                  : 'Check-in due: tonight'}
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {done
              ? 'Nothing more to do. The next one is tomorrow night.'
              : missed
                ? `In the real app, ${contactNames.join(' and ') || 'the people you choose'} would get an email now. This demo sends nothing.`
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
        <IfYouGoQuiet contactNames={contactNames} />
      </details>
    </Card>
  )
}

/** Who hears what, and when. */
export function IfYouGoQuiet({ contactNames }: { contactNames: string[] }) {
  return (
    <>
      <ol className="mt-2 space-y-1.5">
        {whatHappensIfYouGoQuiet(contactNames).map((entry) => (
          <li key={`${entry.who}-${entry.minutesAfter}`} className="flex gap-3 text-sm">
            <span className="w-16 shrink-0 text-xs font-semibold text-slate-400">
              {entry.minutesAfter === 0 ? 'At once' : `+${entry.minutesAfter} min`}
            </span>
            <span className="text-slate-600 dark:text-slate-300">{entry.what}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        Within {GRACE_MINUTES} minutes, by email only. Caravan helps your people notice. It is not
        an emergency service, so in danger call the local emergency number.
      </p>
    </>
  )
}
