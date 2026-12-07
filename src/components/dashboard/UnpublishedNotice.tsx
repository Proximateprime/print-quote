import type { Shop } from '../../lib/types'

/** Customers get "shop not found" while a page is hidden, so say so wherever the link is offered. */
export function UnpublishedNotice({ shop }: { shop: Shop }) {
  if (shop.is_published) return null
  return (
    <div class="banner banner-warning" role="status" style={{ textAlign: 'left' }}>
      Your quote page is hidden, so this link shows customers a "not found" page. Turn on
      "Published" in Settings and save to take requests.
    </div>
  )
}
