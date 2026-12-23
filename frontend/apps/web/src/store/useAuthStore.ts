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
import type { SignInServer } from '../sync/signInServer'

/**
 * Signing in with an emailed link (ADR-0022). It works in two ways:
 *
 * - **With the API** (`connectSignIn` was called): the server emails the link,
 *   and the session is a cookie this code cannot even read.
 * - **With no server**: sign-in is pretend. `requestLink` keeps the link here
 *   and "Check your email" shows it, so every screen still works offline.
 *
 * This is deliberately apart from `currentUserId` in useTripStore, which is
 * the demo trip's pretend sign-in. The demos need no account (DESIGN.md 6.1),
 * so the two never have to know about each other.
 */

/** Pretend sign-in lasts while the tab is open. */
const SESSION_KEY = 'caravan-trips/account'
/**
 * With a server, we remember who was signed in, so the app still opens with no
 * signal. It is only a name to show: the server checks the cookie every time.
 */
const LAST_ACCOUNT_KEY = 'caravan-trips/last-account'
/** Someone pressed Sign out with no signal. We tell the server when we can. */
const OWES_SIGN_OUT_KEY = 'caravan-trips/owes-sign-out'

function read(storage: Storage | undefined, key: string): Account | null {
  try {
    const parsed = JSON.parse(storage?.getItem(key) ?? 'null') as Partial<Account> | null
    return parsed?.email && parsed.name ? { name: parsed.name, email: parsed.email } : null
  } catch {
    return null
  }
}

function write(storage: Storage | undefined, key: string, value: unknown): void {
  try {
    if (value) storage?.setItem(key, JSON.stringify(value))
    else storage?.removeItem(key)
  } catch {
    // Storage blocked: you stay signed in until the page reloads. That is fine.
  }
}

export type OpenedLink =
  { ok: true; kind?: TripKind } | { ok: false; reason: LinkFailure | 'offline' }

export interface AuthState {
  /** Who is signed in, or null when nobody is. */
  account: Account | null
  /** True while we ask the server who this is, so no page turns you away too early. */
  checking: boolean
  /** The link someone asked for and has not clicked yet. */
  pending: PendingLink | null
  /** Why the email could not be sent, in words for the person. */
  sendProblem: string | null
  /**
   * On a laptop with no real mail set up: the address of the test inbox that caught
   * the email, or `log` when it is printed by the API. null when emails are real.
   */
  testInbox: string | null
  /** True when there is no server, so "Check your email" has to show the link itself. */
  pretend: boolean

  /** Ask for a link. The name and kind only come from the sign-up form. */
  requestLink: (email: string, name?: string, kind?: TripKind) => void
  /** Ask for the same address again. Does nothing inside the 30 second wait. */
  resend: () => boolean
  /** Opening the link. `done` hears which onboarding to go to, or why it did not work. */
  openLink: (token: string, done: (result: OpenedLink) => void) => void
  /** Opening a pretend link: a kind means they just signed up, no kind means they signed in. */
  consumeToken: (
    token: string,
  ) => { ok: true; kind?: TripKind } | { ok: false; reason: LinkFailure }
  /** Give up on the link and go back to typing an address. */
  clearPending: () => void
  signOut: () => void
}

let server: SignInServer | null = null
const listeners = new Set<() => void>()

/** Hear when someone signs in, for work that was waiting for it. Returns "stop listening". */
export function onSignedIn(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useAuthStore = create<AuthState>()((set, get) => {
  /** Email the link, or show why not. The wait has already started, so nobody can hammer it. */
  const send = (link: PendingLink) => {
    set({ pending: link, sendProblem: null, testInbox: null })
    if (!server) return
    const sent = server.sendLink(link.email, link.name, link.kind).then(({ testInbox }) => {
      if (get().pending === link) set({ testInbox })
    })
    sent.catch((error: unknown) => {
      // They may have typed another address since. Then this answer is old news.
      if (get().pending !== link) return
      const offline = error instanceof TypeError
      set({
        sendProblem: offline
          ? 'We could not reach Caravan. Check your connection and try again.'
          : (error as Error).message,
      })
    })
  }

  return {
    account: read(globalThis.sessionStorage, SESSION_KEY),
    checking: false,
    pending: null,
    sendProblem: null,
    testInbox: null,
    pretend: true,

    requestLink: (email, name, kind) => send(issueLink(email, name, Date.now(), kind)),

    resend: () => {
      const { pending } = get()
      if (!pending || resendWaitSeconds(pending, Date.now()) > 0) return false
      send(issueLink(pending.email, pending.name, Date.now(), pending.kind))
      return true
    },

    openLink: (token, done) => {
      if (!server) return done(get().consumeToken(token))
      server.useLink(token).then(
        (result) => {
          if (!result.ok) return done(result)
          write(globalThis.localStorage, LAST_ACCOUNT_KEY, result.account)
          write(globalThis.localStorage, OWES_SIGN_OUT_KEY, null)
          set({ account: result.account, pending: null, checking: false })
          listeners.forEach((listener) => listener())
          done({ ok: true, kind: result.kind })
        },
        () => done({ ok: false, reason: 'offline' }),
      )
    },

    consumeToken: (token) => {
      const result = checkLink(get().pending, token, Date.now())
      if (!result.ok) return result
      const account = accountFrom(result.link)
      write(globalThis.sessionStorage, SESSION_KEY, account)
      // The link is spent, so going back to the callback cannot sign you in twice.
      set({ account, pending: null })
      return { ok: true, kind: result.link.kind }
    },

    clearPending: () => set({ pending: null, sendProblem: null }),

    signOut: () => {
      write(globalThis.sessionStorage, SESSION_KEY, null)
      set({ account: null, pending: null, sendProblem: null, checking: false })
      if (!server) return
      write(globalThis.localStorage, LAST_ACCOUNT_KEY, null)
      write(globalThis.localStorage, OWES_SIGN_OUT_KEY, true)
      server.signOut().then(
        () => write(globalThis.localStorage, OWES_SIGN_OUT_KEY, null),
        () => undefined, // no signal: `whoIsHere` finishes the job later
      )
    },
  }
})

/** Ask the server who this is. With no signal, the last person we knew stays signed in. */
async function whoIsHere(from: SignInServer): Promise<void> {
  const before = useAuthStore.getState().account
  try {
    if (globalThis.localStorage?.getItem(OWES_SIGN_OUT_KEY)) {
      await from.signOut()
      write(globalThis.localStorage, OWES_SIGN_OUT_KEY, null)
    }
    const account = await from.whoAmI()
    // Someone signed in or out while we were asking. What they did wins.
    if (useAuthStore.getState().account !== before) return
    write(globalThis.localStorage, LAST_ACCOUNT_KEY, account)
    useAuthStore.setState({ account })
  } catch {
    // No connection. We ask again when it is back.
  } finally {
    useAuthStore.setState({ checking: false })
  }
}

/** Use the real server for signing in, or pass null to go back to pretending. Returns "disconnect". */
export function connectSignIn(next: SignInServer | null): () => void {
  server = next
  if (!next) {
    useAuthStore.setState({ pretend: true, checking: false })
    return () => undefined
  }
  const known = read(globalThis.localStorage, LAST_ACCOUNT_KEY)
  useAuthStore.setState({ pretend: false, account: known, checking: known === null, pending: null })
  const ask = () => void whoIsHere(next)
  ask()
  globalThis.addEventListener?.('online', ask)
  return () => {
    globalThis.removeEventListener?.('online', ask)
    connectSignIn(null)
  }
}
