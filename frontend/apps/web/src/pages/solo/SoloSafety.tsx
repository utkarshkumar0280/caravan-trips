import { BellRing, Clock, FastForward, Phone, Siren, UserRound } from 'lucide-react'
import { SoloLayout } from '../../components/layout/SoloLayout'
import { AlertsNotOnYet, CheckInCard, IfYouGoQuiet } from '../../components/solo/CheckInCard'
import { ContactList } from '../../components/solo/ContactList'
import { useTripChange } from '../../components/trip/useTripChange'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { DEMO_TONIGHT, type TrustedContact } from '../../data/soloTrip'
import { statusOf, type CheckInStatus } from '../../lib/checkIns'
import { formatDateTime } from '../../lib/dates'
import { useSoloDemo } from '../../store/useSoloDemo'
import { useSoloView, type SoloPageProps } from './useSoloView'

/**
 * Safety (DESIGN.md 7.15). The top fear in the research was "something happens
 * and nobody knows". So this page answers three things: who knows where I am,
 * what happens if I go quiet, and what do I do in an emergency.
 */
const STATUS: Record<
  CheckInStatus,
  { label: string; tone: 'pine' | 'amber' | 'neutral' | 'bonfire' }
> = {
  done: { label: 'Done', tone: 'pine' },
  due: { label: 'Due now', tone: 'amber' },
  upcoming: { label: 'Coming up', tone: 'neutral' },
  missed: { label: 'Missed', tone: 'bonfire' },
}

export function SoloSafety({ trip: yours }: SoloPageProps) {
  const view = useSoloView(yours)
  const demo = useSoloDemo()
  const { contacts } = view.trip
  const names = contacts.map((c) => c.name)
  const now = Date.parse(demo.now)
  const tonight = demo.checkIns.find((c) => c.id === DEMO_TONIGHT)
  const status = tonight ? statusOf(tonight, now) : 'upcoming'

  return (
    <SoloLayout view={view}>
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-3xl font-bold">Safety</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            Who knows where you are, and what happens if you go quiet.
          </p>
        </div>

        {view.kind === 'demo' ? (
          <CheckInCard
            done={status === 'done'}
            missed={status === 'missed'}
            onCheckIn={() => demo.checkIn(DEMO_TONIGHT)}
            contactNames={names}
          />
        ) : (
          <AlertsNotOnYet contacts={contacts} />
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5">
            <SectionHeader
              title="Who knows where you are"
              subtitle={
                view.kind === 'demo'
                  ? 'They never see your money.'
                  : 'Only you can see this list. They will need a Caravan account to get alerts.'
              }
              icon={<UserRound size={18} />}
            />
            {view.kind === 'demo' ? (
              <ContactList contacts={contacts} onChange={demo.setContacts} />
            ) : yours ? (
              <YourContacts trip={yours} />
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {names.length ? `${names.join(' and ')}. ` : 'Nobody yet. '}
                Create an account to change this and keep your trip.
              </p>
            )}
          </Card>

          {view.kind === 'demo' ? (
            <Card className="p-5">
              <SectionHeader
                title="Check-ins"
                subtitle={`Demo clock: ${formatDateTime(demo.now)}`}
                icon={<Clock size={18} />}
              />
              <ul className="space-y-2">
                {demo.checkIns.map((c) => {
                  const { label, tone } = STATUS[statusOf(c, now)]
                  return (
                    <li key={c.id} className="flex items-center gap-3 text-sm">
                      <span className="w-32 shrink-0 text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(c.at)}
                      </span>
                      <span className="min-w-0 flex-1">{c.label}</span>
                      <Badge tone={tone}>{label}</Badge>
                    </li>
                  )
                })}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  icon={<FastForward size={14} />}
                  onClick={() => demo.jumpAhead(50)}
                >
                  Demo: jump 50 minutes ahead
                </Button>
                <Button size="sm" variant="ghost" onClick={demo.reset}>
                  Reset the demo
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="p-5">
              <SectionHeader
                title="If you go quiet"
                subtitle="How it will work once alerts are on."
                icon={<BellRing size={18} />}
              />
              <IfYouGoQuiet contactNames={names} />
            </Card>
          )}

          <Card className="p-5">
            <SectionHeader
              title="Emergency card"
              subtitle={
                view.kind === 'demo' ? 'Saved on this phone, works with no signal.' : undefined
              }
              icon={<Siren size={18} />}
            />
            {view.kind === 'demo' ? (
              <>
                <a
                  href={`tel:${view.trip.emergencyNumber}`}
                  className="flex items-center gap-3 rounded-lg bg-red-600 px-4 py-3 font-semibold text-white hover:bg-red-700"
                >
                  <Phone size={18} />
                  Call {view.trip.emergencyNumber}, emergency number in {view.trip.country}
                </a>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  Staying at {view.trip.stay}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Caravan does not know {view.trip.destination}'s emergency number yet. Look it up
                before you go and save it in your phone, with your hotel's address and your
                insurer's number.
              </p>
            )}
          </Card>
        </div>
      </div>
    </SoloLayout>
  )
}

function YourContacts({ trip }: { trip: NonNullable<SoloPageProps['trip']> }) {
  const { change, busy, problem } = useTripChange()
  const save = (contacts: TrustedContact[]) =>
    void change((server) =>
      server.saveSetup(trip.id, { style: trip.style, checkIn: trip.checkIn, contacts }),
    )
  return (
    <>
      <ContactList contacts={trip.contacts ?? []} onChange={save} busy={busy} />
      {problem ? (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {problem}
        </p>
      ) : null}
    </>
  )
}
