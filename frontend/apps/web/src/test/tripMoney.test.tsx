import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import {
  backOnline,
  closeApp,
  expense,
  freshServer,
  lookAgain,
  open,
  press,
  server,
  type,
  world,
} from './tripServer'

/** Expenses on your own trips, against the stand-in server. */
beforeEach(() => freshServer({ expenses: [expense()] }))
afterEach(closeApp)

describe('expenses on a group trip', () => {
  it('shows them from the server, adds one, and moves the balances', async () => {
    open('/trips/t1')
    fireEvent.click(await screen.findByRole('link', { name: 'Expenses' }))
    expect(await screen.findByText('Dinner in Kaza')).toBeTruthy()
    expect(screen.getByText('is owed ₹400')).toBeTruthy() // Ankit

    await press('Add expense')
    type('What was it for?', 'Taxi to Key')
    type(/^Amount/, '1000')
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)

    expect(await screen.findByText('Taxi to Key')).toBeTruthy()
    await waitFor(() => expect(world.shelf.expenses).toHaveLength(2))
    expect(world.shelf.expenses[1]).toMatchObject({
      description: 'Taxi to Key',
      amount: { amountMinor: 100000, currency: 'INR' },
      paidBy: 'm1',
      split: { mode: 'equal', participants: ['m1', 'm2'] },
      private: false,
    })
    expect(screen.queryByText('Waiting to send')).toBeNull()
    expect(screen.getByText('is owed ₹100')).toBeTruthy() // now it is Utkarsh
  })

  it('keeps an expense made with no signal, and sends it once when it is back', async () => {
    open('/trips/t1/expenses')
    await screen.findByText('Dinner in Kaza')
    world.signal = false
    await press('Add expense')
    type('What was it for?', 'Tea')
    type(/^Amount/, '40')
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)

    expect(await screen.findByText('Waiting to send')).toBeTruthy()
    expect(screen.getByText(/1 change is saved on this device/)).toBeTruthy()
    expect(world.shelf.expenses).toHaveLength(1)

    backOnline()
    await waitFor(() => expect(world.shelf.expenses).toHaveLength(2))
    await waitFor(() => expect(screen.queryByText('Waiting to send')).toBeNull())
    expect(screen.getAllByText('Tea')).toHaveLength(1)
    expect(new Set(world.keys).size).toBe(1)
  })

  it('shows both when two people change one expense, and loses neither', async () => {
    open('/trips/t1/expenses')
    fireEvent.click(await screen.findByText('Dinner in Kaza'))
    await press('Edit')
    type(/^Amount/, '900')
    // Ankit saves first, from another phone, while our form is still open.
    world.shelf.expenses[0] = expense({
      amount: { amountMinor: 85000, currency: 'INR' },
      version: 2,
      changedBy: 'm2',
    })
    lookAgain()
    await screen.findAllByText('₹850')
    await press('Save changes')

    const card = within(await screen.findByRole('alert'))
    expect(card.getByText('Ankit changed “Dinner in Kaza” too')).toBeTruthy()
    expect(card.getByText('Dinner in Kaza, ₹900')).toBeTruthy()
    expect(card.getByText('Dinner in Kaza, ₹850')).toBeTruthy()
    expect(world.shelf.expenses[0].amount.amountMinor).toBe(85000)

    fireEvent.click(card.getByRole('button', { name: 'Keep mine' }))
    await waitFor(() => expect(world.shelf.expenses[0].amount.amountMinor).toBe(90000))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('lets crew change only what they added, and says who can change the rest', async () => {
    world.shelf.expenses = [
      expense({ addedBy: 'm1', description: 'Taxi' }),
      expense({ id: 'e2', description: 'Tea' }),
    ]
    world.you = 'm2'
    open('/trips/t1/expenses')
    fireEvent.click(await screen.findByText('Taxi'))
    expect(screen.getByText(/Utkarsh added this. Only they or an admin can change/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    fireEvent.click(screen.getByText('Taxi'))
    fireEvent.click(screen.getByText('Tea')) // Ankit's own
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  it('asks before deleting, and hides it for everyone', async () => {
    open('/trips/t1/expenses')
    fireEvent.click(await screen.findByText('Dinner in Kaza'))
    await press('Delete')
    await press('Delete it')
    await waitFor(() => expect(world.shelf.expenses[0].deleted).toBe(true))
    expect(screen.queryByText('Dinner in Kaza')).toBeNull()
  })

  it('keeps a private expense out of the split and the totals', async () => {
    open('/trips/t1/expenses')
    await screen.findByText('Dinner in Kaza')
    await press('Add expense')
    type('What was it for?', 'A shawl for Mum')
    type(/^Amount/, '2000')
    fireEvent.click(screen.getByLabelText(/Only I can see this/))
    expect(screen.queryByLabelText('Who paid?')).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)

    expect(await screen.findByText('Only you see this')).toBeTruthy()
    await waitFor(() =>
      expect(world.shelf.expenses[1]).toMatchObject({ private: true, paidBy: 'm1' }),
    )
    expect(screen.getAllByText('₹800').length).toBeGreaterThan(0) // the trip's total did not move
    expect(screen.queryByText('₹2,800')).toBeNull()
  })

  it('records a payment between two people, and can undo it', async () => {
    open('/trips/t1/expenses')
    await press('Mark as paid')
    expect(await screen.findByText('Everyone is square')).toBeTruthy()
    await waitFor(() =>
      expect(world.shelf.settlements[0]).toMatchObject({
        from: 'm1',
        to: 'm2',
        amountMinor: 40000,
      }),
    )
    await press(/Undo/)
    await waitFor(() => expect(world.shelf.settlements[0].deleted).toBe(true))
    expect(screen.queryByText('Everyone is square')).toBeNull()
  })

  it('says why when the server refuses, instead of dropping it in silence', async () => {
    const refusing = (async (url: string, init: RequestInit) =>
      init.method === 'POST'
        ? new Response(JSON.stringify({ title: 'No', detail: 'm2 is not on this trip' }), {
            status: 422,
          })
        : server(url, init)) as typeof fetch
    open('/trips/t1/expenses', refusing)
    await screen.findByText('Dinner in Kaza')
    await press('Add expense')
    type('What was it for?', 'Tea')
    type(/^Amount/, '40')
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)
    expect(await screen.findByText('We could not save “Tea”')).toBeTruthy()
    expect(screen.getByText('m2 is not on this trip')).toBeTruthy()
    await press('OK')
    expect(screen.queryByText('We could not save “Tea”')).toBeNull()
  })
})

describe('money on your own trip', () => {
  it('adds a private spend with its solo tax, and counts it', async () => {
    world.shelf.expenses = []
    open('/trips/s1/money')
    expect(await screen.findByText(/Tickets you already bought count too/)).toBeTruthy()
    expect(screen.getAllByText('₹8,000').length).toBeGreaterThan(0) // 8 days of ₹1,000
    await press('Add spend')
    type('What was it for?', 'Room for two')
    type(/^Amount/, '1500')
    type('Extra because you were alone', '700')
    fireEvent.click(screen.getByRole('button', { name: 'Add expense' }))

    expect(await screen.findByText('Room for two')).toBeTruthy()
    expect(screen.getByText('₹6,500')).toBeTruthy()
    expect(screen.getByText('₹700')).toBeTruthy()
    await waitFor(() =>
      expect(world.shelf.expenses[0]).toMatchObject({ private: true, soloExtraMinor: 70000 }),
    )
  })
})
