import type { components, paths } from './schema'

/**
 * One small function to talk to the Python API (ADR-0006).
 *
 * The types come from api-spec/openapi.json, which the API writes itself. If a
 * field is renamed there, the code that uses it here stops compiling.
 */
export type Schemas = components['schemas']
type Path = keyof paths

/** The API answered, and the answer was no. `title` is stable; `detail` is for people. */
export class ApiProblem extends Error {
  readonly status: number
  readonly title: string
  readonly retryAfterSeconds: number | null

  constructor(status: number, problem: Partial<Schemas['Problem']>) {
    super(problem.detail ?? 'Something went wrong. Please try again.')
    this.name = 'ApiProblem'
    this.status = status
    this.title = problem.title ?? 'Error'
    this.retryAfterSeconds = problem.retryAfterSeconds ?? null
  }
}

export type CallApi = <Answer>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: Path,
  body?: unknown,
) => Promise<Answer>

/** With no connection, `fetch` itself throws. That is not an ApiProblem, so callers can tell. */
export function createApi(
  baseUrl: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): CallApi {
  return async <Answer>(method: string, path: Path, body?: unknown) => {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      method,
      credentials: 'same-origin',
      ...(body === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
    if (response.status === 204) return undefined as Answer
    // A proxy may answer with an HTML error page, so reading it can fail too.
    const answer: unknown = await response.json().catch(() => ({}))
    if (!response.ok) throw new ApiProblem(response.status, answer as Partial<Schemas['Problem']>)
    return answer as Answer
  }
}
