/** Keys for outside assistants: made, shown once, and switched off. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { closeApp, freshServer, open, press, type, world } from './tripServer'

const copied = vi.fn(async (_: string) => {})

beforeEach(() => {
  freshServer()
  copied.mockClear()
  Object.assign(navigator, { clipboard: { writeText: copied } })
})
afterEach(() => {
  closeApp()
  cleanup()
})

it('makes a key, with the exact line for Claude Code, and shows it only once', async () => {
  open('/trips')
  const door = await screen.findByRole('link', { name: 'Assistants' })
  expect(door.getAttribute('href')).toBe('/assistants')
  door.click()
  await screen.findByText('No keys yet')
  expect((screen.getByRole('button', { name: 'Make a key' }) as HTMLButtonElement).disabled).toBe(
    true,
  )

  type('Where will the key live?', 'Claude on my laptop')
  await press('Make a key')
  await press(/^Copy. Claude Code/)

  const address = `${window.location.origin}/api/mcp`
  expect(copied).toHaveBeenCalledWith(
    `claude mcp add --transport http caravan ${address} --header "Authorization: Bearer caravan_only-once"`,
  )
  await press(/^Copy. Cursor/)
  expect(JSON.parse(copied.mock.calls[1][0]).mcpServers.caravan).toEqual({
    url: address,
    headers: { Authorization: 'Bearer caravan_only-once' },
  })

  await press('I have copied it')
  expect(document.body.textContent).not.toContain('caravan_only-once')
  screen.getByText('Claude on my laptop')
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('only-once')
})

it('switches a key off after asking', async () => {
  const dates = { createdAt: '2026-12-23T00:00:00Z', expiresAt: '2027-03-23T00:00:00Z' }
  world.assistantKeys = [{ id: 'k1', name: 'Old laptop', ...dates }]
  open('/assistants')
  await screen.findByText(/Never used/)
  await press('Switch off')
  await press('Cancel')
  expect(world.assistantKeys).toHaveLength(1)

  await press('Switch off')
  await press('Switch it off')
  await screen.findByText('No keys yet')
  await waitFor(() => expect(world.assistantKeys).toHaveLength(0))
})

it('says it when the server says no', async () => {
  const dates = { createdAt: '2026-12-23T00:00:00Z', expiresAt: '2027-03-23T00:00:00Z' }
  world.assistantKeys = [1, 2, 3, 4, 5].map((n) => ({ id: `k${n}`, name: `Key ${n}`, ...dates }))
  open('/assistants')
  await screen.findByText('Key 5')
  type('Where will the key live?', 'One more')
  await press('Make a key')
  await screen.findByText('You have 5 keys already.')
})
