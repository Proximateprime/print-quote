import { useEffect, useRef, useState } from 'preact/hooks'
import { route } from 'preact-router'
import { Wordmark } from '../components/Brand'
import { ConfigError } from '../components/ConfigError'
import { getSession, sendMagicLink } from '../lib/auth'
import type { RouteProps } from '../lib/routeProps'
import { isSupabaseConfigured } from '../lib/supabase'

const RESEND_COOLDOWN_S = 60

export function Login(_props: RouteProps) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    getSession().then((session) => {
      if (session) route('/dashboard', true)
    })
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

  async function handleSubmit(e: Event) {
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
      setErrorMessage(err instanceof Error ? err.message : 'Could not send the sign-in link.')
    }
  }

  return (
    <div class="container-narrow" style={{ padding: '3rem 1.25rem' }}>
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <a href="/" style={{ textDecoration: 'none' }}>
          <Wordmark />
        </a>
      </div>

      <div class="card card-pad">
        <h1 style={{ fontSize: '1.5rem' }}>Sign in to your dashboard</h1>
        <p style={{ color: 'var(--text-dim)' }}>
          We'll email you a one-time sign-in link — no password needed.
        </p>

        {status === 'sent' ? (
          <div role="status" aria-live="polite">
            <div class="banner banner-success">Check your email for a sign-in link.</div>
            <p class="hint">
              Sent to <strong>{email}</strong>. It can take a minute to arrive — check spam too.
            </p>
            <button type="button" class="btn btn-secondary btn-block" disabled={cooldown > 0} onClick={handleSubmit}>
              {cooldown > 0 ? `Resend link (${cooldown}s)` : 'Resend link'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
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
        )}
      </div>
      <p class="hint" style={{ textAlign: 'center', marginTop: '1.5rem' }}>
        Looking for a shop's quote page? Ask the seller for their link — it looks like{' '}
        <code>/s/their-shop-name</code>.
      </p>
    </div>
  )
}
