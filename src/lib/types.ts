/** Shared domain types mirroring the pq_shops / pq_orders schema (supabase/migrations/0001_print_quote.sql). */

export interface Material {
  id: string
  name: string
  type: string
  pricePerKg: number
  densityGCm3: number
  speedMultiplier: number
  colors: string[]
  enabled: boolean
}

export interface ShippingOption {
  id: string
  label: string
  price: number
  note?: string
}

export interface Shop {
  id: string
  owner_id: string
  slug: string
  name: string
  tagline: string | null
  logo_url: string | null
  currency: string
  materials: Material[]
  machine_rate_per_hour: number
  volumetric_flow_mm3_s: number
  default_infill_pct: number
  wall_factor: number
  setup_fee: number
  labor_per_order: number
  markup_pct: number
  min_order: number
  range_spread_pct: number
  shipping_options: ShippingOption[]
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
}

export interface PricingResult {
  weightGPerUnit: number
  printTimeHPerUnit: number
  perUnitCost: number
  subtotal: number
  total: number
  low: number
  high: number
}
