import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { backOnline, closeApp, freshServer, open, press, saved, type, world } from './tripServer'

/** Check-ins and safety contacts (ADR-0010). The emails themselves are tested in Python. */
const MUM = {
  name: 'Mum',
  email: 'mum@example.com',
  relation: '',
  seesPlan: true,
  code: 'mum-code',
}

function due(minutesFromNow: number, more: object = {}) {
  const at = new Date(Date.now() + minutesFromNow * 60_000).toISOString()
  return {
    ...saved,
    id: `k${minutesFromNow}`,
    addedBy: 'm1',
    date: at.slice(0, 10),
    time: at.slice(11, 16),
    zone: 'UTC',
    label: 'Night',
    due: at,
    told: 0,
    ...more,
  }
}
const contacts = (...list: object[]) => {
  world.solo = { yourSetup: { checkIn: 'night', contacts: list } as never }
}

beforeEach(() => freshServer())
afterEach(closeApp)

describe('check-ins on your own trip', () => {
  it('switches on every night of the trip', async () => {
    open('/trips/s1')
    fireEvent.click(await screen.findByRole('link', { name: 'Set up check-ins' }))
    expect((await screen.findByLabelText<HTMLInputElement>('Every night')).checked).toBe(true)
    type('Every night at', '22:00')
    await press('Switch on check-ins')
    await waitFor(() => expect(world.shelf['check-ins']).toHaveLength(8))
    expect(world.shelf['check-ins'][0]).toMatchObject({
      date: '2027-06-01',
      time: '22:00',
      label: 'Night',
    })
    expect(await screen.findByText('Next check-in: Night')).toBeTruthy()
    expect(screen.queryByRole('button', { name: "I'm OK" })).toBeNull() // months too early
  })

  it('says who will be told, and takes your "I\'m OK"', async () => {
    contacts({ ...MUM, alertsGoTo: 'mum@example.com' })
    world.shelf['check-ins'] = [due(10)]
    open('/trips/s1/safety')
    expect(await screen.findByText(/Mum will get an email within 15 minutes/)).toBeTruthy()
    await press("I'm OK")
    await waitFor(() => expect(world.shelf['check-ins'][0].doneAt).toBeTruthy())
    expect(await screen.findByText(/You are all clear/)).toBeTruthy()
  })

  it('never lets an "I\'m OK" that did not arrive look like one that did', async () => {
    contacts({ ...MUM, alertsGoTo: 'mum@example.com' })
    world.shelf['check-ins'] = [due(-5)]
    open('/trips/s1/safety')
    await screen.findByText('Next check-in: Night')
    world.signal = false
    await press("I'm OK")
    expect(await screen.findByText(/has not reached us yet/)).toBeTruthy()
    expect(screen.queryByText(/You are all clear/)).toBeNull()
    backOnline()
    expect(await screen.findByText(/You are all clear/)).toBeTruthy()
    expect(world.shelf['check-ins'][0].doneAt).toBeTruthy()
  })

  it('says it plainly when you missed one, and that people are worried', async () => {
    world.shelf['check-ins'] = [
      due(-40, { told: 1, toldAt: new Date(Date.now() - 26 * 60_000).toISOString() }),
    ]
    open('/trips/s1/safety')
    expect(await screen.findByText('You missed a check-in: Night')).toBeTruthy()
    expect(screen.getByText(/We emailed 1 person at/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Delete Night/ })).toBeNull()
    await press("I'm OK")
    await waitFor(() => expect(world.shelf['check-ins'][0].doneAt).toBeTruthy())
  })

  it('shows on the other pages of a group trip only when it is time', async () => {
    world.shelf['check-ins'] = [due(20)]
    open('/trips/t1/plan')
    expect(await screen.findByText(/Check in soon/)).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Open Safety' }))
    expect(await screen.findByText(/Ankit will get an email/)).toBeTruthy()
  })
})

describe('safety contacts', () => {
  it('shows who has not said yes, with the link to send them', async () => {
    contacts(MUM, { ...MUM, name: 'Vikas', email: 'v@example.com', alertsGoTo: 'v@example.com' })
    open('/trips/s1/safety')
    const link = await screen.findByLabelText<HTMLInputElement>('Link for Mum')
    expect(link.value).toBe('http://localhost:3000/safety/mum-code')
    expect(screen.getAllByText('Said yes, and gets alerts')).toHaveLength(1)
    expect(screen.queryByLabelText('Link for Vikas')).toBeNull()
  })

  it('lets a contact read what it means, say yes, and stop later', async () => {
    const trip = { traveller: 'Suraj', startDate: '2027-06-01', endDate: '2027-06-08' }
    world.asked = { ...trip, destination: 'Kaza', seesPlan: true, state: 'open' }
    open('/safety/some-code')
    expect(await screen.findByText(/you get one email, within 15/)).toBeTruthy()
    await press('Yes, email me')
    expect(await screen.findByText('You look out for Suraj')).toBeTruthy()

    world.lookingOutFor = [{ ...trip, code: 'some-code' }]
    fireEvent.click(screen.getByRole('link', { name: /See it, or stop it/ }))
    await press('Stop')
    await press('Yes, stop')
    await waitFor(() => expect(world.lookingOutFor).toEqual([]))
    await waitFor(() => expect(screen.queryByText('You look out for')).toBeNull())
  })
})
