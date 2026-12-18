/*
  The 10 screens of the prototype.

  A "screen" here is just a name for one moment in the flow. The app reads it
  from the address bar (#/w03) so every screen has its own link you can share.
*/

export const screens = [
  { id: 'w01', title: 'Trip overview, chat closed', note: 'Two ways in: the Ask Caravan button (or Ctrl K) and the bookings nudge.' },
  { id: 'w02', title: 'Chat open: empty state', note: 'The chat opens beside the page, says what it knows and offers starter questions.' },
  { id: 'w03', title: 'Answer: itinerary', note: 'Short answer, a Day 6 card with Plan A and Plan B, and where the facts came from.' },
  { id: 'w04', title: 'Answer: expense draft', note: 'The AI drafts the expense. Nothing is saved until you confirm.' },
  { id: 'w05', title: 'Confirm before changing', note: 'A dialog shows how every balance changes. Confirm or Cancel.' },
  { id: 'w06', title: 'Change saved, with undo', note: 'Saved and synced to the crew. The page behind updates. Undo is one click.' },
  { id: 'w07', title: 'Answer: booking lookup', note: 'The 6 open bookings, most urgent first.' },
  { id: 'w08', title: 'Group context: @ the crew', note: 'Type @ to say who the question is about.' },
  { id: 'w09', title: 'Offline', note: 'Lookups still work from the saved trip. Changes wait until you are back online.' },
  { id: 'w10', title: 'Error: AI not answering', note: 'Plain message, your question is kept, and a way forward without the AI.' },
] as const

export type ScreenId = (typeof screens)[number]['id']

export const isScreen = (s: string): s is ScreenId => screens.some((x) => x.id === s)
