/**
 * Shown instead of crashing when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing.
 * Detailed setup instructions only ever render in dev builds; a production build (which should
 * never actually ship without these vars) shows a plain, non-technical message instead.
 */
export function ConfigError() {
  if (!import.meta.env.DEV) {
    return (
      <div class="container-narrow empty-state" style={{ paddingTop: '4rem' }}>
        <h1>This page is having trouble loading</h1>
        <p>Please try again in a minute.</p>
      </div>
    )
  }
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
