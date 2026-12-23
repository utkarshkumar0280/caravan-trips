/** Ask Caravan: the panel beside your trip. The model's part is played by the stand-in server. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { Schemas } from '../api/client'
import { closeApp, expense, freshServer, open, press, type, world } from './tripServer'

type Answer = Schemas['AskResponse']
const says = (text: string, more: Partial<Answer> = {}): Answer => ({
  text,
  lookedAt: ['expenses'],
  leftToday: 40,
  ...more,
})
const dinner: Answer = says('Here is a draft. Nothing is saved until you press "Add it".', {
  lookedAt: [],
  draft: {
    request: {
      description: 'Dinner',
      category: 'food',
      date: '2027-06-02',
      status: 'paid',
      paidBy: 'm2',
      amount: { amountMinor: 120000, currency: 'INR' },
      split: { mode: 'equal', participants: ['m1', 'm2'] },
      private: false,
    },
    sharesMinor: { m1: 60000, m2: 60000 },
  },
})

const panel = () => screen.findByRole('complementary', { name: 'Ask Caravan' })
async function ask(question: string) {
  type('Your question', question)
  await press('Send')
}

beforeEach(() => {
  freshServer()
  world.ai = { on: true }
})
afterEach(() => {
  closeApp()
  cleanup()
})

describe('asking', () => {
  it('is not there when nobody would answer', async () => {
    world.ai = { on: false }
    open('/trips/t1')
    await screen.findByRole('heading', { name: 'Spiti' })
    expect(world.asks).toContain('GET /api/ask')
    expect(screen.queryByRole('button', { name: 'Ask Caravan' })).toBeNull()
  })

  it('answers, and says where it looked', async () => {
    world.answers = [says('Ankit Rao pays you ₹1,200.')]
    open('/trips/t1')
    await press('Ask Caravan')
    await press('Who owes whom?')

    await screen.findByText('Ankit Rao pays you ₹1,200.')
    const source = within(await panel()).getByRole('link', { name: 'Expenses' })
    expect(source.getAttribute('href')).toBe('/trips/t1/expenses')
    expect(world.questions[0]).toMatchObject({ question: 'Who owes whom?', earlier: [] })
  })

  it('finds what somebody wrote, and leads to the crew wall', async () => {
    world.answers = [says('Ankit says it is under the blue pot.', { lookedAt: ['crew'] })]
    open('/trips/t1/expenses')
    await press('Ask Caravan')
    await ask('Where is the key?')
    const source = await screen.findByRole('link', { name: 'Crew wall' })
    expect(source.getAttribute('href')).toBe('/trips/t1')
  })

  it('says that it is thinking, and takes one question at a time', async () => {
    let answer = (_: Answer) => {}
    world.answers = [new Promise<Answer>((done) => (answer = done))]
    open('/trips/t1')
    await press('Ask Caravan')
    await ask('What is planned?')

    await screen.findByText(/This can take a minute/)
    type('Your question', 'And after that?')
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true)

    answer(says('Key Monastery.'))
    await screen.findByText('Key Monastery.')
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('remembers the talk while you move between pages, and forgets it on "New chat"', async () => {
    world.answers = [says('₹7,200.'), says('Yes.'), says('Hello.')]
    open('/trips/t1')
    await press('Ask Caravan')
    await ask('How much did we spend?')
    await screen.findByText('₹7,200.')

    fireEvent.click(screen.getByRole('link', { name: 'Plan' }))
    await ask('Is that a lot?')
    await screen.findByText('Yes.')
    expect(world.questions[1].earlier).toEqual([
      { question: 'How much did we spend?', answer: '₹7,200.' },
    ])

    await press('New chat')
    expect(screen.queryByText('₹7,200.')).toBeNull()
    await ask('Hi')
    await screen.findByText('Hello.')
    expect(world.questions[2].earlier).toEqual([])
  })

  it('closes with Escape and gives the keyboard back', async () => {
    open('/trips/t1')
    await press('Ask Caravan')
    expect(document.activeElement).toBe(screen.getByLabelText('Your question'))
    fireEvent.keyDown(screen.getByLabelText('Your question'), { key: 'Escape' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ask Caravan' }))
  })

  it('says so when nobody answers, and tries again', async () => {
    world.answers = [503, says('Here I am.')]
    open('/trips/t1')
    await press('Ask Caravan')
    await ask('Hello?')
    await screen.findByText("Caravan isn't answering just now.")
    await press('Try again')
    await screen.findByText('Here I am.')
    expect(screen.queryByText("Caravan isn't answering just now.")).toBeNull()
  })

  it('warns when the questions of today are nearly used up', async () => {
    world.answers = [says('Hi.', { leftToday: 1 })]
    open('/trips/t1')
    await press('Ask Caravan')
    await ask('Hi')
    await screen.findByText(/1 question left today/)
  })
})

describe('a draft', () => {
  const start = async () => {
    world.answers = [structuredClone(dinner)]
    open('/trips/t1/expenses')
    await press('Ask Caravan')
    await ask('Ankit paid 1,200 for dinner')
    await screen.findByRole('button', { name: 'Add it' })
  }

  it('is saved only by your own press, and can be undone', async () => {
    await start()
    const chat = within(await panel())
    chat.getByText('Ankit Rao paid. Shared like this:')
    expect(chat.getAllByText('₹600')).toHaveLength(2)
    expect(world.shelf.expenses).toHaveLength(0)

    await press('Add it')
    await waitFor(() => expect(world.shelf.expenses).toHaveLength(1))
    expect(world.shelf.expenses[0]).toMatchObject({
      description: 'Dinner',
      paidBy: 'm2',
      split: { mode: 'equal', participants: ['m1', 'm2'] },
    })
    chat.getByRole('link', { name: 'See it in Expenses' })

    await press('Undo')
    await waitFor(() => expect(world.shelf.expenses[0].deleted).toBe(true))
    chat.getByText('Not in your expenses.')
  })

  it('is gone when you say no', async () => {
    await start()
    await press('No thanks')
    await screen.findByText('Not in your expenses.')
    expect(world.shelf.expenses).toHaveLength(0)
  })

  it('that you added with no signal goes out later, once', async () => {
    await start()
    world.signal = false
    await press('Add it')
    await screen.findByRole('link', { name: 'See it in Expenses' })
    expect(world.shelf.expenses).toHaveLength(0)
    world.signal = true
    fireEvent(window, new Event('online'))
    await waitFor(() => expect(world.shelf.expenses).toHaveLength(1))
  })

  it('tells the model what became of it', async () => {
    await start()
    world.answers = [says('Fine.')]
    await press('No thanks')
    await ask('Only for me')
    await screen.findByText('Fine.')
    expect(world.questions[1].earlier?.[0].answer).toContain('(The draft was dropped.)')
  })
})

describe('when Google answers', () => {
  beforeEach(() => void (world.ai = { on: true, leaves: 'google' }))

  it('sends nothing before you say that it is fine, and asks only once', async () => {
    world.answers = [says('Hello.')]
    open('/trips/t1')
    await press('Ask Caravan')
    await screen.findByText('Before you ask')
    expect(screen.queryByRole('button', { name: 'Who owes whom?' })).toBeNull()
    expect((screen.getByLabelText('Your question') as HTMLInputElement).disabled).toBe(true)

    await press("That's fine")
    await ask('Hi')
    await screen.findByText('Hello.')
    expect(world.questions).toEqual([expect.objectContaining({ mayLeave: true })])

    await press('Close Ask Caravan')
    await press('Ask Caravan')
    expect(screen.queryByText('Before you ask')).toBeNull()
  })

  it('takes "Not now" for an answer', async () => {
    open('/trips/t1')
    await press('Ask Caravan')
    await press('Not now')
    expect(screen.queryByRole('complementary', { name: 'Ask Caravan' })).toBeNull()
  })
})

it('works on a solo trip, where nobody shares', async () => {
  world.shelf.expenses = [expense({ paidBy: 'm1', private: true })]
  world.answers = [structuredClone(dinner)]
  open('/trips/s1')
  await press('Ask Caravan')
  await ask('Dinner 1200')
  await screen.findByRole('button', { name: 'Add it' })
  expect(within(await panel()).queryByText(/Shared like this/)).toBeNull()
})
