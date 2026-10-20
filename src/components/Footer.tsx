import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { FeedbackForm } from './FeedbackForm'

export function Footer({ poweredBy = false, children }: { poweredBy?: boolean; children?: ComponentChildren }) {
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  return (
    <footer class="container" style={{ padding: '1.5rem 1.25rem 2.5rem', color: 'var(--text-dim)', fontSize: '0.85rem', textAlign: 'center' }}>
      {poweredBy && (
        <p>
          Quote page powered by <a href="/">QuoteDrop</a>.
        </p>
      )}
      {children}
      <nav aria-label="Footer" style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
        <button type="button" class="link-btn" onClick={() => setFeedbackOpen(true)}>
          What else do you need?
        </button>
        <a href="/privacy">Privacy</a>
      </nav>
      {feedbackOpen && <FeedbackForm onClose={() => setFeedbackOpen(false)} />}
    </footer>
  )
}
