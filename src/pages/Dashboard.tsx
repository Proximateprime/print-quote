import { useEffect, useState } from 'preact/hooks'
import { route } from 'preact-router'
import { Inbox } from '../components/dashboard/Inbox'
import { Onboarding } from '../components/dashboard/Onboarding'
import { SettingsTab } from '../components/dashboard/SettingsTab'
import { ShareTab } from '../components/dashboard/ShareTab'
import { ConfigError } from '../components/ConfigError'
import { Wordmark } from '../components/Brand'
import { getSession, onAuthStateChange, signOut } from '../lib/auth'
import { getMyShop } from '../lib/api'
import type { RouteProps } from '../lib/routeProps'
import { isSupabaseConfigured } from '../lib/supabase'
import type { Shop } from '../lib/types'

type Tab = 'inbox' | 'settings' | 'share'

export function Dashboard(_props: RouteProps) {
  const [authState, setAuthState] = useState<'loading' | 'authed' | 'anon'>('loading')
  const [userId, setUserId] = useState<string | null>(null)
  const [shop, setShop] = useState<Shop | null>(null)
  const [shopState, setShopState] = useState<'loading' | 'none' | 'ready' | 'error'>('loading')
  const [tab, setTab] = useState<Tab>('inbox')

  useEffect(() => {
    if (!isSupabaseConfigured) return
    getSession().then((session) => {
      if (session) {
        setUserId(session.user.id)
        setAuthState('authed')
      } else {
        setAuthState('anon')
      }
    })
    const unsubscribe = onAuthStateChange((session) => {
      if (session) {
        setUserId(session.user.id)
        setAuthState('authed')
      } else {
        setAuthState('anon')
      }
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    if (authState === 'anon') route('/login', true)
  }, [authState])

  useEffect(() => {
    if (authState !== 'authed' || !userId) return
    setShopState('loading')
    getMyShop(userId)
      .then((s) => {
        if (s) {
          setShop(s)
          setShopState('ready')
        } else {
          setShopState('none')
        }
      })
      .catch(() => setShopState('error'))
  }, [authState, userId])

  if (!isSupabaseConfigured) return <ConfigError />

  if (authState === 'loading' || (authState === 'authed' && shopState === 'loading')) {
    return (
      <div class="container" style={{ padding: '3rem 1.25rem' }}>
        <div class="skeleton" style={{ height: 32, width: 220, marginBottom: '1rem' }} />
        <div class="skeleton" style={{ height: 200 }} />
      </div>
    )
  }

  if (authState !== 'authed') return null // redirecting to /login

  if (shopState === 'error') {
    return (
      <div class="container-narrow empty-state">
        <h1>Something went wrong</h1>
        <p>We couldn't load your shop. Please refresh the page.</p>
      </div>
    )
  }

  if (shopState === 'none' || !shop) {
    return <Onboarding onCreated={(s) => { setShop(s); setShopState('ready') }} />
  }

  return (
    <div>
      <header class="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem' }}>
        <a href="/" style={{ textDecoration: 'none' }}>
          <Wordmark />
        </a>
        <button type="button" class="btn btn-ghost btn-sm" onClick={() => signOut()}>
          Sign out
        </button>
      </header>

      <div class="container" style={{ paddingBottom: '3rem' }}>
        <h1 style={{ fontSize: '1.4rem' }}>{shop.name}</h1>

        <div role="tablist" aria-label="Dashboard sections" class="chip-row" style={{ marginBottom: '1.25rem' }}>
          <button type="button" class="chip" role="tab" aria-selected={tab === 'inbox'} onClick={() => setTab('inbox')}>
            Inbox
          </button>
          <button type="button" class="chip" role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')}>
            Shop settings
          </button>
          <button type="button" class="chip" role="tab" aria-selected={tab === 'share'} onClick={() => setTab('share')}>
            Share
          </button>
        </div>

        {tab === 'inbox' && <Inbox shop={shop} />}
        {tab === 'settings' && <SettingsTab shop={shop} onUpdated={setShop} />}
        {tab === 'share' && <ShareTab shop={shop} />}
      </div>
    </div>
  )
}
