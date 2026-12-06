import { describe, expect, it } from 'vitest'
import { crossBrowserLinkNotice, friendlyAuthErrorMessage, friendlyHashErrorMessage, parseAuthHashError } from '../../src/lib/authError'

describe('parseAuthHashError', () => {
  it('parses the hash Supabase appends to a redirect URL on a failed sign-in', () => {
    const result = parseAuthHashError('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')
    expect(result).toEqual({ code: 'otp_expired', description: 'Email link is invalid or has expired' })
  })

  it('works whether or not the leading # is included', () => {
    const withHash = parseAuthHashError('#error=access_denied&error_description=denied')
    const withoutHash = parseAuthHashError('error=access_denied&error_description=denied')
    expect(withHash).toEqual(withoutHash)
  })

  it('returns null for an empty or error-free hash', () => {
    expect(parseAuthHashError('')).toBeNull()
    expect(parseAuthHashError('#')).toBeNull()
    expect(parseAuthHashError('#foo=bar')).toBeNull()
  })
})

describe('friendlyHashErrorMessage', () => {
  it('maps an expired/used link to a plain "send a new one" message', () => {
    const msg = friendlyHashErrorMessage({ code: 'otp_expired', description: 'Email link is invalid or has expired' })
    expect(msg).toBe('That sign-in link expired or was already used. Send a new one.')
  })

  it('maps access_denied the same way', () => {
    const msg = friendlyHashErrorMessage({ code: 'access_denied', description: 'denied' })
    expect(msg).toBe('That sign-in link expired or was already used. Send a new one.')
  })

  it('never includes the raw error code in the message', () => {
    const msg = friendlyHashErrorMessage({ code: 'otp_expired', description: 'Email link is invalid or has expired' })
    expect(msg).not.toContain('otp_expired')
  })
})

describe('friendlyAuthErrorMessage', () => {
  it('maps "Email not confirmed" to a plain instruction', () => {
    expect(friendlyAuthErrorMessage('Email not confirmed')).toBe('Check your inbox for the confirmation email. It can take a few minutes.')
  })

  it('maps invalid credentials to a plain message mentioning sign-up', () => {
    expect(friendlyAuthErrorMessage('Invalid login credentials')).toMatch(/create an account/i)
  })

  it('maps an existing-user signup error to a "try signing in" message', () => {
    expect(friendlyAuthErrorMessage('User already registered')).toMatch(/already exists/i)
  })

  it('maps rate-limit errors to a wait-and-retry message', () => {
    expect(friendlyAuthErrorMessage('Email rate limit exceeded')).toMatch(/wait a minute/i)
    expect(friendlyAuthErrorMessage('For security purposes, you can only request this after 42 seconds.')).toMatch(/wait a minute/i)
  })

  it('never echoes the raw API message back for an unrecognized error', () => {
    const msg = friendlyAuthErrorMessage('some_internal_db_error_code_12345')
    expect(msg).not.toContain('some_internal_db_error_code_12345')
  })
})

describe('email delivery failures', () => {
  it('explains when Supabase refuses to send to an address instead of "something went wrong"', () => {
    expect(friendlyAuthErrorMessage('Email address not authorized')).toMatch(/couldn't send an email/i)
    expect(friendlyAuthErrorMessage('Error sending magic link email')).toMatch(/couldn't send an email/i)
    expect(friendlyAuthErrorMessage('Error sending confirmation email')).toMatch(/couldn't send an email/i)
  })
})

describe('crossBrowserLinkNotice', () => {
  it('returns a notice when a sign-in code is left in the URL', () => {
    expect(crossBrowserLinkNotice('?code=abc123')).toMatch(/different browser/i)
  })

  it('returns null when there is no code', () => {
    expect(crossBrowserLinkNotice('')).toBeNull()
    expect(crossBrowserLinkNotice('?tab=inbox')).toBeNull()
  })
})
