import { apiBaseUrlFromEnv } from '../lib/apiBase'
import { connectLive } from '../store/useLiveTrip'

/** Called once from main.tsx. Without a server there is nobody to hear from. */
export function startLiveFromEnv(): void {
  const baseUrl = apiBaseUrlFromEnv()
  if (baseUrl !== null && 'EventSource' in globalThis)
    connectLive(baseUrl, (url) => new EventSource(url))
}
