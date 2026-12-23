import type { PersistStorage, StorageValue } from 'zustand/middleware'

/**
 * Where the app keeps its data on this device (ADR-003: local-first).
 *
 * Every method returns a Promise because IndexedDB, the real store, is
 * asynchronous. The app only talks to this interface, so the store, the sync
 * outbox and the tests never care which adapter is underneath.
 */
export interface StorageAdapter {
  read(key: string): Promise<string | null>
  write(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/** The key the first prototype used in localStorage. */
export const LEGACY_LOCAL_STORAGE_KEY = 'the-himalayan/trip'

const DB_NAME = 'caravan-trips'
const STORE_NAME = 'kv'

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/**
 * A tiny key-value store on top of IndexedDB. IndexedDB holds far more than
 * localStorage's few megabytes and does not block the page while it saves.
 */
export function indexedDbAdapter(factory: IDBFactory = indexedDB): StorageAdapter {
  let opening: Promise<IDBDatabase> | null = null
  const open = () => {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DB_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    return opening
  }
  const store = async (mode: IDBTransactionMode) =>
    (await open()).transaction(STORE_NAME, mode).objectStore(STORE_NAME)

  return {
    read: async (key) => {
      const value = await promisify((await store('readonly')).get(key))
      return typeof value === 'string' ? value : null
    },
    write: async (key, value) => {
      await promisify((await store('readwrite')).put(value, key))
    },
    remove: async (key) => {
      await promisify((await store('readwrite')).delete(key))
    },
  }
}

/** In-memory fallback so the app still runs where storage is blocked. */
export function memoryAdapter(): StorageAdapter {
  const map = new Map<string, string>()
  return {
    read: async (key) => map.get(key) ?? null,
    write: async (key, value) => void map.set(key, value),
    remove: async (key) => void map.delete(key),
  }
}

/**
 * Wraps another adapter so a trip saved by the old localStorage prototype is
 * not lost. The first time a key is missing from the new store, we look for
 * it in localStorage, copy it across, and delete the old copy.
 */
export function withLocalStorageMigration(
  target: StorageAdapter,
  legacyKeys: Record<string, string>,
  legacy: Pick<Storage, 'getItem' | 'removeItem'> | undefined = globalThis.localStorage,
): StorageAdapter {
  return {
    ...target,
    read: async (key) => {
      const current = await target.read(key)
      const legacyKey = legacyKeys[key]
      if (current !== null || !legacyKey || !legacy) return current
      let old: string | null
      try {
        old = legacy.getItem(legacyKey)
      } catch {
        return null
      }
      if (old === null) return null
      await target.write(key, old)
      legacy.removeItem(legacyKey)
      return old
    },
  }
}

function pickAdapter(): StorageAdapter {
  if (typeof indexedDB === 'undefined') return memoryAdapter()
  return indexedDbAdapter()
}

export const activeAdapter: StorageAdapter = pickAdapter()

/** A store that is saved on this device. Reading it back takes a moment. */
interface SavedStore {
  persist: { hasHydrated: () => boolean; onFinishHydration: (listener: () => void) => () => void }
}

/** Resolves when a store has read what was saved. Changing it earlier would wipe that. */
export function loadedFromDevice({ persist }: SavedStore): Promise<void> {
  if (persist.hasHydrated()) return Promise.resolve()
  return new Promise((resolve) => {
    const stop = persist.onFinishHydration(() => {
      stop()
      resolve()
    })
  })
}

/** Wraps the adapter in the shape zustand's persist middleware expects. */
export function createPersistStorage<T>(adapter: StorageAdapter): PersistStorage<T> {
  const warn = (error: unknown) =>
    // Private browsing and a full quota both land here. Losing a tick is
    // better than crashing the page mid-trip.
    console.warn('Caravan Trips could not save your changes on this device.', error)

  return {
    getItem: async (name) => {
      try {
        const raw = await adapter.read(name)
        return raw ? (JSON.parse(raw) as StorageValue<T>) : null
      } catch (error) {
        console.warn('Saved trip data was unreadable and has been ignored.', error)
        return null
      }
    },
    setItem: (name, value) => adapter.write(name, JSON.stringify(value)).catch(warn),
    removeItem: (name) => adapter.remove(name).catch(warn),
  }
}
