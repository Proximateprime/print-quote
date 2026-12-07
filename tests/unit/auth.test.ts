import { describe, expect, it } from 'vitest'
import { signUpOutcome } from '../../src/lib/auth'

describe('signUpOutcome', () => {
  it('goes straight in when Supabase returns a session (email confirmation off)', () => {
    expect(signUpOutcome({ session: { access_token: 'x' } })).toBe('signed_in')
  })
  it('asks the seller to confirm their email when no session comes back', () => {
    expect(signUpOutcome({ session: null })).toBe('confirm_email')
    expect(signUpOutcome(null)).toBe('confirm_email')
    expect(signUpOutcome(undefined)).toBe('confirm_email')
  })
})
