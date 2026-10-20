import type { RouteProps } from '../lib/routeProps'

export function NotFound(_props: RouteProps) {
  return (
    <div class="container-narrow empty-state" style={{ paddingTop: '5rem' }}>
      <h1>Page not found</h1>
      <p>This quote link doesn't exist, or the shop hasn't published it yet.</p>
      <a class="btn btn-primary" href="/">
        Go to QuoteDrop home
      </a>
    </div>
  )
}
