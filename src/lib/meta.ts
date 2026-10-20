import { useEffect } from 'preact/hooks'

/** Per-route <title>/meta description/theme-color — see src/lib/meta.test.ts for the exact copy. */
export interface PageMeta {
  title: string
  description: string
  themeColor?: string
}

export const DEFAULT_THEME_COLOR = '#E8590C'
export const PRODUCTION_URL = 'https://print-quote.netlify.app'
export const OG_IMAGE_PATH = `${PRODUCTION_URL}/og-image.png`

export function landingMeta(): PageMeta {
  return {
    title: 'QuoteDrop · Instant quote page for 3D print sellers',
    description:
      'Give customers one link to upload a file, pick options and see a price. Set up your own 3D-print quote page free.',
  }
}

export function loginMeta(): PageMeta {
  return { title: 'Sign in · QuoteDrop', description: 'Sign in to your QuoteDrop seller dashboard.' }
}

export function dashboardMeta(): PageMeta {
  return { title: 'Dashboard · QuoteDrop', description: 'Manage your shop settings and quote requests.' }
}

export function privacyMeta(): PageMeta {
  return { title: 'Privacy · QuoteDrop', description: 'What QuoteDrop stores, where, and who can see it.' }
}

export function shopMeta(shop: { name: string; tagline: string | null; brand_color: string } | null): PageMeta {
  if (!shop) return notFoundMeta(true)
  return {
    title: `${shop.name} · Get a 3D print quote`,
    description: shop.tagline ?? `Upload your file and get a quote from ${shop.name}.`,
    themeColor: shop.brand_color,
  }
}

export function notFoundMeta(isShopRoute: boolean): PageMeta {
  return {
    title: 'Page not found · QuoteDrop',
    description: isShopRoute
      ? "This quote link doesn't exist, or the shop hasn't published it yet."
      : "That page doesn't exist.",
  }
}

function upsertMetaTag(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

/** Applies a PageMeta to the live document — title, meta description, og:*, theme-color. */
export function applyDocumentMeta(meta: PageMeta): void {
  if (typeof document === 'undefined') return
  document.title = meta.title
  upsertMetaTag('meta[name="description"]', { name: 'description' }, meta.description)
  upsertMetaTag('meta[property="og:title"]', { property: 'og:title' }, meta.title)
  upsertMetaTag('meta[property="og:description"]', { property: 'og:description' }, meta.description)
  upsertMetaTag('meta[property="og:image"]', { property: 'og:image' }, OG_IMAGE_PATH)
  upsertMetaTag('meta[name="theme-color"]', { name: 'theme-color' }, meta.themeColor ?? DEFAULT_THEME_COLOR)
}

/** Preact hook: applies the given PageMeta on mount/change, and restores the default theme-color on unmount. */
export function useDocumentMeta(meta: PageMeta): void {
  useEffect(() => {
    applyDocumentMeta(meta)
    return () => {
      if (meta.themeColor) upsertMetaTag('meta[name="theme-color"]', { name: 'theme-color' }, DEFAULT_THEME_COLOR)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.title, meta.description, meta.themeColor])
}
