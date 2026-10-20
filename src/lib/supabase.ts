import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)
export const SUPABASE_URL = url ?? ''
export const SUPABASE_ANON_KEY = anonKey ?? ''

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(url as string, anonKey as string, {
      auth: {
        detectSessionInUrl: true,
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : // A client that is never used (UI shows a config-error screen instead) — keeps callers simple.
    (createClient('https://invalid.invalid', 'invalid-anon-key') as SupabaseClient)

export const MODELS_BUCKET = 'pq-models'
export const LOGOS_BUCKET = 'pq-logos'
export const GALLERY_BUCKET = 'pq-gallery'
