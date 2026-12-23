/**
 * Changes that were made on this device and have not reached the server yet
 * (ADR-0003, ADR-0025). Only plain functions live here, so every rule can be tested
 * without a screen, a clock or a network.
 *
 * Think of a pile of letters by the door. You keep living with what you wrote,
 * and the postman takes the pile, oldest first, when the road is open again.
 */

/** Anything that belongs to a trip. `version` goes up by one with every change. */
export interface Item {
  id: string
  version?: number
}

export interface Change<T extends Item = Item, Kind extends string = string> {
  /** Sent with the request, the same one on every try, so the server never does it twice. */
  key: string
  tripId: string
  kind: Kind
  do: 'add' | 'change' | 'remove'
  /** Which item. Something just added has no id from the server yet, so there it is the key. */
  id: string
  /** The version the person was looking at. */
  basedOn: number
  /** How it should be. For a removal: how it was, so the screen can still name it. */
  item: T
  /** More than 0 means the server may have it already, even if we never heard back. */
  tries: number
}

const versionOf = (item: Item) => item.version ?? 1

/**
 * Put a change on the pile. A change to something still on the pile is folded
 * into it, but only while it was never sent. Once it may have reached the server,
 * the only safe thing is another letter.
 */
export function addToPile<C extends Change>(pile: readonly C[], next: C): C[] {
  const at = pile.findLastIndex((c) => c.kind === next.kind && c.id === next.id)
  const last = pile[at]
  if (!last || last.tries > 0 || last.do === 'remove') return [...pile, next]

  const rest = pile.filter((_, i) => i !== at)
  // Added and removed with no signal in between: nobody ever has to know.
  if (last.do === 'add' && next.do === 'remove') return rest
  const folded =
    last.do === 'add'
      ? { ...last, item: next.item }
      : { ...next, key: last.key, basedOn: last.basedOn }
  return pile.map((c, i) => (i === at ? folded : c))
}

/** What the screen shows: the server's list with the pile already done to it. */
export function withPile<T extends Item>(
  items: readonly T[],
  pile: readonly Change<T>[],
): { items: T[]; waiting: Set<string> } {
  let list = [...items]
  const waiting = new Set<string>()
  for (const change of pile) {
    if (change.do === 'remove') {
      list = list.filter((i) => i.id !== change.id)
      continue
    }
    waiting.add(change.id)
    const version = change.do === 'add' ? 1 : change.basedOn + 1
    const item = { ...change.item, id: change.id, version }
    list = list.some((i) => i.id === change.id)
      ? list.map((i) => (i.id === change.id ? item : i))
      : [...list, item]
  }
  return { items: list, waiting }
}

/** The change a person just made, based on what their screen shows. */
export function changeTo<T extends Item, Kind extends string>(
  kind: Kind,
  tripId: string,
  item: T,
  action: 'change' | 'remove',
  key: string,
): Change<T, Kind> {
  return { key, tripId, kind, do: action, id: item.id, basedOn: versionOf(item), item, tries: 0 }
}

/** The server answered an "add" with the real id. Later letters about it must use that one. */
export function swapInRealId<C extends Change>(pile: readonly C[], key: string, id: string): C[] {
  return pile.map((c) => (c.id === key ? { ...c, id, item: { ...c.item, id } } : c))
}

/** The server's list after it said how one item is now, or that it is gone (`null`). */
export function put<T extends Item>(items: readonly T[], id: string, now: T | null): T[] {
  if (!now) return items.filter((i) => i.id !== id)
  return items.some((i) => i.id === now.id)
    ? items.map((i) => (i.id === now.id ? now : i))
    : [...items, now]
}
