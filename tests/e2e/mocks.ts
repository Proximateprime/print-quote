import type { Page, Route } from '@playwright/test'

/** Matches the fake project URL baked into the build by playwright.config.ts's webServer command. */
export const FAKE_PROJECT_REF = 'fake-project'
/**
 * When the mocked specs run against an already-deployed build (BASE_URL set), that build has the
 * real project URL baked in, so the supabase-js storage key uses the real project ref. All network
 * calls are still intercepted by page.route, so nothing touches the real backend.
 */
const PROJECT_REF =
  process.env.BASE_URL && process.env.VITE_SUPABASE_URL
    ? new URL(process.env.VITE_SUPABASE_URL).hostname.split('.')[0]
    : FAKE_PROJECT_REF
export const AUTH_STORAGE_KEY = `sb-${PROJECT_REF}-auth-token`

export const TEST_OWNER_ID = '22222222-2222-2222-2222-222222222222'

export const TEST_SHOP = {
  id: '11111111-1111-1111-1111-111111111111',
  owner_id: TEST_OWNER_ID,
  slug: 'test-shop',
  name: '3D Solutions',
  tagline: 'Fast, friendly prints in PETG and TPU',
  logo_url: null,
  brand_color: '#E8590C',
  gallery: [] as Array<{ url: string; caption?: string | null }>,
  currency: 'USD',
  materials: [
    { id: 'pla', name: 'PLA', type: 'PLA', pricePerKg: 20, densityGCm3: 1.24, speedMultiplier: 1, colors: [{ name: 'Black', hex: '#0b0b0e' }, { name: 'White', hex: '#ffffff' }], enabled: true },
    { id: 'petg', name: 'PETG', type: 'PETG', pricePerKg: 22, densityGCm3: 1.27, speedMultiplier: 0.8, colors: [{ name: 'Black', hex: '#0b0b0e' }, { name: 'Clear' }], enabled: true },
  ],
  machine_rate_per_hour: 1.5,
  volumetric_flow_mm3_s: 8,
  default_infill_pct: 15,
  infill_choices: [10, 15, 20, 40, 100],
  layer_height_choices: [
    { mm: 0.12, multiplier: 1.3, label: 'Fine (0.12 mm)' },
    { mm: 0.2, multiplier: 1, label: 'Standard (0.2 mm)' },
    { mm: 0.28, multiplier: 0.75, label: 'Draft (0.28 mm)' },
  ],
  default_layer_height_mm: 0.2,
  wall_factor: 0.25,
  setup_fee: 3,
  labor_per_order: 0,
  markup_pct: 30,
  min_order: 10,
  range_spread_pct: 15,
  max_quantity: 100,
  turnaround_options: [
    { id: 'standard', label: 'Standard (5-7 days)', surchargePct: 0, surchargeFlat: 0 },
    { id: 'rush', label: 'Rush (2 days)', surchargePct: 25, surchargeFlat: 0 },
  ],
  shipping_options: [
    { id: 'pickup', label: 'Local pickup', price: 0 },
    { id: 'standard', label: 'Standard shipping', price: 8 },
  ],
  field_visibility: {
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
    priceDisplay: 'range' as const,
  },
  max_file_mb: 50,
  contact_note: 'Usually replies within a day.',
  is_published: true,
  bed_x_mm: 256,
  bed_y_mm: 256,
  bed_z_mm: 256,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
}

export function makeOrder(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    shop_id: TEST_SHOP.id,
    created_at: '2026-01-01T12:00:00.000Z',
    status: 'new',
    customer_name: 'Jane Doe',
    customer_email: 'jane@example.com',
    customer_phone: null,
    material: 'PLA',
    color: 'Black',
    quantity: 2,
    infill_pct: 15,
    layer_height_mm: 0.2,
    turnaround_option: 'Standard (5-7 days)',
    turnaround_surcharge: 0,
    needed_by: null,
    shipping_option: 'Local pickup',
    customer_notes: 'Please print fast!',
    file_path: `${TEST_SHOP.id}/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/model.stl`,
    file_name: 'model.stl',
    file_size_bytes: 684,
    volume_cm3: 8,
    bbox_mm: { x: 20, y: 20, z: 20 },
    weight_g: 3.6,
    print_time_h: 0.2,
    est_price_low: 10,
    est_price_high: 11.5,
    quoted_price: null,
    seller_notes: null,
    updated_at: '2026-01-01T12:00:00.000Z',
    ...overrides,
  }
}

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

/** Mocks GET /rest/v1/pq_shops for the public shop page (maybeSingle -> PostgREST returns an array). */
export async function mockPublicShop(page: Page, shop: typeof TEST_SHOP | null) {
  await page.route('**/rest/v1/pq_shops**', async (route) => {
    if (route.request().method() !== 'GET') return json(route, 200, {})
    if (shop) await json(route, 200, [shop])
    else await json(route, 200, [])
  })
}

/** Mocks the authenticated owner's shop lookup + update, used by the dashboard. */
export async function mockOwnerShop(page: Page, shop: typeof TEST_SHOP) {
  await page.route('**/rest/v1/pq_shops**', async (route) => {
    const method = route.request().method()
    if (method === 'GET') await json(route, 200, [shop])
    else if (method === 'PATCH') {
      const patch = route.request().postDataJSON() as Record<string, unknown>
      await json(route, 200, [{ ...shop, ...patch }])
    } else await json(route, 200, [shop])
  })
}

export async function mockOrders(page: Page, orders: ReturnType<typeof makeOrder>[]) {
  const patchedIds: string[] = []
  await page.route('**/rest/v1/pq_orders**', async (route) => {
    const req = route.request()
    const method = req.method()
    if (method === 'GET') {
      await json(route, 200, orders)
    } else if (method === 'PATCH') {
      const url = new URL(req.url())
      const idFilter = url.searchParams.get('id') ?? ''
      const id = idFilter.replace('eq.', '')
      patchedIds.push(id)
      const body = req.postDataJSON() as Record<string, unknown>
      const order = orders.find((o) => o.id === id)
      const updated = order ? { ...order, ...body } : { ...orders[0], ...body }
      await json(route, 200, [updated])
    } else if (method === 'DELETE') {
      await json(route, 200, [])
    } else if (method === 'POST') {
      await route.fulfill({ status: 201, contentType: 'application/json', body: '' })
    } else {
      await json(route, 200, [])
    }
  })
  return patchedIds
}

export async function mockStorageUploads(page: Page) {
  await page.route('**/storage/v1/object/**', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from('fake-file-contents') })
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: 'ok' }) })
    }
  })
}

type FeedbackOutcome = 'success' | 'error'

/** Mocks POST /rest/v1/app_feedback used by the "What else do you need?" form. */
export async function mockFeedback(page: Page, outcome: FeedbackOutcome = 'success') {
  await page.route('**/rest/v1/app_feedback**', async (route) => {
    if (route.request().method() !== 'POST') return json(route, 200, []);
    if (outcome === 'error') {
      await json(route, 400, { message: 'rate_limited: too many feedback submissions, try again in a minute', code: 'P0001' })
    } else {
      await route.fulfill({ status: 201, contentType: 'application/json', body: '' })
    }
  })
}

export async function injectOwnerSession(page: Page, ownerId = TEST_OWNER_ID) {
  await page.addInitScript(
    ({ key, ownerId }) => {
      const session = {
        access_token: 'fake-access-token',
        refresh_token: 'fake-refresh-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        expires_in: 3600,
        token_type: 'bearer',
        user: { id: ownerId, email: 'seller@example.com', aud: 'authenticated', role: 'authenticated' },
      }
      window.localStorage.setItem(key, JSON.stringify(session))
    },
    { key: AUTH_STORAGE_KEY, ownerId },
  )
}
