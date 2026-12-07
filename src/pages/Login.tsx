import { useEffect, useRef, useState } from 'preact/hooks'
import { route } from 'preact-router'
import { Wordmark } from '../components/Brand'
import { ConfigError } from '../components/ConfigError'
import { Footer } from '../components/Footer'
import { AuthActionError, getSession, sendMagicLink, signInWithPassword, signUpWithPassword } from '../lib/auth'
import { friendlyHashErrorMessage, parseAuthHashError } from '../lib/authError'
import { loginMeta, useDocumentMeta } from '../lib/meta'
import type { RouteProps } from '../lib/routeProps'
import { isSupabaseConfigured } from '../lib/supabase'

const RESEND_COOLDOWN_S = 60

/** Never show raw Supabase text: it reads like 'AuthApiError: Email rate limit exceeded'. */
function authErrorText(err: unknown, fallback: string): string {
  if (err instanceof AuthActionError) return err.friendly
  return fallback
}
type Tab = 'magic' | 'password'
type Status = 'idle' | 'sending' | 'sent' | 'error'

export function Login(_props: RouteProps) {
  useDocumentMeta(loginMeta())
  const [tab, setTab] = useState<Tab>('magic')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [linkExpiredNotice, setLinkExpiredNotice] = useState<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    getSession().then((session) => {
      if (session) route('/dashboard', true)
    })
  }, [])

  // A bad/expired magic link redirects here (or to /dashboard, which forwards it on) with either
  // a #error=...&error_description=... hash or an ?authError= query param — never silently fail.
  useEffect(() => {
    const hashError = parseAuthHashError(location.hash)
    const queryNotice = new URLSearchParams(location.search).get('authError')
    if (hashError) {
      setLinkExpiredNotice(friendlyHashErrorMessage(hashError))
      history.replaceState(null, '', location.pathname)
    } else if (queryNotice) {
      setLinkExpiredNotice(queryNotice)
      history.replaceState(null, '', location.pathname)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  if (!isSupabaseConfigured) return <ConfigError />

  function startCooldown() {
    setCooldown(RESEND_COOLDOWN_S)
    timerRef.current = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1) {
          if (timerRef.current) clearInterval(timerRef.current)
          return 0
        }
        return c - 1
      })
    }, 1000)
  }

  function switchTab(next: Tab) {
    setTab(next)
    setStatus('idle')
    setErrorMessage('')
  }

  async function handleMagicLink(e: Event) {
    e.preventDefault()
    if (status === 'sending' || cooldown > 0) return
    setStatus('sending')
    setErrorMessage('')
    try {
      await sendMagicLink(email.trim())
      setStatus('sent')
      startCooldown()
    } catch (err) {
      setStatus('error')
      setErrorMessage(authErrorText(err, 'Could not send the sign-in link.'))
    }
  }

  async function handleSignIn(e: Event) {
    e.preventDefault()
    if (status === 'sending') return
    setStatus('sending')
    setErrorMessage('')
    try {
      await signInWithPassword(email.trim(), password)
      route('/dashboard', true)
    } catch (err) {
      setStatus('error')
      setErrorMessage(authErrorText(err, 'Could not sign in.'))
    }
  }

  async function handleSignUp(e: Event) {
    e.preventDefault()
    if (status === 'sending') return
    setStatus('sending')
    setErrorMessage('')
    try {
      const outcome = await signUpWithPassword(email.trim(), password)
      if (outcome === 'signed_in') {
        route('/dashboard', true)
        return
      }
      setStatus('sent')
    } catch (err) {
      setStatus('error')
      setErrorMessage(authErrorText(err, 'Could not create your account.'))
    }
  }

  return (
    <>
    <div class="container-narrow" style={{ padding: '3rem 1.25rem' }}>
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <a href="/" style={{ textDecoration: 'none' }}>
          <Wordmark />
        </a>
      </div>

      <div class="card card-pad">
        <h1 style={{ fontSize: '1.5rem' }}>Sign in or create your seller account</h1>

        {linkExpiredNotice && (
          <div class="banner banner-warning" role="alert">
            {linkExpiredNotice}
          </div>
        )}

        <div role="tablist" aria-label="Sign-in method" class="chip-row" style={{ marginBottom: '1.25rem' }}>
          <button type="button" class="chip" role="tab" aria-selected={tab === 'magic'} onClick={() => switchTab('magic')}>
            Magic link
          </button>
          <button type="button" class="chip" role="tab" aria-selected={tab === 'password'} onClick={() => switchTab('password')}>
            Email &amp; password
          </button>
        </div>

        {tab === 'magic' ? (
          status === 'sent' ? (
            <div role="status" aria-live="polite">
              <div class="banner banner-success">Check your email. The link works once and expires in an hour.</div>
              <p class="hint">
                Sent to <strong>{email}</strong>. It can take a minute to arrive — check spam too.
              </p>
              <button type="button" class="btn btn-secondary btn-block" disabled={cooldown > 0} onClick={handleMagicLink}>
                {cooldown > 0 ? `Resend link (${cooldown}s)` : 'Resend link'}
              </button>
              <button type="button" class="btn btn-ghost btn-block" style={{ marginTop: '0.5rem' }} onClick={() => switchTab('magic')}>
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={handleMagicLink} noValidate>
              <p style={{ color: 'var(--text-dim)' }}>New or returning, you'll get a sign-in link by email. Open it in this same browser.</p>
              <div class="field">
                <label for="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  autocomplete="email"
                  required
                  value={email}
                  onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
                  aria-invalid={status === 'error'}
                  aria-describedby={status === 'error' ? 'login-error' : undefined}
                />
              </div>
              {status === 'error' && (
                <div id="login-error" class="banner banner-error" role="alert">
                  {errorMessage}
                </div>
              )}
              <button type="submit" class="btn btn-primary btn-block" disabled={status === 'sending' || !email}>
                {status === 'sending' ? <span class="spinner" aria-hidden="true" /> : null}
                {status === 'sending' ? 'Sending…' : 'Send sign-in link'}
              </button>
            </form>
          )
        ) : status === 'sent' ? (
          <div role="status" aria-live="polite">
            <div class="banner banner-success">Check your inbox for the confirmation email. It can take a few minutes.</div>
            <p class="hint">
              Sent to <strong>{email}</strong>. Once you've confirmed, come back and sign in with your password.
            </p>
            <button type="button" class="btn btn-secondary btn-block" onClick={() => switchTab('password')}>
              Back to sign in
            </button>
          </div>
        ) : (
          <form noValidate>
            <div class="field">
              <label for="pw_email">Email</label>
              <input
                id="pw_email"
                type="email"
                autocomplete="email"
                required
                value={email}
                onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
                aria-invalid={status === 'error'}
              />
            </div>
            <div class="field">
              <label for="pw_password">Password</label>
              <input
                id="pw_password"
                type="password"
                autocomplete="current-password"
                required
                value={password}
                onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
                aria-invalid={status === 'error'}
                aria-describedby={status === 'error' ? 'pw-error' : undefined}
              />
            </div>
            {status === 'error' && (
              <div id="pw-error" class="banner banner-error" role="alert">
                {errorMessage}
              </div>
            )}
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="submit" class="btn btn-primary btn-block" disabled={status === 'sending' || !email || !password} onClick={handleSignIn}>
                {status === 'sending' ? <span class="spinner" aria-hidden="true" /> : null}
                Sign in
              </button>
              <button type="button" class="btn btn-secondary btn-block" disabled={status === 'sending' || !email || !password} onClick={handleSignUp}>
                Create account
              </button>
            </div>
          </form>
        )}
      </div>
      <p class="hint" style={{ textAlign: 'center', marginTop: '1.5rem' }}>
        Looking for a shop's quote page? Ask the seller for their link — it looks like{' '}
        <code>/s/their-shop-name</code>.
      </p>
    </div>
    <Footer />
    </>
  )
}
