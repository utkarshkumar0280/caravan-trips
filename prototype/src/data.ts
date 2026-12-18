/*
  Fake data for the prototype.

  It is a small copy of the demo trip in frontend/apps/web/src/data/trip.json,
  so the screens talk about the same trip as the real app. Nothing here is
  saved anywhere: the prototype has no backend and no AI model.
*/

export type Person = {
  id: string
  name: string
  short: string
  initials: string
  color: string
  from: string
}

export const crew: Person[] = [
  { id: 'utkarsh', name: 'Utkarsh Kumar', short: 'Utkarsh', initials: 'UK', color: '#246494', from: 'Bengaluru' },
  { id: 'ankit', name: 'Ankit Kumar', short: 'Ankit', initials: 'AK', color: '#059669', from: 'Bengaluru' },
  { id: 'aiiyan', name: 'Aiiyan', short: 'Aiiyan', initials: 'AI', color: '#ea4908', from: 'Bengaluru' },
  { id: 'pranay', name: 'Pranay Verma', short: 'Pranay', initials: 'PV', color: '#7c3aed', from: 'Kanpur' },
]

export const me = crew[0]

export const trip = {
  name: 'The Himalayan',
  tagline: 'Parvati Valley & Manali, winter 2026',
  dates: '21–28 Dec 2026',
  today: 'Friday, 18 Dec',
  daysToGo: 3,
  booked: 3,
  toBook: 6,
  // Total of all expenses, paid and planned, in rupees.
  spent: 188902,
}

export const days = [
  { n: 1, date: 'Mon 21 Dec', title: 'Chandigarh to Kasol' },
  { n: 2, date: 'Tue 22 Dec', title: 'Tosh and the Kalga walk' },
  { n: 3, date: 'Wed 23 Dec', title: 'Malana, then Manikaran' },
  { n: 4, date: 'Thu 24 Dec', title: 'Kasol to the trekking stay' },
  { n: 5, date: 'Fri 25 Dec', title: 'Down to Old Manali' },
  { n: 6, date: 'Sat 26 Dec', title: 'Snow day or slow day' },
  { n: 7, date: 'Sun 27 Dec', title: 'Manali to Chandigarh' },
  { n: 8, date: 'Mon 28 Dec', title: 'Everyone heads home' },
]

// The 6 bookings that are still open, most urgent first.
export const openBookings = [
  { title: 'Taxi for the whole week', when: 'This week', urgent: true },
  { title: 'Kasol-area stay, 3 nights', when: 'This week, free cancellation', urgent: true },
  { title: 'Return flights, Chandigarh to Bengaluru', when: 'Within two weeks', urgent: false },
  { title: 'Night of 27 Dec, Chandigarh or Zirakpur', when: 'Within two weeks', urgent: false },
  { title: 'Trekking stay, 1 night', when: 'Before 24 Dec', urgent: false },
  { title: 'Return train, Chandigarh to Kanpur', when: 'Before 27 Dec', urgent: false },
]

/*
  Who is owed money and who owes, in rupees, before and after the new dinner.
  Positive means "gets back", negative means "owes".
  New expense: Ankit paid 2,400 for dinner, split 4 ways (600 each).
*/
export const balances = [
  { id: 'utkarsh', before: 75317, after: 74717 },
  { id: 'ankit', before: -51283, after: -49483 },
  { id: 'aiiyan', before: 7617, after: 7017 },
  { id: 'pranay', before: -31650, after: -32250 },
]

export const newDinner = { title: 'Dinner', amount: 2400, paidBy: 'ankit', share: 600, day: 'Day 1, Mon 21 Dec' }

export const person = (id: string) => crew.find((p) => p.id === id)!

// Indian number grouping: 188902 -> "1,88,902".
export const inr = (n: number) => '₹' + Math.abs(n).toLocaleString('en-IN')
