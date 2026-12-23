import { useEffect, useState } from 'react'

/**
 * Whether the browser thinks it has a connection.
 *
 * This only reports; the queue in store/useTripData.ts is what actually resends
 * work when the connection comes back (ADR-0003).
 */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine ?? true)

  useEffect(() => {
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    // The browser may have changed its mind between the first render and here.
    setOnline(navigator.onLine ?? true)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  return online
}
