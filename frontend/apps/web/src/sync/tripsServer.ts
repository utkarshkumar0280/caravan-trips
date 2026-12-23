import { createApi, type CallApi, type Schemas } from '../api/client'
import { apiBaseUrlFromEnv } from '../lib/apiBase'
import {
  connectTrips,
  type AgreementTerms,
  type NewTrip,
  type SavedTrip,
} from '../store/useTripsStore'

/** What someone holding a join link sees before they join. */
export type InvitePreview = Schemas['InvitePreview']

export type SafetyPreview = Schemas['SafetyPreview']
export type LookingOutFor = Schemas['LookingOutFor']

/** Everything the screens ask of the server about trips (ADR-0020, 0021, 0023, 0024). */
export interface TripsServer {
  mine(): Promise<SavedTrip[]>
  create(trip: NewTrip): Promise<SavedTrip>

  invite(tripId: string, name: string): Promise<SavedTrip>
  cancelInvite(tripId: string, inviteId: string): Promise<SavedTrip>
  makeAdmin(tripId: string, memberId: string): Promise<SavedTrip>
  removeAdmin(tripId: string, memberId: string): Promise<SavedTrip>
  removeMember(tripId: string, memberId: string): Promise<SavedTrip>
  addBack(tripId: string, memberId: string): Promise<SavedTrip>

  /** `basedOn` is the version on screen, or 0 when there was none. */
  setAgreement(tripId: string, terms: AgreementTerms, basedOn: number): Promise<SavedTrip>
  agree(tripId: string, version: number): Promise<SavedTrip>

  /** Your own style, budget, check-in time and safety contacts. Only you ever see them. */
  saveSetup(tripId: string, setup: YourSetup): Promise<SavedTrip>

  newJoinLink(tripId: string): Promise<SavedTrip>
  stopJoinLink(tripId: string): Promise<SavedTrip>
  look(code: string): Promise<InvitePreview>
  join(code: string, inviteId: string | null): Promise<SavedTrip>

  /** Being someone's safety contact (ADR-0010): who asks, saying yes, and stopping. */
  lookAtSafetyLink(code: string): Promise<SafetyPreview>
  sayYes(code: string): Promise<SafetyPreview>
  stopAlerts(code: string): Promise<void>
  lookingOutFor(): Promise<LookingOutFor[]>
}

/** What a traveller keeps to themselves about a trip. */
export type YourSetup = Pick<SavedTrip, 'style' | 'contacts' | 'checkIn'>

type Trip = Schemas['TripResponse']

/** The server's trip in the shape the screens use. */
export function tripFromApi(trip: Trip): SavedTrip {
  const { agreement, yourSetup } = trip
  return {
    id: trip.id,
    kind: trip.kind,
    name: trip.name,
    destination: trip.destination ?? '',
    startDate: trip.startDate,
    endDate: trip.endDate,
    currency: trip.homeCurrency,
    invited: trip.invites.map((i) => i.name),
    agreement: agreement
      ? {
          splitRule: agreement.terms.splitRule,
          dropoutRule: agreement.terms.dropoutRule,
          perPersonEstimate: agreement.terms.perPersonEstimateMinor ?? null,
          deposit: agreement.terms.depositMinor ?? null,
          depositDue: agreement.terms.depositDue ?? '',
          optOutDate: agreement.terms.optOutDate ?? '',
          agreedBy: Object.fromEntries(agreement.agreed.map((a) => [a.memberId, a.at])),
          version: agreement.version,
          changedBy: agreement.changedBy,
          changedAt: agreement.changedAt,
        }
      : null,
    style: yourSetup?.style
      ? {
          pace: yourSetup.style.pace,
          sleep: yourSetup.style.sleep,
          company: yourSetup.style.company,
          dailyBudget: yourSetup.style.dailyBudgetMinor,
        }
      : undefined,
    contacts: yourSetup?.contacts?.map((c) => ({
      id: c.email,
      name: c.name,
      email: c.email,
      relation: c.relation ?? '',
      seesPlan: c.seesPlan ?? true,
      code: c.code ?? undefined,
      alertsGoTo: c.alertsGoTo ?? undefined,
    })),
    checkIn: yourSetup?.checkIn ?? undefined,
    you: trip.you ?? undefined,
    createdBy: trip.createdBy,
    members: trip.members,
    invites: trip.invites,
    joinLink: trip.joinLink ?? null,
  }
}

function termsToApi(terms: AgreementTerms): Schemas['AgreementTermsDto'] {
  return {
    splitRule: terms.splitRule,
    dropoutRule: terms.dropoutRule,
    perPersonEstimateMinor: terms.perPersonEstimate,
    depositMinor: terms.deposit,
    depositDue: terms.depositDue || null,
    optOutDate: terms.optOutDate || null,
  }
}

function setupToApi({ style, contacts, checkIn }: YourSetup): Schemas['PersonalDto'] {
  return {
    style: style
      ? {
          pace: style.pace,
          sleep: style.sleep,
          company: style.company,
          dailyBudgetMinor: style.dailyBudget,
        }
      : null,
    checkIn: checkIn ?? null,
    contacts: (contacts ?? []).map(({ name, email, relation, seesPlan }) => ({
      name,
      email,
      relation,
      seesPlan,
    })),
  }
}

function newTripToApi(trip: NewTrip): Schemas['CreateTripRequest'] {
  return {
    kind: trip.kind,
    name: trip.name,
    destination: trip.destination || null,
    startDate: trip.startDate,
    endDate: trip.endDate,
    homeCurrency: trip.currency,
    invites: trip.invited ?? [],
    agreement: trip.agreement ? termsToApi(trip.agreement) : null,
    yourSetup: trip.kind === 'solo' ? setupToApi(trip) : null,
  }
}

export function apiTrips(
  call: CallApi,
  newKey: () => string = () => crypto.randomUUID(),
): TripsServer {
  type Method = Parameters<CallApi>[0]
  type Path = Parameters<CallApi>[1]
  const change = async (
    method: Method,
    path: Path,
    trip_id: string,
    more: { params?: Record<string, string>; body?: unknown } = {},
  ) =>
    tripFromApi(await call<Trip>(method, path, more.body, { params: { trip_id, ...more.params } }))

  // The trip we are trying to create. If the answer got lost and they press the
  // button again, the same trip goes out with the same key, so only one is made.
  let trying: { body: string; key: string } | null = null

  return {
    mine: async () => (await call<Trip[]>('GET', '/api/trips')).map(tripFromApi),

    create: async (trip) => {
      const body = newTripToApi(trip)
      const text = JSON.stringify(body)
      if (trying?.body !== text) trying = { body: text, key: newKey() }
      const saved = await call<Trip>('POST', '/api/trips', body, { idempotencyKey: trying.key })
      trying = null
      return tripFromApi(saved)
    },

    invite: (id, name) =>
      change('POST', '/api/trips/{trip_id}/invites', id, {
        body: { name } satisfies Schemas['InviteRequest'],
      }),
    cancelInvite: (id, invite_id) =>
      change('DELETE', '/api/trips/{trip_id}/invites/{invite_id}', id, { params: { invite_id } }),
    makeAdmin: (id, member_id) =>
      change('PUT', '/api/trips/{trip_id}/members/{member_id}/admin', id, {
        params: { member_id },
      }),
    removeAdmin: (id, member_id) =>
      change('DELETE', '/api/trips/{trip_id}/members/{member_id}/admin', id, {
        params: { member_id },
      }),
    removeMember: (id, member_id) =>
      change('DELETE', '/api/trips/{trip_id}/members/{member_id}', id, { params: { member_id } }),
    addBack: (id, member_id) =>
      change('POST', '/api/trips/{trip_id}/members/{member_id}/add-back', id, {
        params: { member_id },
      }),

    setAgreement: (id, terms, basedOnVersion) =>
      change('PUT', '/api/trips/{trip_id}/agreement', id, {
        body: { terms: termsToApi(terms), basedOnVersion } satisfies Schemas['SetAgreementRequest'],
      }),
    agree: (id, version) =>
      change('POST', '/api/trips/{trip_id}/agreement/agree', id, {
        body: { version } satisfies Schemas['AgreeRequest'],
      }),

    saveSetup: (id, setup) =>
      change('PUT', '/api/trips/{trip_id}/my-setup', id, { body: setupToApi(setup) }),

    newJoinLink: (id) => change('POST', '/api/trips/{trip_id}/join-link', id),
    stopJoinLink: (id) => change('DELETE', '/api/trips/{trip_id}/join-link', id),
    look: (code) =>
      call<InvitePreview>('POST', '/api/join/look', {
        code,
      } satisfies Schemas['LookAtInviteRequest']),
    join: async (code, inviteId) =>
      tripFromApi(
        await call<Trip>('POST', '/api/join', { code, inviteId } satisfies Schemas['JoinRequest']),
      ),

    lookAtSafetyLink: (code) => call<SafetyPreview>('POST', '/api/safety/look', { code }),
    sayYes: (code) => call<SafetyPreview>('POST', '/api/safety/yes', { code }),
    stopAlerts: (code) => call<void>('POST', '/api/safety/stop', { code }),
    lookingOutFor: () => call<LookingOutFor[]>('GET', '/api/safety'),
  }
}

/** Called once from main.tsx, after sign-in. With no API, trips stay on the device. */
export function startTripsFromEnv(): void {
  const baseUrl = apiBaseUrlFromEnv()
  if (baseUrl !== null) connectTrips(apiTrips(createApi(baseUrl)))
}
