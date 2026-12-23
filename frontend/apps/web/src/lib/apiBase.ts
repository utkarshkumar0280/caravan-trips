/**
 * Where the API is, or null when the app runs with no server at all.
 *
 * Sync and real sign-in are off unless VITE_API_BASE_URL is set at build time.
 * Use "/" when the web app and the API share an origin (the Vite dev proxy or
 * nginx in Docker). Signing in needs that: the browser only sends our session
 * cookie to its own origin.
 */
export function apiBaseUrlFromEnv(env: Record<string, unknown> = import.meta.env): string | null {
  const value = env.VITE_API_BASE_URL
  if (typeof value !== 'string' || value.trim() === '') return null
  return value.trim().replace(/\/+$/, '')
}
