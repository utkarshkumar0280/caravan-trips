import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MessagesSquare, RotateCcw, Users } from 'lucide-react'
import { trip, useTripStore } from '../store/useTripStore'
import { commentTargetLabel, getTraveller, useLedger } from '../store/selectors'
import { formatMoney } from '../lib/money'
import { relativeTime } from '../lib/dates'
import { Avatar } from '../components/ui/Avatar'
import { Badge, Card, EmptyState, SectionHeader } from '../components/ui/Card'
import { cx } from '../lib/cx'
import { Button } from '../components/ui/Button'
import { CommentThread } from '../components/CommentThread'
import { ExportMenu } from '../components/ExportMenu'
import { CrewRoles } from '../components/crew/CrewRoles'
import { RoleBadge } from '../components/RoleBadge'
import { roleOf } from '../lib/roles'
import { routes } from '../routes'

export function Crew() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">The crew</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Four of us, one ledger, and somewhere to argue about the plan before it is too late.
          </p>
        </div>
        <ExportMenu scope="everything" label="Export pack" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {trip.travellers.map((traveller) => (
          <TravellerCard key={traveller.id} travellerId={traveller.id} />
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card className="p-5">
          <SectionHeader
            icon={<MessagesSquare size={18} />}
            title="Crew wall"
            subtitle="Anything that is not tied to one day or one expense."
          />
          <CommentThread
            targetType="general"
            targetId="wall"
            placeholder="Say what you think. Ideas, objections, requests."
          />
        </Card>

        <div className="space-y-5">
          <CrewRoles />
          <CommentFeed />
          <DangerZone />
        </div>
      </div>
    </div>
  )
}

function TravellerCard({ travellerId }: { travellerId: string }) {
  const traveller = getTraveller(travellerId)
  const ledger = useLedger()
  const budgets = useTripStore((s) => s.budgets)
  const role = useTripStore((s) => roleOf(s.roles, travellerId))
  const wasRemoved = useTripStore((s) => s.removed.includes(travellerId))
  const commentCount = useTripStore(
    (s) => s.comments.filter((comment) => comment.authorId === travellerId).length,
  )

  const share = ledger.perPerson[travellerId] ?? { paid: 0, planned: 0, total: 0 }
  const paidOut = ledger.paidBy[travellerId] ?? 0
  const net = ledger.net[travellerId] ?? 0
  const budget = budgets.perPerson[travellerId]

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <Avatar travellerId={travellerId} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {traveller.name}
            {wasRemoved ? <Badge tone="neutral">Removed</Badge> : <RoleBadge role={role} />}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">travelling from {traveller.from}</p>
          {traveller.note ? (
            <Badge tone="alpine" className="mt-1.5">
              {traveller.note}
            </Badge>
          ) : null}
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Paid out</dt>
          <dd className="font-medium">{formatMoney(paidOut)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Their trip cost</dt>
          <dd className="font-medium">{formatMoney(share.total)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Budget</dt>
          <dd className="font-medium">{budget == null ? 'not set' : formatMoney(budget)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Balance</dt>
          <dd
            className={cx(
              'font-medium',
              net > 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : net < 0
                  ? 'text-bonfire-700 dark:text-bonfire-400'
                  : 'text-slate-500',
            )}
          >
            {net > 0 ? `owed ${formatMoney(net)}` : net < 0 ? `owes ${formatMoney(-net)}` : 'square'}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs text-slate-400">
        {commentCount === 0
          ? 'No comments yet'
          : `${commentCount} comment${commentCount === 1 ? '' : 's'} on the plan`}
      </p>
    </Card>
  )
}

function CommentFeed() {
  const comments = useTripStore((s) => s.comments)
  const [filter, setFilter] = useState<string>('all')

  const feed = useMemo(
    () =>
      comments
        .filter((comment) => filter === 'all' || comment.authorId === filter)
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 25),
    [comments, filter],
  )

  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Users size={18} />}
        title="Everything everyone said"
        subtitle="Comments from across the days, expenses and bookings."
      />

      <div className="mb-3 flex flex-wrap gap-1.5">
        <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>
          Everyone
        </FilterChip>
        {trip.travellers.map((traveller) => (
          <FilterChip
            key={traveller.id}
            active={filter === traveller.id}
            onClick={() => setFilter(traveller.id)}
          >
            {traveller.shortName}
          </FilterChip>
        ))}
      </div>

      {feed.length === 0 ? (
        <EmptyState
          title="Nothing said yet"
          hint="Comments posted on any day, expense or booking show up here."
        />
      ) : (
        <ul className="space-y-3">
          {feed.map((comment) => (
            <li key={comment.id} className="flex gap-2.5">
              <Avatar travellerId={comment.authorId} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span
                    className="text-sm font-semibold"
                    style={{ color: getTraveller(comment.authorId).color }}
                  >
                    {getTraveller(comment.authorId).shortName}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    on{' '}
                    {comment.targetType === 'day' ? (
                      <Link
                        to={routes.day(comment.targetId)}
                        className="underline-offset-2 hover:underline"
                      >
                        {commentTargetLabel(comment)}
                      </Link>
                    ) : (
                      commentTargetLabel(comment)
                    )}{' '}
                    · {relativeTime(comment.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                  {comment.text}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'rounded-full border px-2.5 py-1 text-xs font-medium transition',
        active
          ? 'border-alpine-700 bg-alpine-800 text-white'
          : 'border-alpine-200 text-slate-600 hover:border-alpine-400 dark:border-slate-700 dark:text-slate-300',
      )}
    >
      {children}
    </button>
  )
}

function DangerZone() {
  const resetToSeed = useTripStore((s) => s.resetToSeed)
  const [confirming, setConfirming] = useState(false)

  return (
    <Card className="p-5">
      <SectionHeader
        icon={<RotateCcw size={18} />}
        title="Start over"
        subtitle="Wipes every expense, comment, tick and budget on this device."
      />
      {confirming ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="danger"
            onClick={() => {
              resetToSeed()
              setConfirming(false)
            }}
          >
            Yes, reset everything
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="danger" onClick={() => setConfirming(true)}>
          Reset to the original plan
        </Button>
      )}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        Export a PDF or Excel copy first if you want to keep a record. There is no undo.
      </p>
    </Card>
  )
}
