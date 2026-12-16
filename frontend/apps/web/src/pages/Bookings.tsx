import {
  AlertCircle,
  Bed,
  Car,
  CircleCheck,
  CircleDashed,
  Copy,
  MapPin,
  Plane,
  ShieldCheck,
  Train,
} from 'lucide-react'
import { useState } from 'react'
import type { Booking } from '../types/trip'
import { trip } from '../store/useTripStore'
import { hasPrivateRefs } from '../data/loadTrip'
import { getTraveller, useCommentCount } from '../store/selectors'
import { formatDateTime } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { Avatar } from '../components/ui/Avatar'
import { Badge, Card, SectionHeader } from '../components/ui/Card'
import { cx } from '../lib/cx'
import { CommentThread } from '../components/CommentThread'

const TYPE_ICON = { flight: Plane, train: Train, stay: Bed, taxi: Car, activity: MapPin }

export function Bookings() {
  const booked = trip.bookings.filter((b) => b.status === 'booked')
  const toBook = trip.bookings.filter((b) => b.status === 'to-book')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Bookings</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          What is locked in, and what is still open. Every open item has a cost estimate in the tracker.
        </p>
      </div>

      {!hasPrivateRefs ? (
        <Card className="flex gap-3 border-alpine-200 bg-alpine-50 p-4 dark:border-slate-700 dark:bg-slate-800">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-alpine-600 dark:text-alpine-300" />
          <div className="text-sm">
            <p className="font-medium">PNRs and confirmation codes are not in this app</p>
            <p className="mt-0.5 text-slate-600 dark:text-slate-300">
              They are deliberately kept out of the repository. Copy{' '}
              <code className="rounded bg-white px-1 py-0.5 text-xs dark:bg-slate-900">
                src/data/private.local.example.json
              </code>{' '}
              to{' '}
              <code className="rounded bg-white px-1 py-0.5 text-xs dark:bg-slate-900">
                private.local.json
              </code>{' '}
              and they will appear here on your machine only.
            </p>
          </div>
        </Card>
      ) : null}

      <section>
        <SectionHeader
          icon={<CircleCheck size={18} />}
          title={`Booked (${booked.length})`}
          subtitle="Keep an offline copy of each of these on your phone."
        />
        <div className="grid gap-4 lg:grid-cols-2">
          {booked.map((booking) => (
            <BookingCard key={booking.id} booking={booking} />
          ))}
        </div>
      </section>

      <section>
        <SectionHeader
          icon={<CircleDashed size={18} />}
          title={`Still to book (${toBook.length})`}
          subtitle="In the order Rajiv would attack them."
        />
        <div className="grid gap-4 lg:grid-cols-2">
          {toBook.map((booking) => (
            <BookingCard key={booking.id} booking={booking} />
          ))}
        </div>
      </section>
    </div>
  )
}

function BookingCard({ booking }: { booking: Booking }) {
  const Icon = TYPE_ICON[booking.type]
  const isBooked = booking.status === 'booked'
  const commentCount = useCommentCount('booking', booking.id)
  const [copied, setCopied] = useState(false)

  const copyAddress = async () => {
    if (!booking.address) return
    try {
      await navigator.clipboard.writeText(booking.address)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Card className={cx('p-5', !isBooked && 'border-dashed border-amber-300 dark:border-amber-800')}>
      <div className="flex items-start gap-3">
        <span
          className={cx(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
            isBooked
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
          )}
        >
          <Icon size={18} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{booking.title}</h3>
            <Badge tone={isBooked ? 'pine' : 'amber'}>{isBooked ? 'Booked' : 'To book'}</Badge>
          </div>
          {booking.provider ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">{booking.provider}</p>
          ) : null}
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {formatDateTime(booking.start)}
            {booking.end ? ` to ${formatDateTime(booking.end)}` : ''}
          </p>
        </div>

        {booking.amount != null ? (
          <div className="shrink-0 text-right">
            <p className="font-semibold">{formatMoney(booking.amount)}</p>
            {booking.paidById ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {getTraveller(booking.paidById).shortName} paid
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {booking.travellerIds.map((id) => (
          <span
            key={id}
            className="inline-flex items-center gap-1 rounded-full bg-alpine-50 py-0.5 pr-2 pl-0.5 text-xs dark:bg-slate-800"
          >
            <Avatar travellerId={id} size="xs" />
            {getTraveller(id).shortName}
          </span>
        ))}
      </div>

      <dl className="mt-3 space-y-1.5 border-t border-alpine-100 pt-3 text-sm dark:border-slate-800">
        {booking.details.map((detail) => (
          <div key={detail.label} className="flex gap-3">
            <dt className="w-28 shrink-0 text-xs text-slate-500 dark:text-slate-400">{detail.label}</dt>
            <dd className="min-w-0 flex-1 text-slate-700 dark:text-slate-200">{detail.value}</dd>
          </div>
        ))}
      </dl>

      {booking.address ? (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-alpine-50 p-2.5 dark:bg-slate-800">
          <MapPin size={14} className="mt-0.5 shrink-0 text-alpine-500" />
          <p className="min-w-0 flex-1 text-sm text-slate-700 dark:text-slate-200">{booking.address}</p>
          <button
            type="button"
            onClick={copyAddress}
            className="shrink-0 text-xs font-medium text-alpine-700 hover:text-alpine-900 dark:text-alpine-300"
          >
            {copied ? (
              'Copied'
            ) : (
              <span className="inline-flex items-center gap-1">
                <Copy size={12} /> Copy
              </span>
            )}
          </button>
        </div>
      ) : null}

      {booking.cancellation ? (
        <p className="mt-2 flex gap-1.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          {booking.cancellation}
        </p>
      ) : null}

      {booking.note ? (
        <p className="mt-2 text-xs text-slate-500 italic dark:text-slate-400">{booking.note}</p>
      ) : null}

      <div className="mt-3 border-t border-alpine-100 pt-3 dark:border-slate-800">
        <CommentThread
          targetType="booking"
          targetId={booking.id}
          collapsible
          placeholder={commentCount ? 'Add to the thread' : 'Anything to flag on this booking?'}
        />
      </div>
    </Card>
  )
}
