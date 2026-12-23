import { ApiProblem, createApi, type CallApi, type Schemas } from '../api/client'
import { apiBaseUrlFromEnv } from '../lib/apiBase'
import type { Account, LinkFailure, TripKind } from '../lib/auth'
import { connectSignIn } from '../store/useAuthStore'

/** What the server said when a link was opened. */
export type LinkResult =
  { ok: true; kind?: TripKind; account: Account } | { ok: false; reason: LinkFailure }

/** The four things signing in needs from the server (ADR-0022). */
export interface SignInServer {
  /** Says where the email went when it was only a test, on a laptop with no real mail. */
  sendLink(email: string, name?: string, kind?: TripKind): Promise<{ testInbox: string | null }>
  useLink(token: string): Promise<LinkResult>
  /** null when nobody is signed in. Throws when there is no connection. */
  whoAmI(): Promise<Account | null>
  signOut(): Promise<void>
}

const accountOf = ({ name, email }: Schemas['AccountResponse']): Account => ({ name, email })

export function apiSignIn(call: CallApi): SignInServer {
  return {
    sendLink: async (email, name, kind) => {
      const body: Schemas['SendLinkRequest'] = {
        email,
        name: name?.trim() || null,
        kind: kind ?? null,
      }
      const sent = await call<Schemas['LinkSentResponse']>('POST', '/api/auth/links', body)
      return { testInbox: sent.testInbox ?? null }
    },

    useLink: async (token) => {
      const body: Schemas['UseLinkRequest'] = { token }
      try {
        const answer = await call<Schemas['SignedInResponse']>('POST', '/api/auth/session', body)
        return { ok: true, kind: answer.kind ?? undefined, account: accountOf(answer.account) }
      } catch (error) {
        if (!(error instanceof ApiProblem) || error.status >= 500) throw error
        return {
          ok: false,
          reason: error.title === 'This link has expired' ? 'expired' : 'unknown',
        }
      }
    },

    whoAmI: async () => {
      try {
        return accountOf(await call<Schemas['AccountResponse']>('GET', '/api/auth/me'))
      } catch (error) {
        if (error instanceof ApiProblem && error.status === 401) return null
        throw error
      }
    },

    signOut: () => call<void>('DELETE', '/api/auth/session'),
  }
}

/** Called once from main.tsx. With no API configured, sign-in stays pretend. */
export function startSignInFromEnv(): void {
  const baseUrl = apiBaseUrlFromEnv()
  if (baseUrl !== null) connectSignIn(apiSignIn(createApi(baseUrl)))
}
