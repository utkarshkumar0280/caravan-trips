import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarRange,
  CloudOff,
  Shield,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { routes } from '../../routes'
import { PublicShell } from './PublicShell'

/*
  The first thing a new visitor sees. Nobody is signed in here: it says what
  Caravan Trips is and has one clear next step, "Get started".
*/

const FEATURES = [
  {
    icon: CalendarRange,
    title: 'One plan everyone can see',
    text: 'Day by day, with a Plan B for snow days and the bookings still to make.',
  },
  {
    icon: Wallet,
    title: 'Split costs fairly',
    text: 'Add what you paid. Caravan works out who owes whom, to the last paisa.',
  },
  {
    icon: Shield,
    title: 'Check in when you are alone',
    text: 'Promise to tap "I\'m OK" by a time. Miss it and the people you chose get an email.',
  },
  {
    icon: CloudOff,
    title: 'Works with no signal',
    text: 'The trip is saved on your phone. Changes go out when you are back online.',
  },
]

const STEPS = [
  { icon: CalendarRange, title: 'Create a trip', text: 'Name it, pick the dates. You become its admin.' },
  { icon: UserPlus, title: 'Add your crew', text: 'Admins add friends. They join as crew.' },
  { icon: Users, title: 'Plan and split together', text: 'Everyone edits the plan and adds expenses.' },
]

export function GetStarted() {
  return (
    <PublicShell>
      <section className="grid items-center gap-10 py-10 lg:grid-cols-[1.1fr_1fr] lg:py-16">
        <div>
          <p className="text-sm font-semibold tracking-wide text-bonfire-600 uppercase dark:text-bonfire-400">
            Solo or group trips, without the spreadsheet
          </p>
          <h1 className="font-display mt-3 text-4xl leading-tight font-bold sm:text-5xl">
            Plan the trip, on your own or together.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-600 dark:text-slate-300">
            Caravan Trips keeps the plan, the money and the packing list in one place. Travelling
            with friends, it is one trip everyone can see. Travelling alone, it is someone knowing
            you are safe. Both work with no signal.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              to={routes.start}
              className="inline-flex items-center gap-2 rounded-lg bg-alpine-700 px-5 py-3 text-base font-semibold text-white transition hover:bg-alpine-800 dark:bg-alpine-600 dark:hover:bg-alpine-500"
            >
              Get started
              <ArrowRight size={18} />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center rounded-lg border border-alpine-200 bg-white px-5 py-3 text-base font-medium text-alpine-800 transition hover:bg-alpine-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              How it works
            </a>
          </div>
        </div>

        <TripPreview />
      </section>

      <section aria-label="What you can do" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <Card key={title} className="p-5">
            <Icon size={22} className="text-alpine-600 dark:text-alpine-300" />
            <h2 className="mt-3 font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{text}</p>
          </Card>
        ))}
      </section>

      <section id="how-it-works" className="mt-14">
        <h2 className="font-display text-2xl font-bold">How it works</h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, index) => (
            <li key={title}>
              <Card className="h-full p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-alpine-800 text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <Icon size={18} className="text-alpine-600 dark:text-alpine-300" />
                </div>
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{text}</p>
              </Card>
            </li>
          ))}
        </ol>
        <p className="mt-4 flex items-start gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Shield size={16} className="mt-0.5 shrink-0 text-bonfire-600 dark:text-bonfire-400" />
          Like a WhatsApp group: the person who creates the trip is its admin. Only admins add people
          and only admins can make someone else an admin.
        </p>
      </section>

      <section className="mt-14 rounded-card bg-alpine-800 px-6 py-10 text-center text-white">
        <h2 className="font-display text-2xl font-bold">Ready for the next trip?</h2>
        <p className="mx-auto mt-2 max-w-lg text-alpine-100">
          Look around a real example first: a week in the Himalayas for four friends.
        </p>
        <Link
          to={routes.start}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 font-semibold text-alpine-800 transition hover:bg-alpine-50"
        >
          Get started
          <ArrowRight size={18} />
        </Link>
      </section>
    </PublicShell>
  )
}

/** A small, static picture of a trip, made from the same cards the app uses. */
function TripPreview() {
  const people = [
    { initials: 'UK', color: '#246494' },
    { initials: 'AK', color: '#059669' },
    { initials: 'AI', color: '#ea4908' },
    { initials: 'PV', color: '#7c3aed' },
  ]
  return (
    <div aria-hidden>
    <Card className="p-5 shadow-lg">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-display text-lg font-bold">The Himalayan</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">21 to 28 Dec · Kasol and Manali</p>
        </div>
        <span className="flex -space-x-1.5">
          {people.map((p) => (
            <span
              key={p.initials}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white dark:ring-slate-900"
              style={{ backgroundColor: p.color }}
            >
              {p.initials}
            </span>
          ))}
        </span>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        <li className="flex justify-between rounded-lg bg-alpine-50 px-3 py-2 dark:bg-slate-800">
          <span>Day 2 · Tosh and the Kalga walk</span>
          <span className="text-slate-400">Plan B ready</span>
        </li>
        <li className="flex justify-between rounded-lg bg-alpine-50 px-3 py-2 dark:bg-slate-800">
          <span>Dinner in Kasol · ₹2,400</span>
          <span className="text-slate-400">₹600 each</span>
        </li>
        <li className="flex justify-between rounded-lg bg-bonfire-50 px-3 py-2 dark:bg-bonfire-900/30">
          <span>Taxi for the week</span>
          <span className="font-medium text-bonfire-700 dark:text-bonfire-300">Book this week</span>
        </li>
      </ul>
    </Card>
    </div>
  )
}
