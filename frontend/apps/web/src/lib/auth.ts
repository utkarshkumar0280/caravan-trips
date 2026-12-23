/**
 * The rules behind signing in with an emailed link (DESIGN.md section 6.2).
 *
 * 1. No passwords. You ask for a link, we email it, clicking it signs you in.
 * 2. A link lasts 15 minutes and works once.
 * 3. "Send it again" waits 30 seconds, so nobody hammers the mail server.
 * 4. We never say whether an email already has an account. A stranger must
 *    not be able to learn who is registered by typing addresses in.
 *
 * Plain functions with no React and no store, so they are easy to test and the
 * backend can copy them later. In the UI phase nothing is actually emailed:
 * the store hands the link straight back to the screen.
 */

export const LINK_TTL_MINUTES = 15
export const RESEND_COOLDOWN_SECONDS = 30

/** Solo or group. Only ever decides which onboarding you land in. */
export type TripKind = 'solo' | 'group'

/** What someone asked for, waiting to be clicked. */
export interface PendingLink {
  email: string
  /** Stands in for the secret in the emailed URL. */
  token: string
  /** Their name, when the link came from the sign-up form. */
  name?: string
  /**
   * Which onboarding to go to once the link works, for someone signing up.
   * Signing in has no kind: you land on your trips.
   */
  kind?: TripKind
  /** Milliseconds since the epoch. */
  sentAt: number
  expiresAt: number
}

export interface Account {
  name: string
  email: string
}

export type LinkFailure = 'expired' | 'unknown'

/**
 * Good enough to catch typos, which is all a front end should promise.
 * Whether an address can actually receive mail is only ever proved by the
 * link arriving.
 */
export function isValidEmail(value: string): boolean {
  const email = value.trim()
  if (email.length === 0 || email.length > 254) return false
  if (/\s/.test(email)) return false
  return /^[^@]+@[^@.]+(\.[^@.]+)+$/.test(email)
}

/** Addresses are compared and stored lowercase, so Me@X.com is one account. */
export function normaliseEmail(value: string): string {
  return value.trim().toLowerCase()
}

/**
 * `nikhil@gmail.com` becomes `n•••@gmail.com`: enough for you to recognise
 * your own address on the "Check your email" screen, not enough to leak it to
 * someone reading over your shoulder.
 */
export function maskEmail(value: string): string {
  const email = normaliseEmail(value)
  const at = email.lastIndexOf('@')
  if (at <= 0) return email
  const [name, domain] = [email.slice(0, at), email.slice(at + 1)]
  return `${name[0]}•••@${domain}`
}

/** Where someone reads their mail on the web, for the common addresses. */
const INBOXES: Record<string, { name: string; url: string }> = {
  'gmail.com': { name: 'Gmail', url: 'https://mail.google.com/mail/' },
  'googlemail.com': { name: 'Gmail', url: 'https://mail.google.com/mail/' },
  'outlook.com': { name: 'Outlook', url: 'https://outlook.live.com/mail/' },
  'hotmail.com': { name: 'Outlook', url: 'https://outlook.live.com/mail/' },
  'live.com': { name: 'Outlook', url: 'https://outlook.live.com/mail/' },
  'yahoo.com': { name: 'Yahoo Mail', url: 'https://mail.yahoo.com/' },
  'yahoo.co.in': { name: 'Yahoo Mail', url: 'https://mail.yahoo.com/' },
  'icloud.com': { name: 'iCloud Mail', url: 'https://www.icloud.com/mail/' },
}

/** null for anyone else: a button that opens the wrong place is worse than none. */
export function inboxFor(email: string): { name: string; url: string } | null {
  const domain = normaliseEmail(email).split('@').pop() ?? ''
  return INBOXES[domain] ?? null
}

function makeToken(): string {
  return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
}

/** Rule 2: a fresh link, good for 15 minutes. */
export function issueLink(
  email: string,
  name: string | undefined,
  now: number,
  kind?: TripKind,
): PendingLink {
  return {
    email: normaliseEmail(email),
    token: makeToken(),
    name: name?.trim() || undefined,
    kind,
    sentAt: now,
    expiresAt: now + LINK_TTL_MINUTES * 60_000,
  }
}

/** Rule 2 again: the right link, still inside its 15 minutes. */
export function checkLink(
  pending: PendingLink | null,
  token: string,
  now: number,
): { ok: true; link: PendingLink } | { ok: false; reason: LinkFailure } {
  if (!pending || pending.token !== token) return { ok: false, reason: 'unknown' }
  if (now >= pending.expiresAt) return { ok: false, reason: 'expired' }
  return { ok: true, link: pending }
}

/** Rule 3: whole seconds left before "Send it again" works, 0 when it does. */
export function resendWaitSeconds(pending: PendingLink | null, now: number): number {
  if (!pending) return 0
  const readyAt = pending.sentAt + RESEND_COOLDOWN_SECONDS * 1000
  return Math.max(0, Math.ceil((readyAt - now) / 1000))
}

/**
 * The person behind an address. Real accounts arrive with the backend; until
 * then the part before the @ is a friendlier guess than "there".
 */
export function accountFrom(link: PendingLink): Account {
  const fallback = link.email.slice(0, link.email.indexOf('@'))
  return { name: link.name ?? fallback, email: link.email }
}
