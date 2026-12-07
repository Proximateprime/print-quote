import { useEffect, useState } from 'preact/hooks'
import { ApiError } from '../lib/api'
import { submitFeedback, validateFeedback, type FeedbackErrors } from '../lib/feedback'

export function FeedbackForm({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [errors, setErrors] = useState<FeedbackErrors>({})
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [sendError, setSendError] = useState<string | null>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function handleSubmit(e: Event) {
    e.preventDefault()
    const validation = validateFeedback({ message, email, name })
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    // Honeypot tripped: pretend to succeed without writing anything.
    if (honeypot.trim().length > 0) {
      setStatus('sent')
      return
    }

    setStatus('sending')
    try {
      await submitFeedback({ message, email: email || null, name: name || null, page: location.pathname })
      setStatus('sent')
    } catch (err) {
      setStatus('error')
      setSendError(err instanceof ApiError ? err.friendly : null)
    }
  }

  return (
    <div
      role="presentation"
      style={{ position: 'fixed', inset: 0, background: 'rgba(20,33,61,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60, padding: '1rem' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div role="dialog" aria-modal="true" aria-label="What else do you need?" class="card card-pad" style={{ width: '100%', maxWidth: 480 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.3rem' }}>What else do you need?</h2>
          <button type="button" class="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {status === 'sent' ? (
          <div role="status" aria-live="polite">
            <div class="banner banner-success">Thanks. I read every one of these.</div>
            <button type="button" class="btn btn-secondary btn-block" onClick={onClose}>
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <div class="field">
              <label for="fb_message">What do you need</label>
              <textarea
                id="fb_message"
                required
                maxLength={2000}
                rows={4}
                value={message}
                onInput={(e) => setMessage((e.target as HTMLTextAreaElement).value)}
                aria-invalid={Boolean(errors.message)}
                aria-describedby={errors.message ? 'fb-message-err' : undefined}
              />
              {errors.message && (
                <span id="fb-message-err" class="error">
                  {errors.message}
                </span>
              )}
            </div>
            <div class="field">
              <label for="fb_email">Email (if you want a reply)</label>
              <input
                id="fb_email"
                type="email"
                value={email}
                onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
                aria-invalid={Boolean(errors.email)}
              />
              {errors.email && <span class="error">{errors.email}</span>}
            </div>
            <div class="field">
              <label for="fb_name">Name (optional)</label>
              <input id="fb_name" type="text" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            </div>

            {/* Honeypot — hidden from sighted users and screen readers; left blank by humans */}
            <div class="visually-hidden" aria-hidden="true">
              <label for="fb_website">Leave this field blank</label>
              <input
                id="fb_website"
                type="text"
                tabIndex={-1}
                autocomplete="off"
                value={honeypot}
                onInput={(e) => setHoneypot((e.target as HTMLInputElement).value)}
              />
            </div>

            {status === 'error' && (
              <div class="banner banner-error" role="alert">
                {sendError ?? "That didn't send. Try again in a minute."}
              </div>
            )}

            <button type="submit" class="btn btn-primary btn-block" disabled={status === 'sending'}>
              {status === 'sending' ? <span class="spinner" aria-hidden="true" /> : null}
              {status === 'sending' ? 'Sending…' : 'Send'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
