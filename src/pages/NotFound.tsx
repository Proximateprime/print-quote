import { Footer } from '../components/Footer'
import { notFoundMeta, useDocumentMeta } from '../lib/meta'
import type { RouteProps } from '../lib/routeProps'

interface NotFoundProps extends RouteProps {
  /** True when this 404 is for an unknown/unpublished /s/:slug, which gets shop-specific copy. */
  isShopRoute?: boolean
}

export function NotFound({ isShopRoute = false }: NotFoundProps) {
  useDocumentMeta(notFoundMeta(isShopRoute))
  return (
    <>
      <div class="container-narrow empty-state" style={{ paddingTop: '5rem' }}>
        <h1>Page not found</h1>
        <p>
          {isShopRoute
            ? "This quote link doesn't exist, or the shop hasn't published it yet."
            : "That page doesn't exist."}
        </p>
        <a class="btn btn-primary" href="/">
          Go to QuoteDrop home
        </a>
      </div>
      <Footer />
    </>
  )
}
