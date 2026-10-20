import { Footer } from '../components/Footer'
import { Wordmark } from '../components/Brand'
import { privacyMeta, useDocumentMeta } from '../lib/meta'
import type { RouteProps } from '../lib/routeProps'

export function Privacy(_props: RouteProps) {
  useDocumentMeta(privacyMeta())
  return (
    <>
      <header class="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem' }}>
        <a href="/" style={{ textDecoration: 'none' }}>
          <Wordmark />
        </a>
        <a class="btn btn-secondary btn-sm" href="/login">
          Seller login
        </a>
      </header>

      <main class="container-narrow" style={{ padding: '1rem 1.25rem 3rem' }}>
        <h1>Privacy</h1>
        <p style={{ color: 'var(--text-dim)' }}>
          I built QuoteDrop myself and I run it. Here's what it stores, in plain words.
        </p>

        <h2>What's stored</h2>
        <ul style={{ color: 'var(--text-dim)' }}>
          <li>
            <strong>Shop settings</strong> — the seller's shop name, link, tagline, logo, brand color, gallery
            photos, materials and pricing settings.
          </li>
          <li>
            <strong>Quote requests</strong> — the customer's name, email, optional phone, the uploaded 3D file,
            chosen options, any notes, and the estimated price.
          </li>
          <li>
            <strong>A seller's account email</strong> — used only to sign in.
          </li>
          <li>
            <strong>Feedback messages</strong> — whatever you type in the "What else do you need?" form, plus
            an optional name and email.
          </li>
        </ul>

        <h2>Where it's stored</h2>
        <p style={{ color: 'var(--text-dim)' }}>
          The database and uploaded files live in Supabase, on its free-tier US-East region. The site itself
          is hosted on Netlify. Both are well-known infrastructure providers — nothing here runs on a
          personal server.
        </p>

        <h2>Who can see it</h2>
        <p style={{ color: 'var(--text-dim)' }}>
          A shop's quote requests are visible only to that shop's owner — never to other sellers, and never
          shown publicly. I (the app's owner) can access the database to run and fix the app, the same way
          any infrastructure provider's admin can. Feedback messages come only to me.
        </p>

        <h2>What's not done with it</h2>
        <p style={{ color: 'var(--text-dim)' }}>Nothing here is sold, and nothing is used for ads.</p>

        <h2>Deleting your data</h2>
        <p style={{ color: 'var(--text-dim)' }}>
          Use the "What else do you need?" form at the bottom of any page and say what to delete (a shop, an
          order, or a feedback message) and how to find it — include the email or shop link so I can locate
          it. Include an email if you want a reply.
        </p>
      </main>

      <Footer />
    </>
  )
}
