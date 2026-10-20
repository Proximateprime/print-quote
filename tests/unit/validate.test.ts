import { describe, expect, it } from 'vitest'
import { DEFAULT_SHOP_SETTINGS } from '../../src/lib/presets'
import { sanitizeFileName, validateOrderForm, validateShopSettings } from '../../src/lib/validate'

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
