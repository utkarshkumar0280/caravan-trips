import { describe, expect, it } from 'vitest'
import { createApi } from './client'

const answering = (status: number, body: object, seen: RequestInit[] = []) =>
  createApi('', (async (_: string, init: RequestInit) => {
    seen.push(init)
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch)

describe('talking to the API', () => {
  it('gives every request its own number, so it can be found later', async () => {
    const seen: RequestInit[] = []
    const call = answering(200, [], seen)
    await call('GET', '/api/trips')
    await call('GET', '/api/trips')
    const [one, two] = seen.map((i) => (i.headers as Record<string, string>).traceparent)
    expect(one).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)
    expect(one).not.toBe(two)
  })

  it('shows the code when our side broke, and only then', async () => {
    const broke = { detail: 'Something went wrong on our side.', traceId: '4bf92f3577b34da6a3ce' }
    await expect(answering(500, broke)('GET', '/api/trips')).rejects.toThrow(
      'Something went wrong on our side. The code is 4bf92f35.',
    )
    await expect(answering(404, { detail: 'No such trip.' })('GET', '/api/trips')).rejects.toThrow(
      /^No such trip\.$/,
    )
  })
})
