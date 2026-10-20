import { DEFAULT_SHOP_SETTINGS } from './presets'
import type { Shop } from './types'

/** The slug that routes to the client-only demo shop — see src/pages/ShopPage.tsx. No DB row exists for this. */
export const EXAMPLE_SLUG = 'example'

/** A fully client-side example shop so anyone can try the customer side without a seller signing up. */
export const EXAMPLE_SHOP: Shop = {
  ...DEFAULT_SHOP_SETTINGS,
  id: 'example-shop',
  owner_id: 'example-owner',
  slug: EXAMPLE_SLUG,
  name: 'Example Print Co.',
  tagline: 'A demo shop so you can see what your customers would see.',
  brand_color: '#0F766E',
  contact_note: 'This is a demo shop. Requests are not sent anywhere.',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
}
