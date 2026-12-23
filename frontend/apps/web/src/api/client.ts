import type { components, paths } from './schema'
import { noticeWhenSlow } from './slowServer'

/**
 * One small function to talk to the Python API (ADR-0006).
 *
 * The types come from api-spec/openapi.json, which the API writes itself. If a
 * field is renamed there, the code that uses it here stops compiling.
 */
export type Schemas = components['schemas']
export type Path = keyof paths

/** The API answered, and the answer was no. `title` is stable; `detail` is for people. */
export class ApiProblem extends Error {
  readonly status: number
  readonly title: string
  readonly retryAfterSeconds: number | null
  /** On a 409: how the thing looks now, after someone else's change (ADR-0025). */
  readonly current: unknown

  constructor(status: number, problem: Partial<Schemas['Problem']>) {
    // With this code, what broke can be found in the server's log (ADR-0015).
    const code = problem.traceId ? ` The code is ${problem.traceId.slice(0, 8)}.` : ''
    super((problem.detail ?? 'Something went wrong. Please try again.') + code)
    this.name = 'ApiProblem'
    this.status = status
    this.title = problem.title ?? 'Error'
    this.retryAfterSeconds = problem.retryAfterSeconds ?? null
    this.current = problem.current
  }
}

export interface CallOptions {
  /** Fills the {gaps} in the path, such as `{trip_id}`. */
  params?: Record<string, string>
  query?: Record<string, string>
  /** Makes a retry safe: the same key never does the same thing twice (ADR-0003). */
  idempotencyKey?: string
  /** This one is known to take long, so give it more time, and don't say that the server is waking up. */
  patienceMs?: number
}

export type CallApi = <Answer>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: Path,
  body?: unknown,
  options?: CallOptions,
) => Promise<Answer>

/** "/api/trips/{trip_id}" and { trip_id: "a b" } make "/api/trips/a%20b". */
function fill(path: string, params: Record<string, string> = {}): string {
  return path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name]
    if (value === undefined) throw new Error(`${path} needs ${name}`)
    return encodeURIComponent(value)
  })
}

/**
 * A number for this one request, in the form every tracing tool knows. The server, MongoDB
 * and any email it causes write it down too, so all of it can be found together.
 */
function newTrace(): string {
  const hex = (bytes: number) =>
    Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
  return `00-${hex(16)}-${hex(8)}-01`
}

/** A free server that slept needs about a minute to wake up. After this it is a dead line. */
const TOO_LONG_MS = 90_000

/** With no connection, `fetch` itself throws. That is not an ApiProblem, so callers can tell. */
export function createApi(
  baseUrl: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): CallApi {
  return async <Answer>(method: string, path: Path, body?: unknown, options: CallOptions = {}) => {
    const headers: Record<string, string> = { traceparent: newTrace() }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const search = options.query ? `?${new URLSearchParams(options.query)}` : ''
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey
    const { patienceMs } = options
    const answering = fetchImpl(`${baseUrl}${fill(path, options.params)}${search}`, {
      method,
      credentials: 'same-origin',
      headers,
      signal: AbortSignal.timeout(patienceMs ?? TOO_LONG_MS),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch((error: unknown) => {
      // To everyone who asks, a line that went dead is the same as no signal.
      const gaveUp = error instanceof DOMException && error.name === 'TimeoutError'
      throw gaveUp ? new TypeError('No answer in time') : error
    })
    const response = await (patienceMs ? answering : noticeWhenSlow(answering))
    if (response.status === 204) return undefined as Answer
    // A proxy may answer with an HTML error page, so reading it can fail too.
    const answer: unknown = await response.json().catch(() => ({}))
    if (!response.ok) throw new ApiProblem(response.status, answer as Partial<Schemas['Problem']>)
    return answer as Answer
  }
}
