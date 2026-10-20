/** Slug validation mirroring the pq_shops.slug check constraint in supabase/migrations/0001_print_quote.sql. */

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/

// Must match the reserved word list in the slug CHECK constraint exactly.
export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'dashboard', 'login', 'logout', 'signup', 'auth',
  's', 'shop', 'shops', 'settings', 'new', 'www', 'help', 'about', 'pricing', 'terms', 'privacy',
])

export interface SlugValidation {
  valid: boolean
  error?: string
}

export function validateSlug(slug: string): SlugValidation {
  if (!slug) return { valid: false, error: 'Slug is required.' }
  if (slug.length < 3) return { valid: false, error: 'Slug must be at least 3 characters.' }
  if (slug.length > 40) return { valid: false, error: 'Slug must be at most 40 characters.' }
  if (!SLUG_PATTERN.test(slug)) {
    return {
      valid: false,
      error: 'Use lowercase letters, numbers and hyphens only; must start and end with a letter or number.',
    }
  }
  if (RESERVED_SLUGS.has(slug)) {
    return { valid: false, error: 'That name is reserved, please choose another.' }
  }
  return { valid: true }
}

/** Turn an arbitrary shop name into a best-effort slug suggestion (caller should still validate). */
export function suggestSlug(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  let candidate = base.length >= 3 ? base : ''
  if (!candidate) {
    candidate = (base + '-prints').slice(0, 40).replace(/-+$/g, '') || 'my-shop'
  }
  if (RESERVED_SLUGS.has(candidate)) {
    candidate = `${candidate}-shop`.slice(0, 40)
  }
  return candidate
}
