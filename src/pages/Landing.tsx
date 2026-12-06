import { DropletMark, Wordmark } from '../components/Brand'
import { Footer } from '../components/Footer'
import { landingMeta, useDocumentMeta } from '../lib/meta'
import type { RouteProps } from '../lib/routeProps'

const STEPS = [
  {
    title: 'Enter your costs',
    body: 'Filament price per kg, what an hour of printer time costs you, your setup fee and markup.',
  },
  {
    title: 'Share your link',
    body: 'Put print-quote.netlify.app/s/your-shop in your bio, on your Etsy page or on a card at markets.',
  },
  {
    title: 'Review and reply',
    body: 'Requests show up in your inbox with the model, options and estimate. Confirm the final price with the customer.',
  },
]

const FAQ = [
  { q: 'Do I need a website?', a: 'No. Your quote page is the website for custom jobs.' },
  { q: 'How accurate is the price?', a: "It's an estimate from the model's volume and your settings, shown as a range. You always confirm the final price." },
  { q: 'What does it cost?', a: 'Free while in early access.' },
  { q: 'Do customers need an account?', a: 'No. They just need an email address.' },
]

export function Landing(_props: RouteProps) {
  useDocumentMeta(landingMeta())
  return (
    <>
      <a class="skip-link" href="#main">
        Skip to content
      </a>
      <header class="container landing-top" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem 1.25rem' }}>
        <Wordmark />
        <a class="btn btn-secondary btn-sm" href="/login">
          Seller login
        </a>
      </header>

      <main id="main">
        <section class="container hero-band" style={{ padding: '2.5rem 1.25rem 3rem' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)',
              gap: '2.5rem',
              alignItems: 'center',
            }}
            class="hero-grid"
          >
            <div>
              <h1>Stop pricing prints in your DMs.</h1>
              <p style={{ fontSize: '1.1rem', margin: '0 0 1rem', color: 'var(--text-dim)' }}>
                Give customers one link. They upload an STL or 3MF, pick a material, and see a price
                based on your filament, machine time and markup. You get the request with the file
                attached.
              </p>
              <p style={{ fontSize: '1rem', margin: '0 0 1.75rem', color: 'var(--text-dim)' }}>
                I built this after seeing makers ask for a whole website just to take custom orders.
                You don't need one built from scratch — this link does that job.
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <a class="btn btn-primary" href="/login">
                  Set up my quote page
                </a>
                <a class="btn btn-secondary" href="/s/example">
                  Try the example shop
                </a>
              </div>
            </div>
            <ExamplePreview />
          </div>
        </section>

        <section id="how-it-works" class="container steps-band" style={{ padding: '2.5rem 1.25rem' }}>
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
                    color: 'var(--accent-contrast)',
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
          <h2 style={{ textAlign: 'center' }}>Questions sellers ask</h2>
          <div style={{ display: 'grid', gap: '0.75rem', maxWidth: 680, margin: '1.5rem auto 0' }}>
            {FAQ.map((item) => (
              <div class="card card-pad" key={item.q}>
                <h3 style={{ marginBottom: '0.35rem' }}>{item.q}</h3>
                <p style={{ color: 'var(--text-dim)', marginBottom: 0 }}>{item.a}</p>
              </div>
            ))}
          </div>
          <div style={{ textAlign: 'center', marginTop: '2rem' }}>
            <a class="btn btn-primary" href="/login">
              Set up my quote page
            </a>
          </div>
        </section>
      </main>

      <Footer>
        <p>
          QuoteDrop prices are automated estimates based on each seller's own settings. The seller
          always confirms the final price before printing.
        </p>
      </Footer>
    </>
  )
}

function ExamplePreview() {
  return (
    <div class="card" style={{ overflow: 'hidden' }} aria-hidden="true">
      <div class="card-pad" style={{ borderBottom: '1px solid var(--border)' }}>
        <span class="pill pill-new">Example</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.6rem' }}>
          <DropletMark size={28} />
          <div>
            <div style={{ fontWeight: 700, color: 'var(--text-h)' }}>Example Print Co.</div>
            <div class="hint">See what your customers would see</div>
          </div>
        </div>
      </div>
      <div class="card-pad">
        <div class="example-file">
          <span class="example-file-icon" />
          <div>
            <div class="example-file-name">phone-stand.stl</div>
            <div class="hint">84 × 60 × 92 mm · sample file</div>
          </div>
        </div>
        <div class="example-label">Material</div>
        <div class="chip-row example-chips">
          <span class="chip" aria-pressed="true">PLA</span>
          <span class="chip">PETG</span>
          <span class="chip">TPU</span>
        </div>
        <div class="example-label">Color</div>
        <div class="example-swatches">
          <span class="example-swatch is-on" style={{ background: '#1f2937' }} />
          <span class="example-swatch" style={{ background: '#f8fafc' }} />
          <span class="example-swatch" style={{ background: '#9ca3af' }} />
          <span class="example-swatch" style={{ background: '#c2410c' }} />
          <span class="example-swatch" style={{ background: '#2563eb' }} />
        </div>
        <div class="price-box">
          <div class="hint">Estimated price</div>
          <div style={{ fontWeight: 700, color: 'var(--text-h)' }}>Worked out from your own costs</div>
          <div class="example-breakdown">Filament + machine time + your markup</div>
        </div>
        <a class="btn btn-primary btn-block" href="/s/example" style={{ marginTop: '0.9rem' }}>
          Try the example shop
        </a>
      </div>
    </div>
  )
}
