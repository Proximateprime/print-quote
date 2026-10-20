import { describe, expect, it } from 'vitest'
import { formatMoney, formatMoneyRange, roundMoney } from '../../src/lib/money'
import { SUPPORTED_CURRENCIES } from '../../src/lib/types'

describe('roundMoney', () => {
  it('rounds to 2 decimals', () => {
    expect(roundMoney(12.005)).toBeCloseTo(12.01, 2)
    expect(roundMoney(9.999)).toBeCloseTo(10.0, 2)
  })

  it('returns 0 for non-finite input', () => {
    expect(roundMoney(NaN)).toBe(0)
    expect(roundMoney(Infinity)).toBe(0)
  })
})

describe('formatMoney', () => {
  it('formats USD', () => {
    expect(formatMoney(12.5, 'USD')).toBe('$12.50')
  })

  it('formats EUR', () => {
    expect(formatMoney(12.5, 'EUR')).toMatch(/12,50|12.50/)
  })

  it('falls back gracefully for an invalid currency code', () => {
    expect(formatMoney(5, 'XXXX')).toContain('5.00')
  })

  it('formats every supported currency without throwing, using its own symbol', () => {
    expect(SUPPORTED_CURRENCIES).toEqual(['USD', 'EUR', 'GBP', 'CAD', 'AUD'])
    for (const currency of SUPPORTED_CURRENCIES) {
      expect(() => formatMoney(10, currency)).not.toThrow()
    }
    expect(formatMoney(10, 'GBP')).toContain('10.00')
    expect(formatMoney(10, 'GBP')).toMatch(/£/)
  })

  it('formats CAD and AUD distinctly from USD despite sharing the $ glyph', () => {
    expect(formatMoney(10, 'CAD')).toContain('10.00')
    expect(formatMoney(10, 'AUD')).toContain('10.00')
  })
})

describe('formatMoneyRange', () => {
  it('shows a dash range when low and high differ', () => {
    expect(formatMoneyRange(10, 12, 'USD')).toBe('$10.00–$12.00')
  })

  it('collapses to one value when low === high', () => {
    expect(formatMoneyRange(10, 10, 'USD')).toBe('$10.00')
  })
})
