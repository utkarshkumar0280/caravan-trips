import type { PersistStorage, StorageValue } from 'zustand/middleware'

/**
 * Everything is local for now. The app only ever talks to this interface, so
 * swapping in a synced backend later means writing one more adapter rather
 * than touching any component.
 */
export interface StorageAdapter {
  read(key: string): string | null
  write(key: string, value: string): void
  remove(key: string): void
}

export const localStorageAdapter: StorageAdapter = {
  read: (key) => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  write: (key, value) => {
    try {
      localStorage.setItem(key, value)
    } catch (error) {
      // Private browsing and a full quota both land here. Losing a tick is
      // better than crashing the page mid-trip.
      console.warn('The Himalayan could not save your changes locally.', error)
    }
  },
  remove: (key) => {
    try {
      localStorage.removeItem(key)
    } catch {
      /* nothing useful to do */
    }
  },
}

/** In-memory fallback so the app still runs where storage is blocked. */
export function memoryAdapter(): StorageAdapter {
  const map = new Map<string, string>()
  return {
    read: (key) => map.get(key) ?? null,
    write: (key, value) => void map.set(key, value),
    remove: (key) => void map.delete(key),
  }
}

export function isStorageAvailable(): boolean {
  try {
    const probe = '__himalayan_probe__'
    localStorage.setItem(probe, '1')
    localStorage.removeItem(probe)
    return true
  } catch {
    return false
  }
}

export const activeAdapter: StorageAdapter = isStorageAvailable()
  ? localStorageAdapter
  : memoryAdapter()

/** Wraps the adapter in the shape zustand's persist middleware expects. */
export function createPersistStorage<T>(adapter: StorageAdapter): PersistStorage<T> {
  return {
    getItem: (name) => {
      const raw = adapter.read(name)
      if (!raw) return null
      try {
        return JSON.parse(raw) as StorageValue<T>
      } catch {
        console.warn('Saved trip data was unreadable and has been ignored.')
        return null
      }
    },
    setItem: (name, value) => adapter.write(name, JSON.stringify(value)),
    removeItem: (name) => adapter.remove(name),
  }
}
