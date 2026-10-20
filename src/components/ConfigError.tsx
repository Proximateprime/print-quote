/** Shown instead of crashing when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing. */
export function ConfigError() {
  return (
    <div class="container-narrow" style={{ padding: '4rem 1.25rem', textAlign: 'center' }}>
      <h1>Configuration needed</h1>
      <p>
        This app is missing its Supabase connection settings (<code>VITE_SUPABASE_URL</code> and{' '}
        <code>VITE_SUPABASE_ANON_KEY</code>). Set these as environment variables and rebuild.
      </p>
      <p class="hint">
        Locally, run <code>npm run build:local</code> / <code>npm run preview:local</code>, or export the
        variables before <code>npm run dev</code>. See README.md for details.
      </p>
    </div>
  )
}
