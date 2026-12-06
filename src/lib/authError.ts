/** Parsing/translating Supabase Auth errors into plain, human sentences. */

export interface AuthHashError {
  code: string
  description: string
}

/**
 * Parses the #error=...&error_description=...(&error_code=...) hash Supabase appends to the
 * redirect URL when a magic-link/OAuth sign-in fails (e.g. an expired or already-used link).
 */
export function parseAuthHashError(hash: string): AuthHashError | null {
  if (!hash || hash.length < 2) return null
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(raw)
  const error = params.get('error_code') || params.get('error')
  if (!error) return null
  const description = (params.get('error_description') ?? error).replace(/\+/g, ' ')
  return { code: error, description }
}

/** Friendly message for a parsed hash error (expired/used link, denied access, etc). */
export function friendlyHashErrorMessage(hashError: AuthHashError): string {
  const d = `${hashError.code} ${hashError.description}`.toLowerCase()
  if (d.includes('expired') || d.includes('otp_expired') || d.includes('access_denied')) {
    return 'That sign-in link expired or was already used. Send a new one.'
  }
  return 'That sign-in link no longer works. Send a new one.'
}

/** Maps a raw Supabase Auth error message to a plain sentence. Never echoes the raw API text back. */
export function friendlyAuthErrorMessage(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('not authorized') || m.includes('error sending') || m.includes('unable to send')) {
    return "We couldn't send an email to that address right now. Try again later, or sign in with your password if you already have an account."
  }
  if (m.includes('email not confirmed')) {
    return 'Check your inbox for the confirmation email. It can take a few minutes.'
  }
  if (m.includes('invalid login credentials') || m.includes('invalid email or password')) {
    return "That email and password don't match. Check for typos, or create an account if you're new."
  }
  if (m.includes('already registered') || (m.includes('user') && (m.includes('exists') || m.includes('already')))) {
    return 'An account already exists for that email. Try signing in instead.'
  }
  if (m.includes('rate limit') || m.includes('too many requests') || m.includes('for security purposes')) {
    return 'Too many attempts. Please wait a minute and try again.'
  }
  if (m.includes('password') && (m.includes('character') || m.includes('short') || m.includes('weak'))) {
    return 'Password must be at least 6 characters.'
  }
  if (m.includes('valid email') || m.includes('invalid email')) {
    return 'Enter a valid email address.'
  }
  if (m.includes('network') || m.includes('fetch')) {
    return 'Network error. Check your connection and try again.'
  }
  return 'Something went wrong. Please try again.'
}

/**
 * A sign-in or confirmation link carries ?code=... (PKCE). Supabase can only finish it in the same
 * browser that asked for it, because that browser holds the code verifier. Opened anywhere else
 * (a phone's mail app, another browser), no session is created and the code just sits in the URL.
 * Returns a plain notice for that case, or null when there's no code in the URL.
 */
export function crossBrowserLinkNotice(search: string): string | null {
  const code = new URLSearchParams(search).get('code')
  if (!code) return null
  return 'That link opened in a different browser from the one you started in. If you just confirmed your email, sign in below with your password. Otherwise, send a new link from this browser.'
}
