import { describe, expect, it } from 'vitest'
import { parseNumberText } from '../../src/components/NumberField'
import { DEFAULT_SHOP_SETTINGS } from '../../src/lib/presets'
import { formatPlainDate } from '../../src/lib/time'
import { describeShopErrors, validateShopSettings } from '../../src/lib/validate'

describe('parseNumberText', () => {
  it('reads plain, decimal and comma-decimal numbers', () => {
    expect(parseNumberText('12')).toBe(12)
    expect(parseNumberText('1.')).toBe(1)
    expect(parseNumberText('0.25')).toBe(0.25)
    expect(parseNumberText('1,5')).toBe(1.5)
    expect(parseNumberText(' 3 ')).toBe(3)
  })

  it('gives NaN for an empty or half-typed box, so validation can flag it instead of saving 0', () => {
    for (const t of ['', '  ', '-', '.', 'abc', '1e999']) expect(parseNumberText(t)).toBeNaN()
  })
})

describe('describeShopErrors', () => {
  const base = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Test shop' }

  it('names the material a problem belongs to', () => {
    const shop = { ...base, materials: base.materials.map((m, i) => (i === 1 ? { ...m, pricePerKg: Number.NaN } : m)) }
    const lines = describeShopErrors(validateShopSettings(shop), shop)
    expect(lines).toHaveLength(1)
    expect(lines[0].startsWith(`Material 2 (${shop.materials[1].name}): Price per kg`)).toBe(true)
  })

  it('passes top-level messages through unchanged', () => {
    const shop = { ...base, markup_pct: Number.NaN }
    expect(describeShopErrors(validateShopSettings(shop), shop)).toEqual(['Markup % must be between 0 and 1000.'])
  })

  it('is empty when the settings are valid', () => {
    expect(describeShopErrors(validateShopSettings(base), base)).toEqual([])
  })
})

describe('formatPlainDate', () => {
  it('formats a date-only value without shifting the day', () => {
    const out = formatPlainDate('2026-12-24')
    expect(out).toContain('24')
    expect(out).toContain('2026')
  })

  it('returns anything else unchanged', () => {
    expect(formatPlainDate('soon')).toBe('soon')
  })
})

describe('assertUsableMesh', () => {
  it('rejects an empty mesh and broken coordinates with plain messages', async () => {
    const { assertUsableMesh } = await import('../../src/lib/mesh/analyze')
    expect(() => assertUsableMesh(new Float32Array(0))).toThrow(/no 3D shape/)
    expect(() => assertUsableMesh(new Float32Array([0, 0, 0, 1, 0, 0, 0, Number.NaN, 0]))).toThrow(/damaged coordinates/)
    expect(() => assertUsableMesh(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))).not.toThrow()
  })
})
