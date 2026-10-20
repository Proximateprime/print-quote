import { CubeMark, Wordmark } from '../components/Brand'
import type { RouteProps } from '../lib/routeProps'

const STEPS = [
  {
    title: 'Set your pricing',
    body: 'Enter your machine rate, materials and markup once — QuoteDrop turns that into a formula.',
  },
  {
    title: 'Share your link',
    body: `Drop your free ${typeof location !== 'undefined' ? location.host : 'quote'}/s/yourname link in your Instagram, TikTok or Etsy bio.`,
  },
  {
    title: 'Get priced requests',
    body: 'Customers upload an STL, see an instant price range, and send you a request to confirm.',
  },
]

export function Landing(_props: RouteProps) {
  return (
    <>
      <a class="skip-link" href="#main">
        Skip to content
      </a>
      <header class="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem 1.25rem' }}>
        <Wordmark />
        <a class="btn btn-secondary btn-sm" href="/login">
          Seller login
        </a>
      </header>

      <main id="main">
        <section class="container" style={{ padding: '2.5rem 1.25rem 3rem', textAlign: 'center' }}>
          <p class="pill pill-new" style={{ marginBottom: '1rem' }}>
            Free · no website needed
          </p>
          <h1>Your 3D-print quote link, ready in 2 minutes</h1>
          <p style={{ fontSize: '1.1rem', maxWidth: '620px', margin: '0 auto 1.75rem', color: 'var(--text-dim)' }}>
            Customers upload their STL, preview it in 3D, and get an instant estimated price —
            using <em>your</em> material costs and machine rate. You just confirm and print.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a class="btn btn-primary" href="/login">
              Create your quote page
            </a>
            <a class="btn btn-secondary" href="#how-it-works">
              See how it works
            </a>
          </div>
        </section>

        <section class="container" aria-hidden="true" style={{ paddingBottom: '2rem' }}>
          <MockPreview />
        </section>

        <section id="how-it-works" class="container" style={{ padding: '2.5rem 1.25rem' }}>
          <h2 style={{ textAlign: 'center' }}>How it works</h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1.25rem',
              marginTop: '1.5rem',
            }}
          >
            {STEPS.map((step, i) => (
              <div class="card card-pad" key={step.title}>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    background: 'var(--accent)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    marginBottom: '0.75rem',
                  }}
                >
                  {i + 1}
                </div>
                <h3>{step.title}</h3>
                <p style={{ color: 'var(--text-dim)', marginBottom: 0 }}>{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section class="container" style={{ padding: '1rem 1.25rem 3rem' }}>
          <div class="card card-pad" style={{ textAlign: 'center' }}>
            <h2>Built for makers selling on social, not a storefront</h2>
            <p style={{ color: 'var(--text-dim)', maxWidth: 640, margin: '0 auto 1.25rem' }}>
              No monthly fee, no plugin, no separate shop to maintain. If you sell prints through
              Instagram DMs, TikTok comments or Facebook Marketplace, QuoteDrop gives you one link
              that does the pricing math for you.
            </p>
            <a class="btn btn-primary" href="/login">
              Get your free link
            </a>
          </div>
        </section>
      </main>

      <footer class="container" style={{ padding: '1.5rem 1.25rem 2.5rem', color: 'var(--text-dim)', fontSize: '0.85rem', textAlign: 'center' }}>
        <p>
          QuoteDrop prices are automated estimates based on each seller's own settings. Final
          pricing is always confirmed by the seller before any payment is made.
        </p>
        <p style={{ marginBottom: 0 }}>© {new Date().getFullYear()} QuoteDrop</p>
      </footer>
    </>
  )
}

function MockPreview() {
  return (
    <div
      class="card"
      style={{
        maxWidth: 420,
        margin: '0 auto',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          background: 'linear-gradient(135deg, #eef2ff, #f7f8fa)',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div style={{ color: 'var(--accent)' }}>
          <CubeMark size={64} />
        </div>
        <div
          style={{
            width: '100%',
            height: 10,
            borderRadius: 99,
            background: 'var(--border)',
            overflow: 'hidden',
          }}
        >
          <div style={{ width: '70%', height: '100%', background: 'var(--accent)' }} />
        </div>
      </div>
      <div class="card-pad" style={{ textAlign: 'left' }}>
        <p class="hint" style={{ marginBottom: '0.35rem' }}>
          Estimated price
        </p>
        <p style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-h)', marginBottom: '0.25rem' }}>
          $18.50 – $21.75
        </p>
        <p class="hint" style={{ marginBottom: 0 }}>
          PETG · Black · Qty 1 · 2.4 h print
        </p>
      </div>
    </div>
  )
}
