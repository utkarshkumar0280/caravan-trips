import { create } from 'zustand'
import {
  accountFrom,
  checkLink,
  issueLink,
  resendWaitSeconds,
  type Account,
  type LinkFailure,
  type PendingLink,
  type TripKind,
} from '../lib/auth'

/**
 * Signing in with an emailed link, pretending there is a server.
 *
 * Nothing is emailed in this phase. `requestLink` makes the link and keeps it
 * here, and the "Check your email" screen shows it so the whole flow can be
 * clicked through offline. When the backend arrives, only this file changes:
 * `requestLink` posts to the API and the link turns up in a real inbox.
 *
 * This is deliberately apart from `currentUserId` in useTripStore, which is
 * the demo trip's pretend sign-in. The demos need no account (DESIGN.md 6.1),
 * so the two never have to know about each other.
 */

/** Like the demo sign-in, a session lasts while the tab is open. */
const SESSION_KEY = 'caravan-trips/account'

function readSession(): Account | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Account>
    return parsed.email && parsed.name ? { name: parsed.name, email: parsed.email } : null
  } catch {
    return null
  }
}

function writeSession(account: Account | null): void {
  try {
    if (account) globalThis.sessionStorage?.setItem(SESSION_KEY, JSON.stringify(account))
    else globalThis.sessionStorage?.removeItem(SESSION_KEY)
  } catch {
    // Storage blocked: you stay signed in until the page reloads. That is fine.
  }
}

export interface AuthState {
  /** Who is signed in, or null when nobody is. */
  account: Account | null
  /** The link someone asked for and has not clicked yet. */
  pending: PendingLink | null

  /** Ask for a link. The name and kind only come from the sign-up form. */
  requestLink: (email: string, name?: string, kind?: TripKind) => void
  /** Ask for the same address again. Does nothing inside the 30 second wait. */
  resend: () => boolean
  /**
   * Clicking the link. Signs you in, and says which onboarding to go to:
   * a kind means they just signed up, no kind means they signed in.
   */
  consumeToken: (token: string) => { ok: true; kind?: TripKind } | { ok: false; reason: LinkFailure }
  /** Give up on the link and go back to typing an address. */
  clearPending: () => void
  signOut: () => void
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  account: readSession(),
  pending: null,

  requestLink: (email, name, kind) => set({ pending: issueLink(email, name, Date.now(), kind) }),

  resend: () => {
    const { pending } = get()
    if (!pending || resendWaitSeconds(pending, Date.now()) > 0) return false
    set({ pending: issueLink(pending.email, pending.name, Date.now(), pending.kind) })
    return true
  },

  consumeToken: (token) => {
    const result = checkLink(get().pending, token, Date.now())
    if (!result.ok) return result
    const account = accountFrom(result.link)
    writeSession(account)
    // The link is spent, so going back to the callback cannot sign you in twice.
    set({ account, pending: null })
    return { ok: true, kind: result.link.kind }
  },

  clearPending: () => set({ pending: null }),

  signOut: () => {
    writeSession(null)
    set({ account: null, pending: null })
  },
}))
