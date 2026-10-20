import type { Material, ShippingOption, ShopInput } from './types'

/** Default material presets for new shops. Prices are USD/kg; densities are g/cm3. */
export const DEFAULT_MATERIALS: Material[] = [
  {
    id: 'pla',
    name: 'PLA',
    type: 'PLA',
    pricePerKg: 20,
    densityGCm3: 1.24,
    speedMultiplier: 1.0,
    colors: ['Black', 'White', 'Grey', 'Red', 'Blue'],
    enabled: true,
  },
  {
    id: 'petg',
    name: 'PETG',
    type: 'PETG',
    pricePerKg: 22,
    densityGCm3: 1.27,
    speedMultiplier: 0.8,
    colors: ['Black', 'White', 'Clear', 'Orange'],
    enabled: true,
  },
  {
    id: 'tpu95a',
    name: 'TPU 95A',
    type: 'TPU',
    pricePerKg: 30,
    densityGCm3: 1.21,
    speedMultiplier: 0.35,
    colors: ['Black', 'White', 'Red'],
    enabled: true,
  },
  {
    id: 'abs',
    name: 'ABS',
    type: 'ABS',
    pricePerKg: 20,
    densityGCm3: 1.04,
    speedMultiplier: 0.9,
    colors: ['Black', 'White'],
    enabled: false,
  },
  {
    id: 'asa',
    name: 'ASA',
    type: 'ASA',
    pricePerKg: 23,
    densityGCm3: 1.07,
    speedMultiplier: 0.85,
    colors: ['Black', 'White', 'Grey'],
    enabled: false,
  },
]

export const DEFAULT_SHIPPING_OPTIONS: ShippingOption[] = [
  { id: 'pickup', label: 'Local pickup', price: 0 },
  { id: 'standard', label: 'Standard shipping', price: 8 },
]

/** Defaults tuned for a Bambu Lab P1S (256mm cube bed) per the build brief. */
export const DEFAULT_SHOP_SETTINGS: ShopInput = {
  slug: '',
  name: '',
  tagline: null,
  logo_url: null,
  currency: 'USD',
  materials: DEFAULT_MATERIALS,
  machine_rate_per_hour: 1.5,
  volumetric_flow_mm3_s: 8,
  default_infill_pct: 15,
  wall_factor: 0.25,
  setup_fee: 3,
  labor_per_order: 0,
  markup_pct: 30,
  min_order: 10,
  range_spread_pct: 15,
  shipping_options: DEFAULT_SHIPPING_OPTIONS,
  max_file_mb: 50,
  contact_note: null,
  is_published: true,
  bed_x_mm: 256,
  bed_y_mm: 256,
  bed_z_mm: 256,
}

export const INFILL_PRESETS = [10, 15, 20, 40, 100]
