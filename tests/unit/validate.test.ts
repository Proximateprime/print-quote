import { describe, expect, it } from 'vitest'
import { DEFAULT_SHOP_SETTINGS } from '../../src/lib/presets'
import { sanitizeFileName, validateImageFile, validateOrderForm, validateShopSettings } from '../../src/lib/validate'

describe('validateShopSettings', () => {
  it('passes for the documented default shop settings plus a valid slug/name', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'my-shop-test', name: '3D Solutions' }
    const errors = validateShopSettings(shop)
    expect(errors).toEqual({})
  })

  it('flags an invalid slug', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'ab', name: 'Shop' }
    expect(validateShopSettings(shop).slug).toBeDefined()
  })

  it('flags a name over 80 chars', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'x'.repeat(81) }
    expect(validateShopSettings(shop).name).toBeDefined()
  })

  it('flags a currency that is not a 3-letter code', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', currency: 'us' }
    expect(validateShopSettings(shop).currency).toBeDefined()
  })

  it('flags an out-of-range wall factor', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', wall_factor: 1.5 }
    expect(validateShopSettings(shop).wall_factor).toBeDefined()
  })

  it('flags more than 30 materials', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      materials: Array.from({ length: 31 }, (_, i) => ({ ...DEFAULT_SHOP_SETTINGS.materials[0], id: String(i) })),
    }
    expect(validateShopSettings(shop).materials).toBeDefined()
  })

  it('flags a material with zero density', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      materials: [{ ...DEFAULT_SHOP_SETTINGS.materials[0], densityGCm3: 0 }],
    }
    expect(validateShopSettings(shop)['materials.0']).toBeDefined()
  })

  it('flags more than 15 shipping options', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      shipping_options: Array.from({ length: 16 }, (_, i) => ({ id: String(i), label: `Opt ${i}`, price: 0 })),
    }
    expect(validateShopSettings(shop).shipping_options).toBeDefined()
  })

  it('flags max_file_mb outside 1-50', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', max_file_mb: 51 }
    expect(validateShopSettings(shop).max_file_mb).toBeDefined()
  })

  it('flags bed dimensions outside 10-2000mm', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', bed_x_mm: 5 }
    expect(validateShopSettings(shop).bed_x_mm).toBeDefined()
  })

  it('flags a brand color that is not a 6-digit hex code', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', brand_color: 'orange' }
    expect(validateShopSettings(shop).brand_color).toBeDefined()
  })

  it('accepts a valid hex brand color', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', brand_color: '#14213D' }
    expect(validateShopSettings(shop).brand_color).toBeUndefined()
  })

  it('flags a material price per kg outside 1-1000', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      materials: [{ ...DEFAULT_SHOP_SETTINGS.materials[0], pricePerKg: 0 }],
    }
    expect(validateShopSettings(shop)['materials.0']).toBeDefined()
  })

  it('flags a material density outside 0.5-3.0', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      materials: [{ ...DEFAULT_SHOP_SETTINGS.materials[0], densityGCm3: 4 }],
    }
    expect(validateShopSettings(shop)['materials.0']).toBeDefined()
  })

  it('flags a material color swatch that is not a valid hex code', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      materials: [{ ...DEFAULT_SHOP_SETTINGS.materials[0], colors: [{ name: 'Gold', hex: 'not-a-hex' }] }],
    }
    expect(validateShopSettings(shop)['materials.0']).toBeDefined()
  })

  it('accepts a custom material like Silk PLA Gold with a hex swatch', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      materials: [{ id: 'silk-gold', name: 'Silk PLA Gold', type: 'PLA', pricePerKg: 28, densityGCm3: 1.24, speedMultiplier: 0.9, colors: [{ name: 'Gold', hex: '#D4AF37' }], enabled: true }],
    }
    expect(validateShopSettings(shop)['materials.0']).toBeUndefined()
  })

  it('flags more than 8 gallery photos', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      gallery: Array.from({ length: 9 }, (_, i) => ({ url: `https://example.com/${i}.png` })),
    }
    expect(validateShopSettings(shop).gallery).toBeDefined()
  })

  it('flags a gallery caption over 160 characters', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      gallery: [{ url: 'https://example.com/a.png', caption: 'x'.repeat(161) }],
    }
    expect(validateShopSettings(shop)['gallery.0']).toBeDefined()
  })

  it('flags empty infill choices', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', infill_choices: [] }
    expect(validateShopSettings(shop).infill_choices).toBeDefined()
  })

  it('flags an out-of-range infill choice', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', infill_choices: [10, 150] }
    expect(validateShopSettings(shop).infill_choices).toBeDefined()
  })

  it('flags a layer height choice out of the 0.05-1mm range', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      layer_height_choices: [{ mm: 2, multiplier: 1 }],
      default_layer_height_mm: 2,
    }
    expect(validateShopSettings(shop)['layer_height_choices.0']).toBeDefined()
  })

  it('flags a default layer height that does not match any offered choice', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', default_layer_height_mm: 0.4 }
    expect(validateShopSettings(shop).default_layer_height_mm).toBeDefined()
  })

  it('flags max_quantity outside 1-1000', () => {
    const shop = { ...DEFAULT_SHOP_SETTINGS, slug: 'valid-slug', name: 'Shop', max_quantity: 0 }
    expect(validateShopSettings(shop).max_quantity).toBeDefined()
  })

  it('flags a turnaround option with an out-of-range surcharge', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      turnaround_options: [{ id: 'rush', label: 'Rush', surchargePct: 1000, surchargeFlat: 0 }],
    }
    expect(validateShopSettings(shop)['turnaround_options.0']).toBeDefined()
  })

  it('flags field_visibility with a missing boolean', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      field_visibility: { ...DEFAULT_SHOP_SETTINGS.field_visibility, material: 'yes' as unknown as boolean },
    }
    expect(validateShopSettings(shop).field_visibility).toBeDefined()
  })

  it('flags an invalid priceDisplay value', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      field_visibility: { ...DEFAULT_SHOP_SETTINGS.field_visibility, priceDisplay: 'both' as unknown as 'range' },
    }
    expect(validateShopSettings(shop).field_visibility).toBeDefined()
  })

  it('passes with a "request a quote" (hidden price) field_visibility setting', () => {
    const shop = {
      ...DEFAULT_SHOP_SETTINGS,
      slug: 'valid-slug',
      name: 'Shop',
      field_visibility: { ...DEFAULT_SHOP_SETTINGS.field_visibility, priceDisplay: 'hidden' as const },
    }
    expect(validateShopSettings(shop).field_visibility).toBeUndefined()
  })
})

describe('validateOrderForm', () => {
  const validOrder = {
    customer_name: 'Jane Doe',
    customer_email: 'jane@example.com',
    material: 'PLA',
    quantity: 2,
    file_name: 'model.stl',
    file_size_bytes: 1024,
  }

  it('passes for a valid order', () => {
    expect(validateOrderForm(validOrder, 50)).toEqual({})
  })

  it('flags a missing/invalid email', () => {
    expect(validateOrderForm({ ...validOrder, customer_email: 'not-an-email' }, 50).customer_email).toBeDefined()
  })

  it('flags an empty name', () => {
    expect(validateOrderForm({ ...validOrder, customer_name: '' }, 50).customer_name).toBeDefined()
  })

  it('flags quantity outside 1-1000', () => {
    expect(validateOrderForm({ ...validOrder, quantity: 0 }, 50).quantity).toBeDefined()
    expect(validateOrderForm({ ...validOrder, quantity: 1001 }, 50).quantity).toBeDefined()
    expect(validateOrderForm({ ...validOrder, quantity: 1.5 }, 50).quantity).toBeDefined()
  })

  it('flags a file over the shop max_file_mb', () => {
    const errors = validateOrderForm({ ...validOrder, file_size_bytes: 60 * 1024 * 1024 }, 50)
    expect(errors.file_size_bytes).toBeDefined()
  })

  it('never allows a file over the 50MB hard cap even if shop max_file_mb is misconfigured', () => {
    const errors = validateOrderForm({ ...validOrder, file_size_bytes: 51 * 1024 * 1024 }, 80)
    expect(errors.file_size_bytes).toBeDefined()
  })

  it('flags an empty file', () => {
    expect(validateOrderForm({ ...validOrder, file_size_bytes: 0 }, 50).file_size_bytes).toBeDefined()
  })

  it('flags notes over 2000 chars', () => {
    expect(validateOrderForm({ ...validOrder, customer_notes: 'x'.repeat(2001) }, 50).customer_notes).toBeDefined()
  })

  it('respects a shop-configured max quantity below the 1000 hard cap', () => {
    expect(validateOrderForm({ ...validOrder, quantity: 20 }, 50, 10).quantity).toBeDefined()
    expect(validateOrderForm({ ...validOrder, quantity: 10 }, 50, 10).quantity).toBeUndefined()
  })

  it('never allows more than 1000 even if shop max_quantity is misconfigured above it', () => {
    expect(validateOrderForm({ ...validOrder, quantity: 1001 }, 50, 5000).quantity).toBeDefined()
  })

  it('flags a layer height outside 0.05-1mm', () => {
    expect(validateOrderForm({ ...validOrder, layer_height_mm: 2 }, 50).layer_height_mm).toBeDefined()
    expect(validateOrderForm({ ...validOrder, layer_height_mm: 0.2 }, 50).layer_height_mm).toBeUndefined()
  })

  it('flags a malformed needed_by date', () => {
    expect(validateOrderForm({ ...validOrder, needed_by: 'next tuesday' }, 50).needed_by).toBeDefined()
    expect(validateOrderForm({ ...validOrder, needed_by: '2026-12-01' }, 50).needed_by).toBeUndefined()
  })

  it('flags a turnaround option label that is too long', () => {
    expect(validateOrderForm({ ...validOrder, turnaround_option: 'x'.repeat(61) }, 50).turnaround_option).toBeDefined()
  })
})

describe('validateImageFile', () => {
  const oneMb = 1024 * 1024

  it('passes a valid PNG under the size limit', () => {
    expect(validateImageFile({ type: 'image/png', size: 500_000 }, oneMb, ['image/png', 'image/jpeg', 'image/webp'])).toBeNull()
  })

  it('rejects SVG when not in the allowed type list', () => {
    expect(validateImageFile({ type: 'image/svg+xml', size: 1000 }, oneMb, ['image/png', 'image/jpeg', 'image/webp'])).toBeTruthy()
  })

  it('rejects a file over the byte limit', () => {
    expect(validateImageFile({ type: 'image/png', size: oneMb + 1 }, oneMb, ['image/png'])).toBeTruthy()
  })

  it('rejects an empty file', () => {
    expect(validateImageFile({ type: 'image/png', size: 0 }, oneMb, ['image/png'])).toBeTruthy()
  })
})

describe('sanitizeFileName', () => {
  it('keeps a simple safe file name as-is', () => {
    expect(sanitizeFileName('model.stl')).toBe('model.stl')
  })

  it('strips directory components', () => {
    expect(sanitizeFileName('../../etc/passwd.stl')).toBe('passwd.stl')
    expect(sanitizeFileName('C:\\Users\\me\\model.stl')).toBe('model.stl')
  })

  it('replaces unsafe characters', () => {
    expect(sanitizeFileName('my cool model #1.stl')).toBe('my-cool-model-1.stl')
  })

  it('lowercases the extension', () => {
    expect(sanitizeFileName('Model.STL')).toBe('Model.stl')
  })

  it('falls back to a default name when the stem is empty after sanitizing', () => {
    expect(sanitizeFileName('???.stl')).toBe('model.stl')
  })

  it('handles file names with no extension', () => {
    expect(sanitizeFileName('model')).toBe('model')
  })
})
