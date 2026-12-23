import { describe, expect, it } from 'vitest'
import {
  accountFrom,
  checkLink,
  isValidEmail,
  issueLink,
  LINK_TTL_MINUTES,
  maskEmail,
  normaliseEmail,
  resendWaitSeconds,
  RESEND_COOLDOWN_SECONDS,
} from './auth'

const NOW = Date.UTC(2026, 11, 18, 6, 0, 0)
const minutes = (n: number) => n * 60_000

describe('email addresses', () => {
  it('accepts the shapes people actually type', () => {
    expect(isValidEmail('utkarsh@gmail.com')).toBe(true)
    expect(isValidEmail('  utkarsh.kumar+trips@mail.co.in  ')).toBe(true)
  })

  it('turns away typos', () => {
    for (const bad of ['', 'utkarsh', 'utkarsh@', '@gmail.com', 'utkarsh@gmail', 'a b@c.com']) {
      expect(isValidEmail(bad)).toBe(false)
    }
  })

  it('treats one address as one account whatever the case', () => {
    expect(normaliseEmail('  Utkarsh@Gmail.COM ')).toBe('utkarsh@gmail.com')
  })

  it('masks all but the first letter, keeping the domain', () => {
    expect(maskEmail('nikhil@gmail.com')).toBe('n•••@gmail.com')
    expect(maskEmail('A@mail.co.in')).toBe('a•••@mail.co.in')
  })
})

describe('the link lasts 15 minutes and works once', () => {
  it('expires exactly 15 minutes after it was sent', () => {
    const link = issueLink('utkarsh@gmail.com', 'Utkarsh', NOW)
    expect(link.expiresAt).toBe(NOW + minutes(LINK_TTL_MINUTES))
    expect(checkLink(link, link.token, NOW + minutes(14)).ok).toBe(true)
    expect(checkLink(link, link.token, link.expiresAt)).toEqual({ ok: false, reason: 'expired' })
  })

  it('refuses a token that is not the one waiting', () => {
    const link = issueLink('utkarsh@gmail.com', undefined, NOW)
    expect(checkLink(link, 'someone-elses-token', NOW)).toEqual({ ok: false, reason: 'unknown' })
    // Nothing waiting: a link that was already used, or a bookmarked callback.
    expect(checkLink(null, link.token, NOW)).toEqual({ ok: false, reason: 'unknown' })
  })

  it('gives every request its own token', () => {
    expect(issueLink('a@b.com', undefined, NOW).token).not.toBe(
      issueLink('a@b.com', undefined, NOW).token,
    )
  })
})

describe('sending it again waits 30 seconds', () => {
  it('counts down whole seconds and then allows it', () => {
    const link = issueLink('utkarsh@gmail.com', undefined, NOW)
    expect(resendWaitSeconds(link, NOW)).toBe(RESEND_COOLDOWN_SECONDS)
    expect(resendWaitSeconds(link, NOW + 10_500)).toBe(20)
    expect(resendWaitSeconds(link, NOW + 30_000)).toBe(0)
    expect(resendWaitSeconds(link, NOW + minutes(5))).toBe(0)
  })

  it('has nothing to wait for when no link is pending', () => {
    expect(resendWaitSeconds(null, NOW)).toBe(0)
  })
})

describe('who the link belongs to', () => {
  it('uses the name from the sign-up form', () => {
    const link = issueLink('utkarsh@gmail.com', '  Utkarsh Kumar ', NOW)
    expect(accountFrom(link)).toEqual({ name: 'Utkarsh Kumar', email: 'utkarsh@gmail.com' })
  })

  it('falls back to the part before the @ when signing in', () => {
    expect(accountFrom(issueLink('ankit@gmail.com', undefined, NOW)).name).toBe('ankit')
    // A blank name from the form counts as no name.
    expect(accountFrom(issueLink('ankit@gmail.com', '   ', NOW)).name).toBe('ankit')
  })
})
