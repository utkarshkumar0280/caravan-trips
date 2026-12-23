import { describe, expect, it, vi } from 'vitest'
import { handle, knock, type Env } from './index'

const env: Env = {
  ASSETS: { fetch: async () => new Response('a file') },
  API_ORIGIN: 'https://api.example',
  CARAVAN_PROXY_SECRET: 'only-we-know',
}
const SITE = 'https://caravan.example'

function pretendApi(answer = new Response('{}', { status: 200 })) {
  return vi.fn<typeof fetch>().mockResolvedValue(answer)
}

/** What reached the API. */
function sent(api: ReturnType<typeof pretendApi>) {
  const [url, init] = api.mock.calls[0]
  return { url, method: init?.method, headers: new Headers(init?.headers), body: init?.body }
}

describe('the Worker at Cloudflare', () => {
  it('leaves pages and files to Cloudflare', async () => {
    const api = pretendApi()
    const answer = await handle(new Request(`${SITE}/trips/t1`), env, api)
    expect(await answer.text()).toBe('a file')
    expect(api).not.toHaveBeenCalled()
  })

  it('carries a request to the API with its cookie, origin, key and body', async () => {
    const api = pretendApi()
    await handle(
      new Request(`${SITE}/api/trips?x=1`, {
        method: 'POST',
        headers: {
          Cookie: '__Host-caravan_session=s',
          Origin: SITE,
          'Idempotency-Key': 'key-0001',
          'Content-Type': 'application/json',
        },
        body: '{"name":"Spiti"}',
      }),
      env,
      api,
    )
    const { url, method, headers, body } = sent(api)
    expect([url, method]).toEqual(['https://api.example/api/trips?x=1', 'POST'])
    expect(headers.get('Cookie')).toBe('__Host-caravan_session=s')
    expect(headers.get('Origin')).toBe(SITE)
    expect(headers.get('Idempotency-Key')).toBe('key-0001')
    expect(await new Response(body).text()).toBe('{"name":"Spiti"}')
  })

  it('hands the answer back as it is, the new cookie included', async () => {
    const cookie = '__Host-caravan_session=s; Path=/; Secure; HttpOnly'
    const api = pretendApi(
      new Response('{"ok":1}', { status: 201, headers: { 'Set-Cookie': cookie } }),
    )
    const answer = await handle(new Request(`${SITE}/api/auth/session`), env, api)
    expect(answer.status).toBe(201)
    expect(answer.headers.get('Set-Cookie')).toBe(cookie)
  })

  it('says who is asking, and nobody can say it for us', async () => {
    const api = pretendApi()
    await handle(
      new Request(`${SITE}/api/auth/me`, {
        headers: {
          'CF-Connecting-IP': '1.2.3.4',
          'X-Caravan-Client': '6.6.6.6',
          'X-Caravan-Proxy': 'a guess',
        },
      }),
      env,
      api,
    )
    expect(sent(api).headers.get('X-Caravan-Client')).toBe('1.2.3.4')
    expect(sent(api).headers.get('X-Caravan-Proxy')).toBe('only-we-know')
  })

  it('answers in the usual error shape when the API is gone or not set up', async () => {
    const gone = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('no route'))
    const request = () => new Request(`${SITE}/api/trips`)
    const noAnswer = await handle(request(), env, gone)
    expect([noAnswer.status, ((await noAnswer.json()) as { title: string }).title]).toEqual([
      502,
      'No answer',
    ])
    expect((await handle(request(), { ...env, API_ORIGIN: undefined }, gone)).status).toBe(503)
  })
})

describe('the knock that keeps the API awake', () => {
  it('asks the API how it is', async () => {
    const api = pretendApi()
    await knock(env, api)
    expect(api.mock.calls[0][0]).toBe('https://api.example/health')
  })

  it('does nothing before the API has an address', async () => {
    const api = pretendApi()
    await knock({ ...env, API_ORIGIN: undefined }, api)
    expect(api).not.toHaveBeenCalled()
  })
})
