/**
 * The doorman at Cloudflare (ADR-0009).
 *
 * Cloudflare hands out the web app's files by itself. Only addresses under /api
 * come here (`run_worker_first` in wrangler.jsonc), and we carry them to the
 * Python API on Render. To the browser it is all one website, so the session
 * cookie works and no other site is involved.
 */
export interface Env {
  /** The web app's own files. */
  ASSETS: { fetch(request: Request): Promise<Response> }
  /** Where the Python API lives, such as https://caravan-trips-api.onrender.com */
  API_ORIGIN?: string
  /** The same long random text as on Render. It proves that we are the ones asking. */
  CARAVAN_PROXY_SECRET?: string
}

/** The same error shape the API sends, so the web app needs no second way to read one. */
function problem(status: number, title: string, detail: string, instance: string): Response {
  return new Response(JSON.stringify({ type: 'about:blank', title, status, detail, instance }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

export async function handle(
  request: Request,
  env: Env,
  send: typeof fetch = (...args) => fetch(...args),
): Promise<Response> {
  const url = new URL(request.url)
  if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
  if (!env.API_ORIGIN)
    return problem(503, 'Not set up yet', 'API_ORIGIN is missing in Cloudflare.', url.pathname)

  const headers = new Headers(request.headers)
  // Whatever the caller wrote in our own headers goes. Then we write the truth.
  headers.delete('X-Caravan-Client')
  headers.delete('X-Caravan-Proxy')
  const client = request.headers.get('CF-Connecting-IP')
  if (client && env.CARAVAN_PROXY_SECRET) {
    headers.set('X-Caravan-Client', client)
    headers.set('X-Caravan-Proxy', env.CARAVAN_PROXY_SECRET)
  }

  try {
    const target = new URL(url.pathname + url.search, env.API_ORIGIN)
    return await send(target.toString(), {
      method: request.method,
      headers,
      body: request.body,
      redirect: 'manual', // a redirect is for the browser to follow, not for us
    })
  } catch {
    return problem(502, 'No answer', 'Our server did not answer. Please try again.', url.pathname)
  }
}

/**
 * Every five minutes Cloudflare wakes us, and we knock on the API's door (ADR-0010).
 *
 * Render puts a free server to sleep after 15 quiet minutes, and a sleeping server does
 * not notice that somebody missed a check-in. A knock every five minutes keeps it awake.
 */
export async function knock(
  env: Env,
  send: typeof fetch = (...args) => fetch(...args),
): Promise<void> {
  if (!env.API_ORIGIN) return
  // A failed knock shows up in Cloudflare's log. The next one comes in five minutes.
  const answer = await send(new URL('/health', env.API_ORIGIN).toString())
  if (!answer.ok) console.error(`The API said ${answer.status}`)
}

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
  scheduled: (_event: unknown, env: Env) => knock(env),
}
