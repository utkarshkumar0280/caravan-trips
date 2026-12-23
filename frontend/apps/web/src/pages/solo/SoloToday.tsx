import { Check, Sparkles, Wallet } from 'lucide-react'
import { SoloLayout } from '../../components/layout/SoloLayout'
import { AlertsNeedAnAccount, CheckInCard } from '../../components/solo/CheckInCard'
import { Badge, Card, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { DEMO_TONIGHT, demoSharedTaxi } from '../../data/soloTrip'
import { statusOf } from '../../lib/checkIns'
import { formatMoney } from '../../lib/money'
import { formatShortDate } from '../../lib/dates'
import { useSoloDemo } from '../../store/useSoloDemo'
import { YourToday } from './YourToday'
import { useSoloView, type SoloPageProps } from './useSoloView'

/**
 * The solo trip home: Today (DESIGN.md 7.14). The check-in sits at the top
 * because it is the one thing with a deadline, then today's plan, what today
 * costs, and what Caravan suggests.
 */
export function SoloToday({ trip: yours }: SoloPageProps) {
  return yours?.members ? <YourToday trip={yours} /> : <DemoToday trip={yours} />
}

/** The demo, and a trip that somebody set up on this device without an account. */
function DemoToday({ trip: yours }: SoloPageProps) {
  const view = useSoloView(yours)
  const { trip } = view
  const demo = useSoloDemo()
  const tonight = demo.checkIns.find((c) => c.id === DEMO_TONIGHT)
  const status = tonight ? statusOf(tonight, Date.parse(demo.now)) : 'upcoming'
  // Confirming the suggestion puts the taxi in today's plan, so its cost counts too.
  const today =
    view.kind === 'demo' && demo.suggestion === 'confirmed'
      ? [...trip.today, demoSharedTaxi].sort((a, b) => a.at.localeCompare(b.at))
      : trip.today
  const spentToday = today.reduce((total, item) => total + (item.cost ?? 0), 0)

  return (
    <SoloLayout view={view}>
      <div className="space-y-5">
        <div>
          <p className="text-sm font-semibold tracking-wide text-bonfire-600 uppercase dark:text-bonfire-400">
            {view.kind === 'demo' ? 'Solo demo' : 'Your trip'}
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold">Today in {trip.destination}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {formatShortDate(trip.startDate)} to {formatShortDate(trip.endDate)} · on your own
          </p>
        </div>

        {view.kind === 'demo' ? (
          <CheckInCard
            done={status === 'done'}
            missed={status === 'missed'}
            onCheckIn={() => demo.checkIn(DEMO_TONIGHT)}
            contactNames={trip.contacts.map((c) => c.name)}
          />
        ) : (
          <AlertsNeedAnAccount contacts={trip.contacts} />
        )}

        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card className="p-5">
            <SectionHeader
              title="Today's plan"
              subtitle="Loose on purpose. Nothing here is booked."
              icon={<Check size={18} />}
            />
            {today.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Nothing yet. With an account you can plan every day here.
              </p>
            ) : null}
            <ol className="space-y-3">
              {today.map((item) => (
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

            {/* A suggestion about Rishikesh makes no sense on somebody's real trip. */}
            {view.kind !== 'demo' ? null : (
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
                    {demo.suggestion === 'open' ? (
                      <>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          Share the taxi to Neer Garh with two people from your hostel and it costs
                          you ₹120 instead of ₹420.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => demo.answerSuggestion('confirmed')}
                          >
                            Confirm
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => demo.answerSuggestion('dismissed')}
                          >
                            Not now
                          </Button>
                        </div>
                        <p className="mt-2 text-xs text-slate-400">
                          An example of what the AI will do. Nothing changes until you press
                          Confirm.
                        </p>
                      </>
                    ) : (
                      <>
                        <p
                          role="status"
                          className="mt-1 text-sm text-slate-600 dark:text-slate-300"
                        >
                          {demo.suggestion === 'confirmed'
                            ? "Done. The shared taxi is in today's plan."
                            : 'Fine, your plan stays as it is.'}
                        </p>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="mt-2"
                          onClick={() => demo.answerSuggestion('open')}
                        >
                          Undo
                        </Button>
                      </>
                    )}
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
