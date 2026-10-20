/**
 * Shared domain types mirroring the pq_shops / pq_orders schema
 * (supabase/migrations/0001_print_quote.sql through 0004_customization.sql).
 */

export interface MaterialColor {
  name: string
  hex?: string | null
}

export interface Material {
  id: string
  name: string
  type: string
  pricePerKg: number
  densityGCm3: number
  speedMultiplier: number
  colors: MaterialColor[]
  enabled: boolean
}

export interface ShippingOption {
  id: string
  label: string
  price: number
  note?: string
}

export interface GalleryImage {
  url: string
  caption?: string | null
}

export interface LayerHeightChoice {
  mm: number
  /** Multiplier applied to print time: finer layers (smaller mm) take longer, so > 1. */
  multiplier: number
  label?: string
}

export interface TurnaroundOption {
  id: string
  label: string
  surchargePct: number
  surchargeFlat: number
}

export type PriceDisplay = 'range' | 'single' | 'hidden'

/** Controls which optional fields/sections the customer page shows; hidden ones use the shop default. */
export interface FieldVisibility {
  material: boolean
  color: boolean
  infill: boolean
  layerHeight: boolean
  quantity: boolean
  turnaround: boolean
  shipping: boolean
  neededBy: boolean
  phone: boolean
  notes: boolean
  modelStats: boolean
  priceDisplay: PriceDisplay
}

export interface Shop {
  id: string
  owner_id: string
  slug: string
  name: string
  tagline: string | null
  logo_url: string | null
  brand_color: string
  gallery: GalleryImage[]
  currency: string
  materials: Material[]
  machine_rate_per_hour: number
  volumetric_flow_mm3_s: number
  default_infill_pct: number
  infill_choices: number[]
  layer_height_choices: LayerHeightChoice[]
  default_layer_height_mm: number
  wall_factor: number
  setup_fee: number
  labor_per_order: number
  markup_pct: number
  min_order: number
  range_spread_pct: number
  max_quantity: number
  turnaround_options: TurnaroundOption[]
  shipping_options: ShippingOption[]
  field_visibility: FieldVisibility
  max_file_mb: number
  contact_note: string | null
  is_published: boolean
  bed_x_mm: number
  bed_y_mm: number
  bed_z_mm: number
  created_at: string
  updated_at: string
}

/** Fields the UI collects when creating/editing a shop (no id/owner_id/timestamps). */
export type ShopInput = Omit<Shop, 'id' | 'owner_id' | 'created_at' | 'updated_at'>

export type OrderStatus = 'new' | 'quoted' | 'accepted' | 'done'

export interface BBoxMm {
  x: number
  y: number
  z: number
}

export interface Order {
  id: string
  shop_id: string
  created_at: string
  status: OrderStatus
  customer_name: string
  customer_email: string
  customer_phone: string | null
  material: string
  color: string | null
  quantity: number
  infill_pct: number | null
  layer_height_mm: number | null
  turnaround_option: string | null
  turnaround_surcharge: number | null
  needed_by: string | null
  shipping_option: string | null
  customer_notes: string | null
  file_path: string
  file_name: string
  file_size_bytes: number | null
  volume_cm3: number | null
  bbox_mm: BBoxMm | null
  weight_g: number | null
  print_time_h: number | null
  est_price_low: number | null
  est_price_high: number | null
  quoted_price: number | null
  seller_notes: string | null
  updated_at: string
}

/** Fields the public order-insert grant permits (see grant insert (...) on pq_orders). */
export type OrderInsert = Pick<
  Order,
  | 'id'
  | 'shop_id'
  | 'customer_name'
  | 'customer_email'
  | 'customer_phone'
  | 'material'
  | 'color'
  | 'quantity'
  | 'infill_pct'
  | 'layer_height_mm'
  | 'turnaround_option'
  | 'turnaround_surcharge'
  | 'needed_by'
  | 'shipping_option'
  | 'customer_notes'
  | 'file_path'
  | 'file_name'
  | 'file_size_bytes'
  | 'volume_cm3'
  | 'bbox_mm'
  | 'weight_g'
  | 'print_time_h'
  | 'est_price_low'
  | 'est_price_high'
>

export interface MeshStats {
  volumeMm3: number
  volumeCm3: number
  surfaceAreaMm2: number
  bboxMm: BBoxMm
  minMm: BBoxMm
  triangleCount: number
  nonManifold: boolean
  warnings: string[]
}

export interface PricingInput {
  material: Material
  effectiveVolumeMm3: number
  quantity: number
  shippingPrice: number
  machineRatePerHour: number
  volumetricFlowMm3S: number
  setupFee: number
  laborPerOrder: number
  markupPct: number
  minOrder: number
  rangeSpreadPct: number
  /** Applied to per-unit print time; finer layer heights print slower. Defaults to 1. */
  layerHeightMultiplier?: number
  /** Percent added on top of (marked-up cost + setup + labor) for a chosen turnaround option. Defaults to 0. */
  turnaroundSurchargePct?: number
  /** Flat amount added for a chosen turnaround option. Defaults to 0. */
  turnaroundSurchargeFlat?: number
}

export interface PricingResult {
  weightGPerUnit: number
  printTimeHPerUnit: number
  perUnitCost: number
  subtotal: number
  total: number
  low: number
  high: number
  /** True when the subtotal (before shipping) was raised to the shop's minimum order. */
  minOrderApplied: boolean
  /** The $ amount added by the chosen turnaround surcharge (0 if none). */
  turnaroundAmount: number
}

export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'] as const
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number]
