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

/**
 * One person's tick or reaction, put on or taken off (ADR-0026). Two of them never
 * clash: it doesn't matter who came first. So a mark names no version, and it is
 * done *to* the newest item, whatever that is, instead of replacing it.
 */
export interface Mark {
  by: string
  on: boolean
  at: string
  /** Which reaction. Without it, this is a tick. */
  emoji?: string
}

export interface Change<T extends Item = Item, Kind extends string = string> {
  /** Sent with the request, the same one on every try, so the server never does it twice. */
  key: string
  tripId: string
  kind: Kind
  do: 'add' | 'change' | 'remove' | 'mark'
  /** Which item. Something just added has no id from the server yet, so there it is the key. */
  id: string
  /** The version the person was looking at. */
  basedOn: number
  /** How it should be. For a removal: how it was, so the screen can still name it. */
  item: T
  /** Only for `mark`. */
  mark?: Mark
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
  const same = (c: Change) => c.kind === next.kind && c.id === next.id
  if (next.do === 'mark') {
    const isIt = (c: Change) => same(c) && c.do === 'mark' && c.mark?.emoji === next.mark?.emoji
    const at = pile.findLastIndex(isIt)
    // Ticked and unticked again before anyone heard of it: nothing happened.
    if (pile[at]?.tries === 0 && pile[at].mark?.on !== next.mark?.on)
      return pile.filter((_, i) => i !== at)
    return [...pile, next]
  }
  const at = pile.findLastIndex(same)
  const last = pile[at]
  if (!last || last.tries > 0 || last.do === 'remove' || last.do === 'mark') return [...pile, next]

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
  doMark: (item: T, mark: Mark) => T = (item) => item,
): { items: T[]; waiting: Set<string> } {
  let list = [...items]
  const waiting = new Set<string>()
  for (const change of pile) {
    if (change.do === 'remove') {
      list = list.filter((i) => i.id !== change.id)
      continue
    }
    waiting.add(change.id)
    const { mark } = change
    if (mark) {
      list = list.map((i) => (i.id === change.id ? doMark(i, mark) : i))
      continue
    }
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
  action: 'change' | 'remove' | 'mark',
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
