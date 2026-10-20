import { lazy, Suspense } from 'preact/compat'
import Router from 'preact-router'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { NotFound } from './pages/NotFound'
import { Privacy } from './pages/Privacy'

const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })))
const ShopPage = lazy(() => import('./pages/ShopPage').then((m) => ({ default: m.ShopPage })))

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
