import { getTraveller } from '../../store/selectors'
import { cx } from '../../lib/cx'

const sizes = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
}

interface AvatarProps {
  travellerId: string
  size?: keyof typeof sizes
  ring?: boolean
  className?: string
}

export function Avatar({ travellerId, size = 'sm', ring, className }: AvatarProps) {
  const traveller = getTraveller(travellerId)
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        sizes[size],
        ring && 'ring-2 ring-white dark:ring-slate-900',
        className,
      )}
      style={{ backgroundColor: traveller.color }}
      title={traveller.name}
      aria-label={traveller.name}
    >
      {traveller.initials}
    </span>
  )
}

export function AvatarStack({
  travellerIds,
  size = 'xs',
}: {
  travellerIds: string[]
  size?: keyof typeof sizes
}) {
  return (
    <span className="flex -space-x-1.5">
      {travellerIds.map((id) => (
        <Avatar key={id} travellerId={id} size={size} ring />
      ))}
    </span>
  )
}
