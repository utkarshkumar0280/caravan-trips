import { describe, expect, it } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { indexedDbAdapter, memoryAdapter, withLocalStorageMigration } from './storage'

describe('indexedDbAdapter', () => {
  it('writes, reads and removes a value', async () => {
    const store = indexedDbAdapter(new IDBFactory())
    expect(await store.read('trip')).toBeNull()
    await store.write('trip', '{"a":1}')
    expect(await store.read('trip')).toBe('{"a":1}')
    await store.remove('trip')
    expect(await store.read('trip')).toBeNull()
  })
})

describe('withLocalStorageMigration', () => {
  it('moves the prototype trip out of localStorage the first time it is read', async () => {
    localStorage.setItem('the-himalayan/trip', '{"old":true}')
    const target = memoryAdapter()
    const store = withLocalStorageMigration(target, { 'caravan-trips/trip': 'the-himalayan/trip' })

    expect(await store.read('caravan-trips/trip')).toBe('{"old":true}')
    expect(await target.read('caravan-trips/trip')).toBe('{"old":true}')
    expect(localStorage.getItem('the-himalayan/trip')).toBeNull()
  })

  it('prefers what is already in the new store', async () => {
    localStorage.setItem('the-himalayan/trip', '{"old":true}')
    const target = memoryAdapter()
    await target.write('caravan-trips/trip', '{"new":true}')
    const store = withLocalStorageMigration(target, { 'caravan-trips/trip': 'the-himalayan/trip' })

    expect(await store.read('caravan-trips/trip')).toBe('{"new":true}')
    expect(localStorage.getItem('the-himalayan/trip')).toBe('{"old":true}')
  })
})
