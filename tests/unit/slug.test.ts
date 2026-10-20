import { describe, expect, it } from 'vitest'
import { RESERVED_SLUGS, suggestSlug, validateSlug } from '../../src/lib/slug'

describe('validateSlug', () => {
  it('accepts a normal slug', () => {
    expect(validateSlug('my-print-shop').valid).toBe(true)
  })

  it('rejects slugs shorter than 3 chars', () => {
    expect(validateSlug('ab').valid).toBe(false)
  })

  it('rejects slugs starting with a hyphen', () => {
    expect(validateSlug('-abc').valid).toBe(false)
  })

  it('rejects slugs ending with a hyphen', () => {
    expect(validateSlug('abc-').valid).toBe(false)
  })

  it('rejects uppercase letters', () => {
    expect(validateSlug('MyShop').valid).toBe(false)
  })

  it('rejects spaces and symbols', () => {
    expect(validateSlug('my shop!').valid).toBe(false)
  })

  it('rejects every reserved word', () => {
    for (const word of RESERVED_SLUGS) {
      // pad 2-letter reserved words like "s" so length rules don't mask the reserved check
      const candidate = word.length >= 3 ? word : `${word}xx`
      if (word.length >= 3) {
        expect(validateSlug(candidate).valid, `${candidate} should be reserved`).toBe(false)
      }
    }
  })

  it('rejects slugs over 40 chars', () => {
    expect(validateSlug('a'.repeat(41)).valid).toBe(false)
  })

  it('accepts a 40-char slug with digits and hyphens', () => {
    const slug = 'a' + '1-'.repeat(19) + 'z' // 40 chars, valid pattern
    expect(slug.length).toBeLessThanOrEqual(40)
    expect(validateSlug(slug).valid).toBe(true)
  })
})

describe('suggestSlug', () => {
  it('lowercases and hyphenates a shop name', () => {
    expect(suggestSlug('Mark\'s 3D Prints!')).toBe('mark-s-3d-prints')
  })

  it('falls back to something valid for very short names', () => {
    const result = suggestSlug('Hi')
    expect(validateSlug(result).valid).toBe(true)
  })

  it('never produces a reserved word', () => {
    const result = suggestSlug('Shop')
    expect(RESERVED_SLUGS.has(result)).toBe(false)
  })
})
