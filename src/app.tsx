import { lazy, Suspense } from 'preact/compat'
import Router from 'preact-router'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { NotFound } from './pages/NotFound'
import { Privacy } from './pages/Privacy'

/**
 * After a new deploy the old page's chunk files are gone, so a tab left open fails to load
 * the dashboard or a shop page and shows nothing. Reload once to pick up the new build.
 */
function loadChunk<T>(load: () => Promise<T>): Promise<T> {
  const KEY = 'pq-chunk-reload'
  return load().then(
    (m) => {
      sessionStorage.removeItem(KEY)
      return m
    },
    (err) => {
      if (!sessionStorage.getItem(KEY)) {
        sessionStorage.setItem(KEY, '1')
        location.reload()
        return new Promise<T>(() => {})
      }
      throw err
    },
  )
}

const Dashboard = lazy(() => loadChunk(() => import('./pages/Dashboard')).then((m) => ({ default: m.Dashboard })))
const ShopPage = lazy(() => loadChunk(() => import('./pages/ShopPage')).then((m) => ({ default: m.ShopPage })))

function PageLoading() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 1rem' }}>
      <span class="spinner" aria-hidden="true" />
      <span class="visually-hidden">Loading…</span>
    </div>
  )
}

export function App() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Router>
        <Landing path="/" />
        <Login path="/login" />
        <Dashboard path="/dashboard" />
        <Privacy path="/privacy" />
        <ShopPage path="/s/:slug" />
        <NotFound default />
      </Router>
    </Suspense>
  )
}
