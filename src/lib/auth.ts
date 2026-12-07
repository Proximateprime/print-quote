import type { Session } from '@supabase/supabase-js'
import { friendlyAuthErrorMessage } from './authError'
import { supabase } from './supabase'

export class AuthActionError extends Error {
  friendly: string
  constructor(message: string, friendly: string) {
    super(message)
    this.friendly = friendly
  }
}

function orThrow(error: { message: string } | null): void {
  if (error) throw new AuthActionError(error.message, friendlyAuthErrorMessage(error.message))
}

export async function sendMagicLink(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${location.origin}/dashboard` },
  })
  orThrow(error)
}

/**
 * Alongside the magic link, sellers can also sign up with a password (see src/pages/Login.tsx).
 * Returns 'signed_in' when Supabase signs the new seller in straight away (email confirmation
 * turned off in the project), or 'confirm_email' when a confirmation email was sent instead.
 */
export async function signUpWithPassword(email: string, password: string): Promise<SignUpOutcome> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${location.origin}/dashboard` },
  })
  orThrow(error)
  return signUpOutcome(data)
}

export type SignUpOutcome = 'signed_in' | 'confirm_email'

export function signUpOutcome(data: { session: unknown } | null | undefined): SignUpOutcome {
  return data?.session ? 'signed_in' : 'confirm_email'
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  orThrow(error)
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}

export async function getSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession()
  return data.session
}

export function onAuthStateChange(callback: (session: Session | null) => void) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session)
  })
  return () => data.subscription.unsubscribe()
}
