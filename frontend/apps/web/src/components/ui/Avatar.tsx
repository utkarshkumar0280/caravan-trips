import { getTraveller } from '../../store/selectors'
import { cx } from '../../lib/cx'

const sizes = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
}

/** What an avatar needs to know about someone. The demo's travellers fit it as they are. */
export interface Person {
  id: string
  name: string
  shortName: string
  initials: string
  color: string
}

// Dark enough for white letters on every one of them.
const COLOURS = ['#1d4ed8', '#b45309', '#047857', '#7c3aed', '#be123c', '#0e7490', '#4d7c0f']

/** A real member, who picked no colour. The same person always gets the same one. */
export function personFrom({ id, name }: { id: string; name: string }): Person {
  const words = name.trim().split(/\s+/)
  const initials = words.length > 1 ? words[0][0] + words[words.length - 1][0] : name.slice(0, 2)
  const sum = [...id].reduce((total, letter) => total + letter.charCodeAt(0), 0)
  return {
    id,
    name,
    shortName: words[0],
    initials: initials.toUpperCase(),
    color: COLOURS[sum % COLOURS.length],
  }
}

interface PersonAvatarProps {
  person: Person
  size?: keyof typeof sizes
  ring?: boolean
  className?: string
}

/** Someone on the demo trip, by id. */
export function Avatar({
  travellerId,
  ...rest
}: Omit<PersonAvatarProps, 'person'> & { travellerId: string }) {
  return <PersonAvatar person={getTraveller(travellerId)} {...rest} />
}

export function PersonAvatar({ person, size = 'sm', ring, className }: PersonAvatarProps) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        sizes[size],
        ring && 'ring-2 ring-white dark:ring-slate-900',
        className,
      )}
      style={{ backgroundColor: person.color }}
      title={person.name}
      aria-label={person.name}
    >
      {person.initials}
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
