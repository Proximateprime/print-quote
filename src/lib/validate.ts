import type { Material, ShippingOption, ShopInput } from './types'
import { validateSlug } from './slug'

export type FieldErrors = Record<string, string>

const CURRENCY_PATTERN = /^[A-Z]{3}$/
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/i

function between(n: number, min: number, max: number): boolean {
  return Number.isFinite(n) && n >= min && n <= max
}

/** Mirrors the pq_shops CHECK constraints in supabase/migrations/0001_print_quote.sql + 0003. */
export function validateShopSettings(shop: ShopInput): FieldErrors {
  const errors: FieldErrors = {}

  const slugResult = validateSlug(shop.slug)
  if (!slugResult.valid) errors.slug = slugResult.error!

  if (!shop.name || shop.name.length < 1 || shop.name.length > 80) {
    errors.name = 'Shop name must be 1–80 characters.'
  }
  if (shop.tagline && shop.tagline.length > 160) {
    errors.tagline = 'Tagline must be 160 characters or fewer.'
  }
  if (shop.logo_url && shop.logo_url.length > 500) {
    errors.logo_url = 'Logo URL is too long.'
  }
  if (!CURRENCY_PATTERN.test(shop.currency)) {
    errors.currency = 'Currency must be a 3-letter ISO code, e.g. USD.'
  }
  if (!Array.isArray(shop.materials) || shop.materials.length > 30) {
    errors.materials = 'Up to 30 materials are allowed.'
  } else {
    shop.materials.forEach((m, i) => {
      const err = validateMaterial(m)
      if (err) errors[`materials.${i}`] = err
    })
  }
  if (!between(shop.machine_rate_per_hour, 0, 1000)) {
    errors.machine_rate_per_hour = 'Machine rate must be between 0 and 1000.'
  }
  if (!(shop.volumetric_flow_mm3_s > 0 && shop.volumetric_flow_mm3_s <= 100)) {
    errors.volumetric_flow_mm3_s = 'Flow rate must be greater than 0 and at most 100 mm³/s.'
  }
  if (!Number.isInteger(shop.default_infill_pct) || !between(shop.default_infill_pct, 0, 100)) {
    errors.default_infill_pct = 'Default infill must be a whole number between 0 and 100.'
  }
  if (!between(shop.wall_factor, 0, 1)) {
    errors.wall_factor = 'Wall factor must be between 0 and 1.'
  }
  if (!between(shop.setup_fee, 0, 10000)) {
    errors.setup_fee = 'Setup fee must be between 0 and 10000.'
  }
  if (!between(shop.labor_per_order, 0, 10000)) {
    errors.labor_per_order = 'Labor per order must be between 0 and 10000.'
  }
  if (!between(shop.markup_pct, 0, 1000)) {
    errors.markup_pct = 'Markup % must be between 0 and 1000.'
  }
  if (!between(shop.min_order, 0, 100000)) {
    errors.min_order = 'Minimum order must be between 0 and 100000.'
  }
  if (!between(shop.range_spread_pct, 0, 100)) {
    errors.range_spread_pct = 'Price range spread must be between 0 and 100%.'
  }
  if (!Array.isArray(shop.shipping_options) || shop.shipping_options.length > 15) {
    errors.shipping_options = 'Up to 15 shipping options are allowed.'
  } else {
    shop.shipping_options.forEach((s, i) => {
      const err = validateShippingOption(s)
      if (err) errors[`shipping_options.${i}`] = err
    })
  }
  if (!Number.isInteger(shop.max_file_mb) || !between(shop.max_file_mb, 1, 50)) {
    errors.max_file_mb = 'Max file size must be a whole number between 1 and 50 MB.'
  }
  if (shop.contact_note && shop.contact_note.length > 1000) {
    errors.contact_note = 'Contact note must be 1000 characters or fewer.'
  }
  if (!Number.isInteger(shop.bed_x_mm) || !between(shop.bed_x_mm, 10, 2000)) {
    errors.bed_x_mm = 'Bed X must be a whole number between 10 and 2000 mm.'
  }
  if (!Number.isInteger(shop.bed_y_mm) || !between(shop.bed_y_mm, 10, 2000)) {
    errors.bed_y_mm = 'Bed Y must be a whole number between 10 and 2000 mm.'
  }
  if (!Number.isInteger(shop.bed_z_mm) || !between(shop.bed_z_mm, 10, 2000)) {
    errors.bed_z_mm = 'Bed Z must be a whole number between 10 and 2000 mm.'
  }

  return errors
}

function validateMaterial(m: Material): string | null {
  if (!m.name || m.name.length > 60) return 'Material name must be 1–60 characters.'
  if (!Number.isFinite(m.pricePerKg) || m.pricePerKg < 0) return 'Price per kg must be 0 or more.'
  if (!Number.isFinite(m.densityGCm3) || m.densityGCm3 <= 0) return 'Density must be greater than 0.'
  if (!Number.isFinite(m.speedMultiplier) || m.speedMultiplier <= 0) return 'Speed multiplier must be greater than 0.'
  if (!Array.isArray(m.colors) || m.colors.length === 0) return 'Add at least one colour.'
  return null
}

function validateShippingOption(s: ShippingOption): string | null {
  if (!s.label || s.label.length > 100) return 'Shipping label must be 1–100 characters.'
  if (!Number.isFinite(s.price) || s.price < 0) return 'Shipping price must be 0 or more.'
  return null
}

export interface OrderFormInput {
  customer_name: string
  customer_email: string
  customer_phone?: string | null
  material: string
  color?: string | null
  quantity: number
  infill_pct?: number | null
  shipping_option?: string | null
  customer_notes?: string | null
  file_name: string
  file_size_bytes: number
}

/** Mirrors the pq_orders CHECK constraints. maxFileMb comes from the shop's max_file_mb setting. */
export function validateOrderForm(order: OrderFormInput, maxFileMb: number): FieldErrors {
  const errors: FieldErrors = {}

  if (!order.customer_name || order.customer_name.length < 1 || order.customer_name.length > 100) {
    errors.customer_name = 'Name must be 1–100 characters.'
  }
  if (!order.customer_email || order.customer_email.length > 200 || !EMAIL_PATTERN.test(order.customer_email)) {
    errors.customer_email = 'Enter a valid email address.'
  }
  if (order.customer_phone && order.customer_phone.length > 40) {
    errors.customer_phone = 'Phone number is too long.'
  }
  if (!order.material || order.material.length > 60) {
    errors.material = 'Choose a material.'
  }
  if (order.color && order.color.length > 60) {
    errors.color = 'Colour name is too long.'
  }
  if (!Number.isInteger(order.quantity) || !between(order.quantity, 1, 1000)) {
    errors.quantity = 'Quantity must be a whole number between 1 and 1000.'
  }
  if (order.infill_pct != null && (!Number.isInteger(order.infill_pct) || !between(order.infill_pct, 0, 100))) {
    errors.infill_pct = 'Infill must be a whole number between 0 and 100.'
  }
  if (order.shipping_option && order.shipping_option.length > 100) {
    errors.shipping_option = 'Shipping option is too long.'
  }
  if (order.customer_notes && order.customer_notes.length > 2000) {
    errors.customer_notes = 'Notes must be 2000 characters or fewer.'
  }
  if (!order.file_name) {
    errors.file_name = 'Upload a file.'
  }
  const maxBytes = Math.min(maxFileMb, 50) * 1024 * 1024
  if (order.file_size_bytes > maxBytes) {
    errors.file_size_bytes = `File is too large — max ${Math.min(maxFileMb, 50)} MB.`
  }
  if (order.file_size_bytes <= 0) {
    errors.file_size_bytes = 'File appears to be empty.'
  }

  return errors
}

/**
 * Sanitise a user-supplied file name for use in a storage path:
 * strips directory components, keeps only safe characters, preserves the extension,
 * and guarantees a non-empty base name.
 */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() || 'model'
  const lastDot = base.lastIndexOf('.')
  const stem = lastDot > 0 ? base.slice(0, lastDot) : base
  const ext = lastDot > 0 ? base.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : ''
  const safeStem = stem
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150)
  const finalStem = safeStem.length > 0 ? safeStem : 'model'
  return ext ? `${finalStem}.${ext}` : finalStem
}
