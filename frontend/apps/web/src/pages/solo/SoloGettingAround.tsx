import { useState } from 'react'
import { AlertTriangle, Bus, Car, Footprints, Plane, Send, Train, type LucideIcon } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { soloTripSeed } from '../../data/soloTrip'
import { useSoloStore } from '../../store/useSoloStore'
import { formatMoney } from '../../lib/money'
import { formatShortDate } from '../../lib/dates'
import type { TravelLeg } from '../../types/solo'

/*
  Getting around: an "arrival plan" for every leg.

  Arriving somewhere new, tired, with a bag and nobody to watch it, is where
  solo travellers get lost or overcharged. So each leg says, before you go:
  - the fair price range, so a driver's number can be checked in one glance
  - exactly what to do when you step out (which exit, where the booth is)
  - the scam people meet on this route
  And one button sends the ride to your contacts.
*/

const MODE_ICON: Record<TravelLeg['mode'], LucideIcon> = {
  train: Train,
  bus: Bus,
  taxi: Car,
  auto: Car,
  walk: Footprints,
  flight: Plane,
}

export function SoloGettingAround() {
  const contacts = useSoloStore((s) => s.contacts)
  const [shared, setShared] = useState<string[]>([])
  const names = contacts.map((c) => c.name).join(' and ')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Getting around</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          A plan for every arrival, and the fair price, so you are never guessing at a taxi stand.
        </p>
      </div>

      <ol className="space-y-4">
        {soloTripSeed.legs.map((leg) => {
          const Icon = MODE_ICON[leg.mode]
          const isShared = shared.includes(leg.id)
          return (
            <li key={leg.id}>
              <Card className="p-5">
                <div className="flex flex-wrap items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-alpine-100 text-alpine-800 dark:bg-alpine-900/50 dark:text-alpine-200">
                    <Icon size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatShortDate(leg.date)} · {leg.departs} to {leg.arrives}
                    </p>
                    <p className="font-semibold">
                      {leg.from} to {leg.to}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Fair price</p>
                    <p className="font-semibold tabular-nums">
                      {formatMoney(leg.fairFareMin)} to {formatMoney(leg.fairFareMax)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-[1.3fr_1fr]">
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase dark:text-slate-400">When you get there</p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                      {leg.arrivalPlan.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                  {leg.watchOutFor ? (
                    <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      {leg.watchOutFor}
                    </p>
                  ) : null}
                </div>

                {leg.mode === 'taxi' || leg.mode === 'auto' ? (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <Button
                      size="sm"
                      icon={<Send size={14} />}
                      disabled={isShared}
                      onClick={() => setShared([...shared, leg.id])}
                    >
                      {isShared ? 'Shared' : 'Send this ride to my contacts'}
                    </Button>
                    {isShared ? (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        In the real app, {names || 'your contacts'} would get the vehicle number and route. Nothing was sent.
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            </li>
          )
        })}
      </ol>
      <p className="text-xs text-slate-500 dark:text-slate-400">Fares in the demo are made up. Real ones would come from recent trips and official rate lists.</p>
    </div>
  )
}
