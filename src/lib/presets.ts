import type {
  FieldVisibility,
  LayerHeightChoice,
  Material,
  ShippingOption,
  ShopInput,
  TurnaroundOption,
} from './types'

/** The brand's default accent color, used as the default for new shops until a seller picks their own. */
export const DEFAULT_BRAND_COLOR = '#E8590C'

/** Default material presets for new shops — a starting point, not a fixed list. Prices are USD/kg; densities are g/cm3. */
export const DEFAULT_MATERIALS: Material[] = [
  {
    id: 'pla',
    name: 'PLA',
    type: 'PLA',
    pricePerKg: 20,
    densityGCm3: 1.24,
    speedMultiplier: 1.0,
    colors: [
      { name: 'Black', hex: '#0b0b0e' },
      { name: 'White', hex: '#ffffff' },
      { name: 'Grey', hex: '#8a8f98' },
      { name: 'Red', hex: '#c0392b' },
      { name: 'Blue', hex: '#2a6fb5' },
    ],
    enabled: true,
  },
  {
    id: 'petg',
    name: 'PETG',
    type: 'PETG',
    pricePerKg: 22,
    densityGCm3: 1.27,
    speedMultiplier: 0.8,
    colors: [
      { name: 'Black', hex: '#0b0b0e' },
      { name: 'White', hex: '#ffffff' },
      { name: 'Clear', hex: null },
      { name: 'Orange', hex: '#e8590c' },
    ],
    enabled: true,
  },
  {
    id: 'tpu95a',
    name: 'TPU 95A',
    type: 'TPU',
    pricePerKg: 30,
    densityGCm3: 1.21,
    speedMultiplier: 0.35,
    colors: [
      { name: 'Black', hex: '#0b0b0e' },
      { name: 'White', hex: '#ffffff' },
      { name: 'Red', hex: '#c0392b' },
    ],
    enabled: true,
  },
  {
    id: 'abs',
    name: 'ABS',
    type: 'ABS',
    pricePerKg: 20,
    densityGCm3: 1.04,
    speedMultiplier: 0.9,
    colors: [
      { name: 'Black', hex: '#0b0b0e' },
      { name: 'White', hex: '#ffffff' },
    ],
    enabled: false,
  },
  {
    id: 'asa',
    name: 'ASA',
    type: 'ASA',
    pricePerKg: 23,
    densityGCm3: 1.07,
    speedMultiplier: 0.85,
    colors: [
      { name: 'Black', hex: '#0b0b0e' },
      { name: 'White', hex: '#ffffff' },
      { name: 'Grey', hex: '#8a8f98' },
    ],
    enabled: false,
  },
]

export const DEFAULT_SHIPPING_OPTIONS: ShippingOption[] = [
  { id: 'pickup', label: 'Local pickup', price: 0 },
  { id: 'standard', label: 'Standard shipping', price: 8 },
]

export const DEFAULT_LAYER_HEIGHT_CHOICES: LayerHeightChoice[] = [
  { mm: 0.12, multiplier: 1.3, label: 'Fine (0.12 mm)' },
  { mm: 0.2, multiplier: 1, label: 'Standard (0.2 mm)' },
  { mm: 0.28, multiplier: 0.75, label: 'Draft (0.28 mm)' },
]

export const DEFAULT_TURNAROUND_OPTIONS: TurnaroundOption[] = [
  { id: 'standard', label: 'Standard (5-7 days)', surchargePct: 0, surchargeFlat: 0 },
  { id: 'rush', label: 'Rush (2 days)', surchargePct: 25, surchargeFlat: 0 },
]

export const DEFAULT_FIELD_VISIBILITY: FieldVisibility = {
  material: true,
  color: true,
  infill: true,
  layerHeight: true,
  quantity: true,
  turnaround: true,
  shipping: true,
  neededBy: true,
  phone: true,
  notes: true,
  modelStats: true,
  priceDisplay: 'range',
}

/** Defaults tuned for a Bambu Lab P1S (256mm cube bed) per the build brief. */
export const DEFAULT_SHOP_SETTINGS: ShopInput = {
  slug: '',
  name: '',
  tagline: null,
  logo_url: null,
  brand_color: DEFAULT_BRAND_COLOR,
  gallery: [],
  currency: 'USD',
  materials: DEFAULT_MATERIALS,
  machine_rate_per_hour: 1.5,
  volumetric_flow_mm3_s: 8,
  default_infill_pct: 15,
  infill_choices: [10, 15, 20, 40, 100],
  layer_height_choices: DEFAULT_LAYER_HEIGHT_CHOICES,
  default_layer_height_mm: 0.2,
  wall_factor: 0.25,
  setup_fee: 3,
  labor_per_order: 0,
  markup_pct: 30,
  min_order: 10,
  range_spread_pct: 15,
  max_quantity: 100,
  turnaround_options: DEFAULT_TURNAROUND_OPTIONS,
  shipping_options: DEFAULT_SHIPPING_OPTIONS,
  field_visibility: DEFAULT_FIELD_VISIBILITY,
  max_file_mb: 50,
  contact_note: null,
  is_published: true,
  bed_x_mm: 256,
  bed_y_mm: 256,
  bed_z_mm: 256,
}

export const INFILL_PRESETS = [10, 15, 20, 40, 100]
