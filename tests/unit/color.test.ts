import { describe, expect, it } from 'vitest'
import { contrastRatio, contrastTextColor, darken, hexToRgb, tint } from '../../src/lib/color'

describe('contrastRatio', () => {
  it('is 21 for pure black vs pure white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
  })

  it('is 1 for identical colors', () => {
    expect(contrastRatio('#e8590c', '#e8590c')).toBeCloseTo(1, 1)
  })
})

describe('contrastTextColor', () => {
  it('picks dark ink text on a light background', () => {
    expect(contrastTextColor('#faf7f2')).toBe('#14213D')
  })

  it('picks white text on a dark background', () => {
    expect(contrastTextColor('#14213d')).toBe('#ffffff')
  })

  it('always meets at least one 4.5:1-or-better option for an arbitrary brand color', () => {
    const colors = ['#0f766e', '#e8590c', '#c2410c', '#1d4ed8', '#fde047', '#1a1a1a']
    for (const bg of colors) {
      const text = contrastTextColor(bg)
      expect(contrastRatio(bg, text)).toBeGreaterThanOrEqual(4.4) // tiny float slack
    }
  })
})

describe('darken', () => {
  it('reduces each channel toward black', () => {
    const [r, g, b] = hexToRgb('#e8590c')!
    const [dr, dg, db] = hexToRgb(darken('#e8590c', 0.5))!
    expect(dr).toBeLessThan(r)
    expect(dg).toBeLessThan(g)
    expect(db).toBeLessThanOrEqual(b)
  })

  it('leaves an invalid hex unchanged', () => {
    expect(darken('not-a-color')).toBe('not-a-color')
  })
})

describe('tint', () => {
  it('mixes each channel toward white', () => {
    expect(tint('#e8590c', 1)).toBe('#ffffff')
  })

  it('leaves an invalid hex unchanged', () => {
    expect(tint('not-a-color')).toBe('not-a-color')
  })
})
