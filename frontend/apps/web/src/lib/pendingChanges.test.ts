import { describe, expect, it } from 'vitest'
import { addToPile, changeTo, put, swapInRealId, withPile, type Change } from './pendingChanges'

interface Thing {
  id: string
  version?: number
  name: string
}
const thing = (name: string, version = 1, id = 'a'): Thing => ({ id, version, name })
const add = (name: string, key = 'k1'): Change<Thing> => ({
  key,
  tripId: 't',
  kind: 'things',
  do: 'add',
  id: key,
  basedOn: 1,
  item: thing(name, 1, key),
  tries: 0,
})
const edit = (item: Thing, key: string) => changeTo('things', 't', item, 'change', key)
const remove = (item: Thing, key: string) => changeTo('things', 't', item, 'remove', key)

describe('the pile of changes that wait for a signal', () => {
  it('folds an edit into something never sent, so the server hears one thing', () => {
    const pile = addToPile([add('Dinr')], edit(thing('Dinner', 1, 'k1'), 'k2'))
    expect(pile).toHaveLength(1)
    expect(pile[0]).toMatchObject({ do: 'add', key: 'k1', item: { name: 'Dinner' } })
  })

  it('forgets something added and deleted before it was ever sent', () => {
    expect(addToPile([add('Oops')], remove(thing('Oops', 1, 'k1'), 'k2'))).toEqual([])
  })

  it('never folds into something the server may already have', () => {
    const sent = { ...add('Dinner'), tries: 1 }
    const pile = addToPile([sent], remove(thing('Dinner', 1, 'k1'), 'k2'))
    expect(pile.map((c) => c.do)).toEqual(['add', 'remove'])
  })

  it('keeps the version that the first of two edits was looking at', () => {
    const first = addToPile([], edit(thing('Taxi', 3), 'k1'))
    const both = addToPile(first, edit(thing('Taxi to Tosh', 4), 'k2'))
    expect(both).toHaveLength(1)
    expect(both[0]).toMatchObject({ basedOn: 3, item: { name: 'Taxi to Tosh' } })
  })

  it("shows the server's list with the pile already done to it", () => {
    const list = [thing('Taxi', 2), thing('Lunch', 1, 'b')]
    const pile = [edit(thing('Big taxi', 2), 'k1'), remove(list[1], 'k2'), add('Tea', 'k3')]
    const { items, waiting } = withPile(list, pile)
    expect(items.map((i) => [i.name, i.version])).toEqual([
      ['Big taxi', 3],
      ['Tea', 1],
    ])
    expect([...waiting]).toEqual(['a', 'k3'])
  })

  it('drops a tick that was taken back before it was sent', () => {
    const tick = (on: boolean, key: string) => ({
      ...changeTo('things', 't', thing('Boots'), 'mark', key),
      mark: { by: 'me', on, at: '' },
    })
    const once = addToPile([], tick(true, 'k1'))
    expect(once).toHaveLength(1)
    expect(addToPile(once, tick(false, 'k2'))).toEqual([])
    // It may have arrived already, so then the server must hear both.
    expect(addToPile([{ ...once[0], tries: 1 }], tick(false, 'k2'))).toHaveLength(2)
  })

  it('points later changes at the real id once the server gives one', () => {
    const [next] = swapInRealId([edit(thing('Tea', 1, 'k1'), 'k2')], 'k1', 'real')
    expect([next.id, next.item.id]).toEqual(['real', 'real'])
  })

  it('puts in, swaps and takes out one item', () => {
    expect(put([thing('A')], 'a', thing('B')).map((i) => i.name)).toEqual(['B'])
    expect(put([thing('A')], 'z', thing('Z', 1, 'z'))).toHaveLength(2)
    expect(put([thing('A')], 'a', null)).toEqual([])
  })
})
