# Solo and group travel: problems and feature ideas

Written Dec 18 2026 for Utkarsh and the friends building Caravan Trips. It is a
list to talk over together, not a plan we have agreed. The design choice behind
it is [ADR-0021](adr/0021-solo-and-group-trips-share-one-model.md).

## In one minute
- **Solo travellers** worry most about safety, then paying more for being
  alone (the "solo tax"), then loneliness. They have nobody to watch their
  back, share a room bill, or notice when something goes wrong.
- **Groups** break over money more than anything: different budgets, no budget
  agreed up front, unfair splits, and people dropping out after booking.
- **So Caravan Trips adds a solo way in** without taking anything from groups.
  After Get started it asks "Are you planning a solo trip or a group trip?".
  A solo trip is a group of one, so inviting a friend later turns it into a
  group trip with nothing lost.

## Problems solo travellers face
| Problem | What the sources say | Source |
| --- | --- | --- |
| Feeling unsafe | 73% of solo women travellers worry about safety; 42% of women who have not gone solo say fear is why. Worry falls with experience. | [Solo Female Travelers survey, Dec 2020](https://www.solofemaletravelers.club/solo-female-travel-stats-2020/) |
| Nobody knows where you are | Share flights and stays with a trusted person, keep document copies, save local emergency numbers. | [AAA safety tips](https://cluballiance.aaa.com/the-extra-mile/advice/travel/safety-tips-for-solo-travelers) |
| Paying more for being alone | The single supplement is the top worry after safety for 47%; 78% of women who want to go solo call it a hurdle. | [Solo Female Travelers](https://www.solofemaletravelers.club/solo-female-travel-stats-2020/), [JourneyWoman](https://journeywoman.com/solo-travel-advice/the-cost-of-going-solo-why-single-supplements-are-a-barrier-to-travel-for-women/) |
| No one to split costs with | No cost sharing on taxis and activities; 35% say money worries affect plans. | [NY Post survey via Travel + Leisure news, Mar 2026](https://travel-leisure.news-articles.net/content/2026/03/18/solo-travel-hesitation-rises-amid-safety-financial-and-emotional-concerns.html) |
| Loneliness and eating alone | 32% fear loneliness; some restaurants turn solo diners away. Arrive early, sit at the bar. | [Travel + Leisure news](https://travel-leisure.news-articles.net/content/2026/03/18/solo-travel-hesitation-rises-amid-safety-financial-and-emotional-concerns.html), [Fodor's](https://www.fodors.com/news/travel-tips/hacks-for-surviving-the-ups-and-downs-of-solo-travel) |
| Getting lost on arrival | 27% worry about getting lost. Look up the exit and route before landing. | [Solo Female Travelers](https://www.solofemaletravelers.club/solo-female-travel-stats-2020/), [Fodor's](https://www.fodors.com/news/travel-tips/hacks-for-surviving-the-ups-and-downs-of-solo-travel) |
| Scams | Taxi overcharging, "your hotel is closed", fake exchange and ATM scams. Know the fair fare. | [Nomadic Matt](https://www.nomadicmatt.com/travel-blogs/avoid-travel-scams/), [Wanderlust](https://www.wanderlustmagazine.com/inspiration/7-solo-travel-dilemmas-and-how-to-solve-them/) |
| Getting sick alone | Unfamiliar health systems, hard-to-read insurance. Tell hotel staff, keep the insurance number handy. | [Solo Traveler World](https://solotravelerworld.com/sick-solo-travel/) |
| Small chores alone | Watching bags, photos of yourself, being alert all day wears you down. | [Fodor's](https://www.fodors.com/news/travel-tips/hacks-for-surviving-the-ups-and-downs-of-solo-travel) |

## Problems groups face
| Problem | What the sources say | Source |
| --- | --- | --- |
| Different budgets | 66% have travelled with someone on a clearly smaller budget; 20% say it hurt a friendship; 70% of the smallest-budget friends felt tension. | [CardRates survey, Nov 2026](https://www.cardrates.com/studies/group-travel-survey/) |
| No budget agreed | Only 1 in 4 groups set a budget first; over half of Gen Z and millennials had a money fight on a trip. | [Experian survey, Jun 2025](https://www.experian.com/blogs/ask-experian/survey-financial-stress-of-traveling-with-friends/) |
| Awkward asking for help | 25% would feel like a "charity case" if a friend paid. | [CardRates](https://www.cardrates.com/studies/group-travel-survey/) |
| Unfair splits | Most popular rule (42%): split shared costs equally, pay your own extras. | [Experian](https://www.experian.com/blogs/ask-experian/survey-financial-stress-of-traveling-with-friends/), [CardRates](https://www.cardrates.com/studies/group-travel-survey/) |
| Someone drops out | The rest cover the gap. Agree money terms and an opt-out date before booking. | [Mighty Travels](https://www.mightytravels.com/2026/05/how-to-handle-group-trip-cancellations-and-split-costs-fairly/index.md) |
| One person plans it all | Share the load, use polls and votes. | [AFAR](https://www.afar.com/magazine/how-to-plan-the-perfect-group-trip-without-the-stress) |
| Different interests | Plan for each person's style, add free time. | [AFAR](https://www.afar.com/magazine/how-to-plan-the-perfect-group-trip-without-the-stress) |

## Feature ideas, ranked
"In the prototype" means you can click it today in the solo demo.

### For solo travellers
1. **Safety circle and check-ins** (in the prototype). Pick one or two people.
   Promise to tap "I'm OK" by a time. Miss it and you get two reminders first;
   after 15 minutes at most your people are emailed, with today's plan and
   stay. Alerts go by email only, to registered Caravan users.
2. **Plan sharing you control** (in the prototype). Each contact either sees
   your plan or only gets alerts.
3. **Emergency card** (in the prototype). Local emergency number, your stay,
   nearest hospital, insurance, readable offline.
4. **Arrival plans with fair fares** (in the prototype). Every leg says the
   fair price range, what to do when you step out, and the scam people meet
   there. One button sends your ride to your contacts.
5. **Budget for one and the solo tax** (in the prototype). "How much can I
   spend today?" plus what being alone cost you, with tips to cut it.
6. **Meet people safely** (in the prototype). Small open plans run by hostels
   and guides, in public places, first names only, never phone numbers.
7. **Eating alone helpers** (in the prototype, as tips). Cafes with shared
   tables, communal dinners.
8. **AI drafts, you confirm** (in the prototype). Caravan suggests, for
   example a shared taxi that saves money; nothing changes until you press
   Confirm (ADR-0019).
9. **Bring a friend** (in the prototype). Invite someone and the trip becomes
   a group trip. You stay admin.

### For groups
1. **A money agreement before booking** (build first, decided Dec 18). Split
   rule, who pays own extras, deposit and opt-out date, ticked by everyone.
2. **Dropout rules**, part of the agreement. What happens to a booked share if
   someone leaves.
3. **Private budget comfort range** (after the agreement). Everyone enters a
   range privately; the group only sees the overlap, so nobody has to say "I
   can't afford that".
4. **Polls with a deadline.** Decide dates and stays without endless chat.
5. **Share the planning.** Give each job an owner (stays, transport, food).
6. **Free time blocks.** Time off from the group, built into the plan.

### For both
- **Check-ins when someone splits off** from the group for a day.
- **The emergency card** for every traveller.

## Decided by Utkarsh (Dec 18)
1. **Accounts:** a real solo trip needs an account from the start. The demo
   stays, so people can try it without one.
2. **Check-in alerts:** by email only (no SMS, no WhatsApp), and only to the
   email addresses of registered Caravan users on the trip: every member of a
   group, or the solo traveller's contacts.
3. **Meet people:** stays as plans run by hostels and guides. No
   traveller-to-traveller meetups for now.
4. **Wait before contacts are told:** as close to instant as possible, 15
   minutes at most (was 30). The prototype uses 15, with reminders at 0 and 5
   minutes.
5. **Groups:** build the money agreement first (with dropout rules), private
   budgets after.

## Still open
- Should a solo trip be stored as a group of one (ADR-0021's suggestion)?
- Must a solo traveller's contact (for example Mom) make a Caravan account to
  get alerts? Rule 2 says alerts go only to registered users, so the
  suggestion is yes.

## More sources read
- [Roammate statistics](https://roammate.com/statistics/) (cites TravelBoom,
  2026: 59% of travellers took a solo trip in five years; second-hand figures)
