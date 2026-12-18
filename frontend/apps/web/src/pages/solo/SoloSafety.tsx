import { AlertTriangle, BellRing, CircleCheck, Clock, Eye, EyeOff, FastForward, Phone, ShieldCheck, Siren, UserRound } from 'lucide-react'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { soloTripSeed } from '../../data/soloTrip'
import { useSoloStore } from '../../store/useSoloStore'
import { checkInStatus, escalationSteps, missedCheckIns, nextCheckIn, type CheckInStatus } from '../../lib/checkIns'
import { formatShortDate, formatTime } from '../../lib/dates'

/*
  Safety: the reason most solo travellers would install this app.

  The research said the top fear is "something happens and nobody knows".
  So this page answers three things clearly:
  - Who knows where I am? (trusted contacts, and exactly what they can see)
  - What happens if I go quiet? (check-ins and the step-by-step escalation)
  - What do I do in an emergency? (the card with the number and my details)

  In the demo nothing is ever sent. The real version needs a server to send
  the alerts, because a lost or dead phone cannot send anything itself.
*/

const statusTone: Record<CheckInStatus, 'pine' | 'bonfire' | 'neutral' | 'amber'> = {
  done: 'pine',
  due: 'amber',
  upcoming: 'neutral',
  missed: 'bonfire',
}

const statusLabel: Record<CheckInStatus, string> = {
  done: 'Done',
  due: 'Due now',
  upcoming: 'Coming up',
  missed: 'Missed',
}

export function SoloSafety() {
  const now = useSoloStore((s) => s.now)
  const checkIns = useSoloStore((s) => s.checkIns)
  const contacts = useSoloStore((s) => s.contacts)
  const checkIn = useSoloStore((s) => s.checkIn)
  const skipAhead = useSoloStore((s) => s.skipAheadMinutes)
  const toggleSeesPlan = useSoloStore((s) => s.toggleSeesPlan)
  const resetDemo = useSoloStore((s) => s.resetDemo)

  const clock = new Date(now)
  const next = nextCheckIn(checkIns, clock)
  const missed = missedCheckIns(checkIns, clock)
  const focus = missed[0] ?? next
  const names = contacts.map((c) => c.name).join(' and ')
  const { emergency } = soloTripSeed

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Safety</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          {names || 'Nobody'} can see your plan. If you go quiet, Caravan reminds you first, and tells them
          only if you still do not answer.
        </p>
      </div>

      {missed.length > 0 ? (
        <Card className="border-bonfire-300 bg-bonfire-50 p-5 dark:border-bonfire-800 dark:bg-bonfire-900/20">
          <div className="flex flex-wrap items-start gap-4">
            <AlertTriangle size={26} className="shrink-0 text-bonfire-600 dark:text-bonfire-400" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">You missed a check-in: {missed[0].label}</p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                In the real app, {names || 'your contacts'} would get a message now with today's plan and where you
                are staying. This demo sends nothing.
              </p>
            </div>
            <Button variant="primary" icon={<CircleCheck size={16} />} onClick={() => checkIn(missed[0].id)}>
              I'm OK, tell them
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <SectionHeader
            title="Check-ins"
            subtitle={`Demo clock: ${formatShortDate(now)}, ${formatTime(now)}`}
            icon={<Clock size={18} />}
          />
          <ul className="space-y-2">
            {checkIns.map((c) => {
              const status = checkInStatus(c, clock)
              return (
                <li key={c.id} className="flex items-center gap-3 rounded-lg border border-alpine-100 px-3 py-2 dark:border-slate-800">
                  <span className="w-28 shrink-0 text-xs text-slate-500 dark:text-slate-400">
                    {formatShortDate(c.at)}, {formatTime(c.at)}
                  </span>
                  <span className="min-w-0 flex-1 text-sm">{c.label}</span>
                  <Badge tone={statusTone[status]}>{statusLabel[status]}</Badge>
                  {status === 'due' ? (
                    <Button size="sm" variant="primary" onClick={() => checkIn(c.id)}>
                      I'm OK
                    </Button>
                  ) : null}
                </li>
              )
            })}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" icon={<FastForward size={14} />} onClick={() => skipAhead(20)}>
              Demo: jump 20 minutes ahead
            </Button>
            <Button size="sm" variant="ghost" onClick={resetDemo}>
              Reset the demo
            </Button>
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeader title="If you go quiet" icon={<BellRing size={18} />} />
          {focus ? (
            <ol className="space-y-3">
              {escalationSteps(focus, contacts).map((step, index) => (
                <li key={step.at} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-alpine-800 text-xs font-bold text-white">
                    {index + 1}
                  </span>
                  <span className="text-sm">
                    <span className="block font-medium">
                      {formatTime(step.at)} · {step.who === 'you' ? 'Only you' : 'Your contacts'}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">{step.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">No check-ins left on this trip.</p>
          )}
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            If you do not tap "I'm OK", you get two reminders and your contacts are emailed 15 minutes after the check-in time. Alerts go only by email, to registered Caravan users.
          </p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <SectionHeader title="Who knows where you are" icon={<UserRound size={18} />} />
          <ul className="space-y-2">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-lg border border-alpine-100 px-3 py-2 dark:border-slate-800">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{c.name}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {c.relation} · emailed at {c.email}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant={c.seesPlan ? 'secondary' : 'ghost'}
                  icon={c.seesPlan ? <Eye size={14} /> : <EyeOff size={14} />}
                  onClick={() => toggleSeesPlan(c.id)}
                  aria-pressed={c.seesPlan}
                  aria-label={`${c.name} can see my plan`}
                >
                  {c.seesPlan ? 'Sees my plan' : 'Alerts only'}
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            They see today's plan, tonight's stay and your transport. They never see your money or your chats.
          </p>
        </Card>

        <Card className="p-5">
          <SectionHeader
            title="Emergency card"
            subtitle="Saved on this phone, works with no signal"
            icon={<Siren size={18} />}
          />
          <a
            href={`tel:${emergency.emergencyNumber}`}
            className="flex items-center gap-3 rounded-lg bg-red-600 px-4 py-3 font-semibold text-white hover:bg-red-700"
          >
            <Phone size={18} />
            Call {emergency.emergencyNumber}, emergency number in {emergency.country}
          </a>
          <dl className="mt-4 space-y-2 text-sm">
            <Row label="Staying at" value={emergency.stayAddressHint} />
            <Row label="Hospital" value={emergency.nearestHospitalHint} />
            <Row label="Insurance" value={`${emergency.insurer} · ${emergency.policyHint}`} />
          </dl>
          <p className="mt-3 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" />
            Your insurance details stay on this device unless you choose to share them.
          </p>
        </Card>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
