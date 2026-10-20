import { describe, expect, it } from 'vitest'
import { dashboardMeta, landingMeta, loginMeta, notFoundMeta, shopMeta } from '../../src/lib/meta'

describe('per-route <title>/description', () => {
  it('landing', () => {
    expect(landingMeta().title).toBe('QuoteDrop · Instant quote page for 3D print sellers')
    expect(landingMeta().description.length).toBeGreaterThan(0)
  })

  it('login', () => {
    expect(loginMeta().title).toBe('Sign in · QuoteDrop')
  })

  it('dashboard', () => {
    expect(dashboardMeta().title).toBe('Dashboard · QuoteDrop')
  })

  it('shop page uses the shop name and tagline, and the shop brand color as theme-color', () => {
    const meta = shopMeta({ name: 'Jarvis Prints', tagline: 'Fast local prints', brand_color: '#0F766E' })
    expect(meta.title).toBe('Jarvis Prints · Get a 3D print quote')
    expect(meta.description).toBe('Fast local prints')
    expect(meta.themeColor).toBe('#0F766E')
  })

  it('shop page falls back to a generated description when there is no tagline', () => {
    const meta = shopMeta({ name: 'Jarvis Prints', tagline: null, brand_color: '#0F766E' })
    expect(meta.description).toContain('Jarvis Prints')
  })

  it('shop page with no shop (not found) matches the shop-route 404 copy', () => {
    expect(shopMeta(null)).toEqual(notFoundMeta(true))
  })

  it('404 for an unknown /s/:slug mentions the shop not being published', () => {
    const meta = notFoundMeta(true)
    expect(meta.title).toBe('Page not found · QuoteDrop')
    expect(meta.description).toMatch(/shop hasn't published/i)
  })

  it('404 for any other unknown route uses the generic copy', () => {
    const meta = notFoundMeta(false)
    expect(meta.description).toBe("That page doesn't exist.")
  })
})
