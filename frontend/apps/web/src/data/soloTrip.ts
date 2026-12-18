import type { SoloTripData } from '../types/solo'

/**
 * The solo demo trip: five days in Rishikesh, 26 to 30 Dec 2026.
 *
 * Every fare, price and place here is DEMO DATA, made up to show the screens.
 * Nothing was booked and nothing should be planned from these numbers.
 *
 * The traveller id is 'utkarsh' on purpose: the same person who is on the
 * group demo trip. One account, many trips, some solo and some with friends.
 */

const rs = (rupees: number) => rupees * 100

export const soloTripSeed: SoloTripData = {
  kind: 'solo',
  name: 'Rishikesh, on my own',
  destination: 'Rishikesh, Uttarakhand',
  startDate: '2026-12-26',
  endDate: '2026-12-30',
  travellerId: 'utkarsh',
  dailyBudget: rs(3000),

  contacts: [
    { id: 'c-mom', name: 'Mom', relation: 'Family', email: 'mom@example.com', seesPlan: true },
    { id: 'c-ankit', name: 'Ankit', relation: 'Friend', email: 'ankit@example.com', seesPlan: true },
  ],

  checkIns: [
    { id: 'ci-26-pm', at: '2026-12-26T20:00:00+05:30', label: 'Reached the hostel', doneAt: '2026-12-26T19:42:00+05:30' },
    { id: 'ci-27-am', at: '2026-12-27T09:00:00+05:30', label: 'Morning check-in', doneAt: '2026-12-27T08:51:00+05:30' },
    { id: 'ci-27-noon', at: '2026-12-27T13:00:00+05:30', label: 'Back from the waterfall walk' },
    { id: 'ci-27-pm', at: '2026-12-27T21:00:00+05:30', label: 'Night check-in' },
    { id: 'ci-28-am', at: '2026-12-28T09:00:00+05:30', label: 'Before rafting' },
  ],

  days: [
    {
      id: 'sd1',
      date: '2026-12-26',
      title: 'Arrive and settle in',
      stayName: 'Riverside hostel, private room',
      stayArea: 'Tapovan',
      plan: [
        { time: '06:45', title: 'Train to Haridwar' },
        { time: '11:30', title: 'Taxi from Haridwar station to Tapovan', note: 'Agree the fare first' },
        { time: '16:00', title: 'Slow walk along the river' },
      ],
      soloTip: 'Arrive in daylight. The train gets in before noon, so you reach the hostel long before dark.',
    },
    {
      id: 'sd2',
      date: '2026-12-27',
      title: 'Waterfall morning, ghats in the evening',
      stayName: 'Riverside hostel, private room',
      stayArea: 'Tapovan',
      plan: [
        { time: '08:00', title: 'Breakfast at a cafe with shared tables' },
        { time: '09:30', title: 'Walk to the waterfall', note: 'Popular trail, tell the hostel when you leave' },
        { time: '17:30', title: 'Evening aarti walk with the hostel group' },
      ],
      soloTip: 'The hostel walk is an easy way to meet people without having to start a conversation yourself.',
    },
    {
      id: 'sd3',
      date: '2026-12-28',
      title: 'Rafting with a group',
      stayName: 'Riverside hostel, private room',
      stayArea: 'Tapovan',
      plan: [
        { time: '07:00', title: 'Beginner rafting', note: 'Licensed operator, life jackets' },
        { time: '14:00', title: 'Rest, laundry, call home' },
      ],
    },
    {
      id: 'sd4',
      date: '2026-12-29',
      title: 'A slow day',
      stayName: 'Riverside hostel, private room',
      stayArea: 'Tapovan',
      plan: [
        { time: '10:00', title: 'Yoga class for beginners' },
        { time: '19:00', title: 'Communal dinner at a traveller cafe' },
      ],
      soloTip: 'A half day with nothing planned helps. Staying alert on your own is tiring.',
    },
    {
      id: 'sd5',
      date: '2026-12-30',
      title: 'Fly home',
      stayName: 'Home',
      stayArea: '',
      plan: [{ time: '09:00', title: 'Taxi to Dehradun airport' }],
    },
  ],

  legs: [
    {
      id: 'leg1',
      date: '2026-12-26',
      from: 'New Delhi',
      to: 'Haridwar',
      mode: 'train',
      departs: '06:45',
      arrives: '11:30',
      fairFareMin: rs(500),
      fairFareMax: rs(1200),
      arrivalPlan: ['Keep your bag locked to the rack while you sleep', 'Get down at Haridwar, not the stop before'],
    },
    {
      id: 'leg2',
      date: '2026-12-26',
      from: 'Haridwar station',
      to: 'Tapovan, Rishikesh',
      mode: 'taxi',
      departs: '11:45',
      arrives: '12:45',
      fairFareMin: rs(700),
      fairFareMax: rs(1000),
      arrivalPlan: [
        'Walk out of the main exit to the prepaid taxi booth',
        'Agree the fare before the bag goes in the boot',
        'Send the taxi number to your contacts with one tap',
      ],
      watchOutFor: 'Drivers saying your hostel is closed or full. Call the hostel yourself.',
    },
    {
      id: 'leg3',
      date: '2026-12-27',
      from: 'Tapovan',
      to: 'Waterfall trailhead',
      mode: 'auto',
      departs: '09:30',
      arrives: '09:50',
      fairFareMin: rs(150),
      fairFareMax: rs(250),
      arrivalPlan: ['Share the auto with someone from the hostel to halve the fare'],
    },
    {
      id: 'leg4',
      date: '2026-12-30',
      from: 'Tapovan',
      to: 'Dehradun airport',
      mode: 'taxi',
      departs: '09:00',
      arrives: '10:15',
      fairFareMin: rs(1000),
      fairFareMax: rs(1500),
      arrivalPlan: ['Book the night before through the hostel desk'],
    },
  ],

  spends: [
    { id: 's1', date: '2026-12-26', title: 'Train ticket', category: 'transport', amount: rs(850) },
    {
      id: 's2',
      date: '2026-12-26',
      title: 'Taxi to Tapovan',
      category: 'transport',
      amount: rs(850),
      soloExtra: rs(425),
    },
    {
      id: 's3',
      date: '2026-12-26',
      title: 'Hostel private room, night 1',
      category: 'stay',
      amount: rs(1800),
      soloExtra: rs(900),
    },
    { id: 's4', date: '2026-12-26', title: 'Dinner', category: 'food', amount: rs(350) },
    { id: 's5', date: '2026-12-27', title: 'Breakfast', category: 'food', amount: rs(220) },
    { id: 's6', date: '2026-12-27', title: 'Auto to the trailhead (shared)', category: 'transport', amount: rs(100) },
    {
      id: 's7',
      date: '2026-12-27',
      title: 'Hostel private room, night 2',
      category: 'stay',
      amount: rs(1800),
      soloExtra: rs(900),
    },
  ],

  meetups: [
    {
      id: 'm1',
      date: '2026-12-27',
      time: '17:30',
      title: 'Evening aarti walk to the ghats',
      host: 'Your hostel',
      spotsLeft: 4,
      where: 'Hostel reception',
      safetyNote: 'Run by the hostel. Public place, back by 8 PM.',
    },
    {
      id: 'm2',
      date: '2026-12-28',
      time: '07:00',
      title: 'Beginner rafting group',
      host: 'Licensed rafting operator',
      spotsLeft: 2,
      where: 'Operator office, Tapovan',
      safetyNote: 'Licensed guide and life jackets. You pay the operator, not a person.',
    },
    {
      id: 'm3',
      date: '2026-12-28',
      time: '15:00',
      title: 'Share a taxi to the cafe street',
      host: 'Another solo traveller on Caravan',
      spotsLeft: 2,
      where: 'Hostel gate',
      safetyNote: 'Meet at a busy spot. Caravan shares only first names, never phone numbers.',
    },
    {
      id: 'm4',
      date: '2026-12-29',
      time: '19:00',
      title: 'Communal dinner for people eating alone',
      host: 'Traveller cafe',
      spotsLeft: 6,
      where: 'Cafe in Tapovan',
      safetyNote: 'Public cafe with one long table. Leave whenever you like.',
    },
  ],

  emergency: {
    country: 'India',
    emergencyNumber: '112',
    insurer: 'Your travel insurer',
    policyHint: 'Policy number saved on this device',
    nearestHospitalHint: 'Nearest hospital: about 15 minutes by taxi (demo)',
    stayAddressHint: 'Riverside hostel, Tapovan, Rishikesh (demo)',
  },
}

/**
 * The demo pretends it is 1:10 PM on day 2, so you can see a check-in that is
 * due. The real app would use the actual clock.
 */
export const SOLO_DEMO_NOW = '2026-12-27T13:10:00+05:30'
export const SOLO_DEMO_TODAY = '2026-12-27'
