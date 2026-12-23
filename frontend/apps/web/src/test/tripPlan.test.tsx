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
  saved,
  type,
  world,
} from './tripServer'

/** Plans, bookings, checklists and comments on your own trips (ADR-0026). */
const monastery = {
  ...saved,
  id: 'p1',
  date: '2027-06-02',
  time: '10:00',
  kind: 'activity',
  title: 'Key Monastery',
}
const bus = {
  ...saved,
  id: 'b1',
  type: 'bus',
  title: 'Night bus to Manali',
  booked: false,
  date: '2027-06-01',
  time: '21:00',
  bookBy: '2027-05-20',
  who: ['m1', 'm2'],
}
const boots = {
  ...saved,
  id: 'c1',
  group: 'packing',
  text: 'Walking boots',
  perPerson: true,
  ticks: { m2: '2027-05-01T00:00:00Z' },
}
const hello = {
  ...saved,
  id: 'w1',
  about: 'trip',
  text: 'Who has a power bank?',
  reactions: {},
}

beforeEach(() =>
  freshServer({ plans: [monastery], bookings: [bus], checklist: [boots], comments: [hello] }),
)
afterEach(closeApp)

describe('the plan', () => {
  it('shows a day from morning to night, tickets included, and takes a new plan', async () => {
    open('/trips/t1')
    fireEvent.click(await screen.findByRole('link', { name: 'Plan' }))
    // Before the trip starts it opens on the first day, where the bus is.
    expect(await screen.findByText('Night bus to Manali')).toBeTruthy()
    await press(/Wed,? 2 June?.*1 thing/)
    expect(screen.getByText('Key Monastery')).toBeTruthy()

    await press('Add a plan')
    type('What is the plan?', 'Breakfast')
    type('Time', '08:30')
    fireEvent.click(screen.getByRole('button', { name: 'Add to the plan' }))
    await waitFor(() =>
      expect(world.shelf.plans[1]).toMatchObject({
        title: 'Breakfast',
        date: '2027-06-02',
        time: '08:30',
        kind: 'activity',
        place: null,
      }),
    )
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent ?? '')
    const at = (words: string) => rows.findIndex((row) => row.includes(words))
    expect(at('Breakfast')).toBeLessThan(at('Key Monastery'))
  })

  it('shows both when two people change one plan', async () => {
    open('/trips/t1/plan?day=2027-06-02')
    await press('Edit Key Monastery')
    type('What is the plan?', 'Key Monastery at sunrise')
    world.shelf.plans[0] = { ...monastery, title: 'Tabo instead', version: 2, changedBy: 'm2' }
    lookAgain()
    await press('Save changes')
    const card = within(await screen.findByRole('alert'))
    expect(card.getByText('Tabo instead')).toBeTruthy()
    fireEvent.click(card.getByRole('button', { name: 'Keep mine' }))
    await waitFor(() => expect(world.shelf.plans[0].title).toBe('Key Monastery at sunrise'))
  })

  it('keeps a plan outside the dates of the trip in sight', async () => {
    world.shelf.plans[0] = { ...monastery, date: '2027-05-31', title: 'Sleep near the station' }
    open('/trips/t1/plan')
    await press(/31 May/)
    expect(screen.getByText('Sleep near the station')).toBeTruthy()
  })
})

describe('bookings', () => {
  it('books what was open, and adds one', async () => {
    open('/trips/t1/bookings')
    expect(await screen.findByText('Still to book (1)')).toBeTruthy()
    expect(screen.getByText(/Book it by/)).toBeTruthy()
    await press('It is booked')
    expect(await screen.findByText('Booked (1)')).toBeTruthy()
    await waitFor(() =>
      expect(world.shelf.bookings[0]).toMatchObject({ booked: true, bookBy: null }),
    )

    await press('Add a booking')
    type('What is it?', 'Hostel in Kaza')
    type('First night', '2027-06-03')
    type('Day you leave', '2027-06-01')
    expect(screen.getByText('It cannot end before it starts')).toBeTruthy()
    type('Day you leave', '2027-06-05')
    fireEvent.click(screen.getByLabelText('Ankit'))
    fireEvent.click(screen.getByRole('button', { name: 'Add booking' }))
    await waitFor(() =>
      expect(world.shelf.bookings[1]).toMatchObject({
        type: 'stay',
        title: 'Hostel in Kaza',
        date: '2027-06-03',
        endDate: '2027-06-05',
        who: ['m1'],
      }),
    )
  })
})

describe('checklists', () => {
  it('ticks only your own, even with no signal, and sends it later', async () => {
    open('/trips/t1/checklists')
    const box = await screen.findByRole('checkbox', { name: 'Walking boots' })
    expect(box.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('Ankit of 2')).toBeTruthy()

    world.signal = false
    fireEvent.click(box)
    expect(screen.getByText('Everybody has it')).toBeTruthy()
    expect(await screen.findByText('Waiting to send')).toBeTruthy()
    expect(Object.keys(world.shelf.checklist[0].ticks)).toEqual(['m2'])

    backOnline()
    await waitFor(() => expect(Object.keys(world.shelf.checklist[0].ticks)).toEqual(['m2', 'm1']))
    await waitFor(() => expect(screen.queryByText('Waiting to send')).toBeNull())
  })

  it('starts an empty list with the usual things', async () => {
    world.shelf.checklist = []
    open('/trips/t1/checklists')
    await press('Start with the usual things')
    expect(screen.getByText('Photo ID')).toBeTruthy()
    expect(screen.queryByText('Start with the usual things')).toBeNull()
    await waitFor(() => expect(world.shelf.checklist).toHaveLength(8))
  })

  it('gives a job to one person', async () => {
    world.shelf.checklist = [{ ...boots, group: 'before', text: 'Book the taxi', perPerson: false }]
    open('/trips/t1/checklists')
    await press('Edit Book the taxi')
    fireEvent.change(screen.getByLabelText('Who does it'), { target: { value: 'm1' } })
    await press('Save changes')
    await waitFor(() => expect(world.shelf.checklist[0].assignee).toBe('m1'))
  })
})

describe('comments', () => {
  it('writes on the crew wall and reacts', async () => {
    open('/trips/t1')
    expect(await screen.findByText('Who has a power bank?')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('Say something to the crew'), {
      target: { value: 'I do' },
    })
    await press(/^(Send|Post|Comment)/)
    await waitFor(() =>
      expect(world.shelf.comments[1]).toMatchObject({ about: 'trip', aboutId: null, text: 'I do' }),
    )
  })

  it('follows an expense that had no real id yet', async () => {
    world.shelf.expenses = [expense()]
    open('/trips/t1/expenses')
    await screen.findByText('Dinner in Kaza')
    world.signal = false
    await press('Add expense')
    type('What was it for?', 'Tea')
    type(/^Amount/, '40')
    fireEvent.click(screen.getAllByRole('button', { name: 'Add expense' }).at(-1)!)
    fireEvent.click(await screen.findByText('Tea'))
    fireEvent.click(await screen.findByRole('button', { name: /comment/i }))
    fireEvent.change(screen.getByPlaceholderText(/Question this one/), {
      target: { value: 'Six cups!' },
    })
    await press(/^(Send|Post|Comment$)/)
    backOnline()
    await waitFor(() => expect(world.shelf.comments).toHaveLength(2))
    expect(world.shelf.comments[1]).toMatchObject({
      about: 'expense',
      aboutId: world.shelf.expenses[1].id,
      text: 'Six cups!',
    })
  })
})

describe('on your own', () => {
  it('has the plan in its menu, shows the first day, and lists every ride', async () => {
    world.shelf.plans = [{ ...monastery, date: '2027-06-01' }]
    open('/trips/s1')
    expect(await screen.findByText('Key Monastery')).toBeTruthy()
    expect(screen.getByText('Check-in alerts are not on yet', { selector: 'h2' })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Getting around' }))
    expect(await screen.findByText('Night bus to Manali')).toBeTruthy()
    expect(screen.getByText('To book')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Checklists' }))
    expect(await screen.findByText('Tick things off as you go.')).toBeTruthy()
    expect(screen.queryByText(/Everybody/)).toBeNull()
  })
})
