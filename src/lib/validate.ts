import type {
  FieldVisibility,
  GalleryImage,
  LayerHeightChoice,
  Material,
  ShippingOption,
  ShopInput,
  TurnaroundOption,
} from './types'
import { validateSlug } from './slug'

export type FieldErrors = Record<string, string>

const CURRENCY_PATTERN = /^[A-Z]{3}$/
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/i
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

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
  if (!HEX_COLOR_PATTERN.test(shop.brand_color)) {
    errors.brand_color = 'Brand color must be a hex code like #E8590C.'
  }
  if (!Array.isArray(shop.materials) || shop.materials.length > 30) {
    errors.materials = 'Up to 30 materials are allowed.'
  } else {
    shop.materials.forEach((m, i) => {
      const err = validateMaterial(m)
      if (err) errors[`materials.${i}`] = err
    })
  }
  if (!Array.isArray(shop.gallery) || shop.gallery.length > 8) {
    errors.gallery = 'Up to 8 gallery photos are allowed.'
  } else {
    shop.gallery.forEach((g, i) => {
      const err = validateGalleryImage(g)
      if (err) errors[`gallery.${i}`] = err
    })
  }
  if (!between(shop.machine_rate_per_hour, 0, 1000)) {
    errors.machine_rate_per_hour = 'Printer time rate must be between 0 and 1000.'
  }
  if (!(shop.volumetric_flow_mm3_s > 0 && shop.volumetric_flow_mm3_s <= 100)) {
    errors.volumetric_flow_mm3_s = 'Print speed must be greater than 0 and at most 100 mm³/s.'
  }
  if (!Number.isInteger(shop.default_infill_pct) || !between(shop.default_infill_pct, 0, 100)) {
    errors.default_infill_pct = 'Default infill must be a whole number between 0 and 100.'
  }
  if (!Array.isArray(shop.infill_choices) || shop.infill_choices.length < 1 || shop.infill_choices.length > 10) {
    errors.infill_choices = 'Offer between 1 and 10 infill choices.'
  } else if (shop.infill_choices.some((pct) => !Number.isInteger(pct) || !between(pct, 0, 100))) {
    errors.infill_choices = 'Infill choices must be whole numbers between 0 and 100.'
  }
  if (!Array.isArray(shop.layer_height_choices) || shop.layer_height_choices.length < 1 || shop.layer_height_choices.length > 6) {
    errors.layer_height_choices = 'Offer between 1 and 6 layer height choices.'
  } else {
    shop.layer_height_choices.forEach((lh, i) => {
      const err = validateLayerHeightChoice(lh)
      if (err) errors[`layer_height_choices.${i}`] = err
    })
    if (
      Object.keys(errors).every((k) => !k.startsWith('layer_height_choices.')) &&
      !shop.layer_height_choices.some((lh) => Math.abs(lh.mm - shop.default_layer_height_mm) < 0.001)
    ) {
      errors.default_layer_height_mm = 'Default layer height must match one of the offered choices.'
    }
  }
  if (!between(shop.wall_factor, 0, 1)) {
    errors.wall_factor = 'Wall factor must be between 0 and 1.'
  }
  if (!between(shop.setup_fee, 0, 10000)) {
    errors.setup_fee = 'Setup fee must be between 0 and 10000.'
  }
  if (!between(shop.labor_per_order, 0, 10000)) {
    errors.labor_per_order = 'Handling per order must be between 0 and 10000.'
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
  if (!Number.isInteger(shop.max_quantity) || !between(shop.max_quantity, 1, 1000)) {
    errors.max_quantity = 'Max quantity must be a whole number between 1 and 1000.'
  }
  if (!Array.isArray(shop.turnaround_options) || shop.turnaround_options.length < 1 || shop.turnaround_options.length > 10) {
    errors.turnaround_options = 'Offer between 1 and 10 turnaround options.'
  } else {
    shop.turnaround_options.forEach((t, i) => {
      const err = validateTurnaroundOption(t)
      if (err) errors[`turnaround_options.${i}`] = err
    })
  }
  if (!Array.isArray(shop.shipping_options) || shop.shipping_options.length > 15) {
    errors.shipping_options = 'Up to 15 shipping options are allowed.'
  } else {
    shop.shipping_options.forEach((s, i) => {
      const err = validateShippingOption(s)
      if (err) errors[`shipping_options.${i}`] = err
    })
  }
  const visibilityError = validateFieldVisibility(shop.field_visibility)
  if (visibilityError) errors.field_visibility = visibilityError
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
  if (!Number.isFinite(m.pricePerKg) || !between(m.pricePerKg, 1, 1000)) return 'Price per kg must be between 1 and 1000.'
  if (!Number.isFinite(m.densityGCm3) || !between(m.densityGCm3, 0.5, 3.0)) return 'Density must be between 0.5 and 3.0 g/cm³.'
  if (!Number.isFinite(m.speedMultiplier) || m.speedMultiplier <= 0) return 'Speed multiplier must be greater than 0.'
  if (!Array.isArray(m.colors) || m.colors.length === 0) return 'Add at least one color.'
  for (const c of m.colors) {
    if (!c.name || c.name.length > 40) return 'Color names must be 1–40 characters.'
    if (c.hex && !HEX_COLOR_PATTERN.test(c.hex)) return 'Color swatch must be a hex code like #FFFFFF.'
  }
  return null
}

function validateShippingOption(s: ShippingOption): string | null {
  if (!s.label || s.label.length > 100) return 'Shipping label must be 1–100 characters.'
  if (!Number.isFinite(s.price) || s.price < 0) return 'Shipping price must be 0 or more.'
  return null
}

function validateGalleryImage(g: GalleryImage): string | null {
  if (!g.url || g.url.length > 600) return 'Gallery image URL is missing or too long.'
  if (g.caption && g.caption.length > 160) return 'Caption must be 160 characters or fewer.'
  return null
}

function validateLayerHeightChoice(lh: LayerHeightChoice): string | null {
  if (!Number.isFinite(lh.mm) || !between(lh.mm, 0.05, 1.0)) return 'Layer height must be between 0.05 and 1 mm.'
  if (!Number.isFinite(lh.multiplier) || !between(lh.multiplier, 0.3, 3.0)) return 'Layer height multiplier must be between 0.3 and 3.0.'
  return null
}

function validateTurnaroundOption(t: TurnaroundOption): string | null {
  if (!t.label || t.label.length > 60) return 'Turnaround label must be 1–60 characters.'
  if (!Number.isFinite(t.surchargePct) || !between(t.surchargePct, 0, 500)) return 'Turnaround surcharge % must be between 0 and 500.'
  if (!Number.isFinite(t.surchargeFlat) || !between(t.surchargeFlat, 0, 10000)) return 'Turnaround flat surcharge must be between 0 and 10000.'
  return null
}

const PRICE_DISPLAYS = new Set(['range', 'single', 'hidden'])

function validateFieldVisibility(v: FieldVisibility): string | null {
  if (!v || typeof v !== 'object') return 'Field visibility settings are missing.'
  const boolKeys: Array<keyof FieldVisibility> = [
    'material', 'color', 'infill', 'layerHeight', 'quantity', 'turnaround',
    'shipping', 'neededBy', 'phone', 'notes', 'modelStats',
  ]
  for (const key of boolKeys) {
    if (typeof v[key] !== 'boolean') return `Field visibility "${key}" must be true or false.`
  }
  if (!PRICE_DISPLAYS.has(v.priceDisplay)) return 'Price display must be "range", "single" or "hidden".'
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
  layer_height_mm?: number | null
  turnaround_option?: string | null
  needed_by?: string | null
  shipping_option?: string | null
  customer_notes?: string | null
  file_name: string
  file_size_bytes: number
}

/**
 * Mirrors the pq_orders CHECK constraints. maxFileMb comes from the shop's max_file_mb setting;
 * maxQuantity from the shop's max_quantity setting (always clamped to the DB's hard cap of 1000).
 */
export function validateOrderForm(order: OrderFormInput, maxFileMb: number, maxQuantity = 1000): FieldErrors {
  const errors: FieldErrors = {}
  const maxQty = Math.min(maxQuantity, 1000)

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
    errors.color = 'Color name is too long.'
  }
  if (!Number.isInteger(order.quantity) || !between(order.quantity, 1, maxQty)) {
    errors.quantity = `Quantity must be a whole number between 1 and ${maxQty}.`
  }
  if (order.infill_pct != null && (!Number.isInteger(order.infill_pct) || !between(order.infill_pct, 0, 100))) {
    errors.infill_pct = 'Infill must be a whole number between 0 and 100.'
  }
  if (order.layer_height_mm != null && !between(order.layer_height_mm, 0.05, 1.0)) {
    errors.layer_height_mm = 'Layer height must be between 0.05 and 1 mm.'
  }
  if (order.turnaround_option && order.turnaround_option.length > 60) {
    errors.turnaround_option = 'Turnaround option is too long.'
  }
  if (order.needed_by) {
    if (!DATE_PATTERN.test(order.needed_by) || Number.isNaN(new Date(order.needed_by).getTime())) {
      errors.needed_by = 'Enter a valid date (YYYY-MM-DD).'
    }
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

export interface ImageFileCheck {
  type: string
  size: number
}

/** Shared client-side check for logo/gallery image uploads — mirrors the storage bucket's own limits. */
export function validateImageFile(file: ImageFileCheck, maxBytes: number, allowedTypes: string[]): string | null {
  if (!allowedTypes.includes(file.type)) {
    return `Please upload one of: ${allowedTypes.map((t) => t.replace('image/', '')).join(', ')}.`
  }
  if (file.size > maxBytes) {
    return `Image must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller.`
  }
  if (file.size <= 0) {
    return 'This image appears to be empty.'
  }
  return null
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

const LIST_LABELS: Record<string, string> = {
  materials: 'Material',
  gallery: 'Gallery photo',
  layer_height_choices: 'Layer height',
  turnaround_options: 'Turnaround option',
  shipping_options: 'Shipping option',
}

/**
 * Turns validateShopSettings() errors into plain sentences a seller can act on, e.g.
 * "Material 2 (PETG): Price per gram must be …". Used where the form can't point at the field.
 */
export function describeShopErrors(errors: FieldErrors, shop: ShopInput): string[] {
  return Object.entries(errors).map(([key, message]) => {
    const [list, index] = key.split('.')
    const label = LIST_LABELS[list]
    if (!label || index === undefined) return message
    const i = Number(index)
    const item = (shop as unknown as Record<string, unknown[]>)[list]?.[i] as { name?: unknown; label?: unknown } | undefined
    const name = typeof item?.name === 'string' && item.name.trim() ? item.name.trim() : typeof item?.label === 'string' && item.label.trim() ? item.label.trim() : ''
    return `${label} ${i + 1}${name ? ` (${name})` : ''}: ${message}`
  })
}
