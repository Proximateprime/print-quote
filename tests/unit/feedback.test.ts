import { describe, expect, it } from 'vitest'
import { validateFeedback } from '../../src/lib/feedback'

describe('validateFeedback', () => {
  it('passes with just a message', () => {
    expect(validateFeedback({ message: 'Please add batching discounts.' })).toEqual({})
  })

  it('flags an empty message', () => {
    expect(validateFeedback({ message: '' }).message).toBeDefined()
    expect(validateFeedback({ message: '   ' }).message).toBeDefined()
  })

  it('flags a message over 2000 characters', () => {
    expect(validateFeedback({ message: 'x'.repeat(2001) }).message).toBeDefined()
  })

  it('accepts a message at exactly 2000 characters', () => {
    expect(validateFeedback({ message: 'x'.repeat(2000) }).message).toBeUndefined()
  })

  it('flags an invalid optional email but allows a blank one', () => {
    expect(validateFeedback({ message: 'hi', email: 'not-an-email' }).email).toBeDefined()
    expect(validateFeedback({ message: 'hi', email: '' }).email).toBeUndefined()
    expect(validateFeedback({ message: 'hi', email: 'me@example.com' }).email).toBeUndefined()
  })

  it('flags an email over 254 characters', () => {
    const longEmail = `${'a'.repeat(250)}@a.com`
    expect(validateFeedback({ message: 'hi', email: longEmail }).email).toBeDefined()
  })

  it('flags a name over 100 characters but allows a blank one', () => {
    expect(validateFeedback({ message: 'hi', name: 'x'.repeat(101) }).name).toBeDefined()
    expect(validateFeedback({ message: 'hi', name: '' }).name).toBeUndefined()
  })
})
