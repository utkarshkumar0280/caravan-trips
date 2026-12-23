import { Coffee, HeartHandshake, ShieldCheck, UserPlus } from 'lucide-react'
import { SoloLayout } from '../../components/layout/SoloLayout'
import { InviteLinkCard } from '../../components/trip/InviteLinkCard'
import { Badge, Card, EmptyState, SectionHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ButtonLink } from '../../components/ui/ButtonLink'
import { demoPlans } from '../../data/soloTrip'
import { formatShortDate } from '../../lib/dates'
import { useAuthStore } from '../../store/useAuthStore'
import { useSoloDemo } from '../../store/useSoloDemo'
import { routes } from '../../routes'
import { useSoloView, type SoloPageProps } from './useSoloView'

/**
 * Meet people (DESIGN.md 7.18): company when you want it, never forced. Only
 * plans run by hostels and guides, in public places. No plans between
 * travellers (Utkarsh, Dec 18). At the end you can bring a friend, which turns
 * this into a group trip (ADR-0021).
 */
export function SoloPeople({ trip: yours }: SoloPageProps) {
  const view = useSoloView(yours)
  const account = useAuthStore((s) => s.account)

  return (
    <SoloLayout view={view}>
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-3xl font-bold">Meet people</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            Small plans run by hostels and guides, in public places. Only first names are shared,
            never phone numbers.
          </p>
        </div>

        {view.kind === 'demo' ? (
          <HostedPlans />
        ) : (
          <EmptyState
            icon={<HeartHandshake size={28} />}
            title="No plans near you yet"
            hint="Hostels and guides cannot add plans to Caravan yet. Ask at your hostel's desk: most run a walk or a dinner."
          />
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5">
            <SectionHeader title="Eating alone, made easy" icon={<Coffee size={18} />} />
            <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-300">
              <li>Look for cafes with one long shared table.</li>
              <li>Go a little early and ask for a seat at the counter.</li>
              <li>Hostel dinners are for exactly this.</li>
            </ul>
          </Card>

          {yours?.members ? (
            <InviteLinkCard trip={yours} />
          ) : (
            <Card className="p-5">
              <SectionHeader
                title="Bring a friend along"
                subtitle="On your own trip you get a link to share. When a friend joins, it becomes a group trip, and your budget and safety contacts stay private."
                icon={<UserPlus size={18} />}
              />
              <ButtonLink to={account ? routes.soloSetup : `${routes.signUp}?kind=solo`} size="sm">
                {account ? 'Plan your own trip' : 'Create an account'}
              </ButtonLink>
            </Card>
          )}
        </div>
      </div>
    </SoloLayout>
  )
}

function HostedPlans() {
  const joined = useSoloDemo((s) => s.joined)
  const toggle = useSoloDemo((s) => s.toggleJoined)

  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {demoPlans.map((plan) => {
        const isIn = joined.includes(plan.id)
        return (
          <li key={plan.id}>
            <Card className="flex h-full flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatShortDate(plan.date)} · {plan.time}
                  </p>
                  <h2 className="mt-0.5 font-semibold">{plan.title}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {plan.host} · {plan.where}
                  </p>
                </div>
                <Badge tone={isIn ? 'pine' : 'neutral'} className="shrink-0">
                  {isIn ? 'You are in' : `${plan.spotsLeft} spots`}
                </Badge>
              </div>
              <p className="mt-3 mb-4 flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                <ShieldCheck
                  size={16}
                  className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                />
                {plan.safetyNote}
              </p>
              <Button
                size="sm"
                variant={isIn ? 'ghost' : 'primary'}
                className="mt-auto self-start"
                aria-label={`${isIn ? 'Leave' : 'Join'} ${plan.title}`}
                onClick={() => toggle(plan.id)}
              >
                {isIn ? 'Leave this plan' : 'Join'}
              </Button>
            </Card>
          </li>
        )
      })}
    </ul>
  )
}
