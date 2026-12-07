import { useEffect, useMemo, useState } from 'preact/hooks'
import { Footer } from '../Footer'
import { ApiError, createShop, isSlugAvailable } from '../../lib/api'
import { DEFAULT_SHOP_SETTINGS } from '../../lib/presets'
import { suggestSlug, validateSlug } from '../../lib/slug'
import type { Shop, ShopInput } from '../../lib/types'
import { describeShopErrors, validateShopSettings } from '../../lib/validate'
import { MaterialsEditor } from './MaterialsEditor'
import { PricingFields } from './PricingFields'
import { ShippingEditor } from './ShippingEditor'

const STEPS = ['Your shop', 'Materials', 'Pricing', 'Shipping', 'Review & publish']

type SlugStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid'

export function Onboarding({ onCreated }: { onCreated: (shop: Shop) => void }) {
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<ShopInput>({ ...DEFAULT_SHOP_SETTINGS })
  const [slugEdited, setSlugEdited] = useState(false)
  const [slugStatus, setSlugStatus] = useState<SlugStatus>('idle')
  const [publishing, setPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  function patch(p: Partial<ShopInput>) {
    setDraft((d) => ({ ...d, ...p }))
  }

  function handleNameInput(name: string) {
    patch({ name })
    if (!slugEdited) patch({ slug: suggestSlug(name) })
  }

  useEffect(() => {
    const slugResult = validateSlug(draft.slug)
    if (!slugResult.valid) {
      setSlugStatus('invalid')
      return
    }
    setSlugStatus('checking')
    // A slower answer for an older slug must not overwrite the answer for the current one.
    let cancelled = false
    const timeout = setTimeout(() => {
      isSlugAvailable(draft.slug)
        .then((available) => {
          if (!cancelled) setSlugStatus(available ? 'available' : 'taken')
        })
        .catch(() => {
          if (!cancelled) setSlugStatus('idle')
        })
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timeout)
    }
  }, [draft.slug])

  const errors = useMemo(() => validateShopSettings(draft), [draft])
  const errorList = useMemo(() => describeShopErrors(errors, draft), [errors, draft])
  const canLeaveStep0 = draft.name.trim().length > 0 && slugStatus === 'available'

  async function handlePublish() {
    if (Object.keys(errors).length > 0) {
      setPublishError('Fix the settings listed above before publishing.')
      return
    }
    setPublishing(true)
    setPublishError(null)
    try {
      const shop = await createShop({ ...draft, is_published: true })
      onCreated(shop)
    } catch (err) {
      setPublishError(err instanceof ApiError ? err.friendly : 'Could not create your shop. Check your connection and try again.')
    } finally {
      setPublishing(false)
    }
  }

  return (
    <>
    <div class="container-narrow" style={{ padding: '2rem 1.25rem' }}>
      <h1 style={{ fontSize: '1.6rem' }}>Set up your quote page</h1>
      <ol style={{ display: 'flex', gap: '0.5rem', listStyle: 'none', padding: 0, marginBottom: '1.5rem', flexWrap: 'wrap' }} aria-label="Setup steps">
        {STEPS.map((s, i) => (
          <li
            key={s}
            class="pill"
            style={{
              background: i === step ? 'var(--accent)' : i < step ? 'var(--success-bg)' : 'var(--border)',
              color: i === step ? '#fff' : i < step ? 'var(--success)' : 'var(--text-dim)',
            }}
          >
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      <div class="card card-pad">
        {step === 0 && (
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Your shop</h2>
            <div class="field">
              <label for="shop_name">Shop name</label>
              <input id="shop_name" type="text" value={draft.name} onInput={(e) => handleNameInput((e.target as HTMLInputElement).value)} />
            </div>
            <div class="field">
              <label for="shop_slug">Your link</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span class="hint">/s/</span>
                <input
                  id="shop_slug"
                  type="text"
                  value={draft.slug}
                  onInput={(e) => {
                    setSlugEdited(true)
                    patch({ slug: (e.target as HTMLInputElement).value.toLowerCase() })
                  }}
                />
              </div>
              <SlugStatusHint status={slugStatus} />
            </div>
            <div class="field">
              <label for="tagline">Tagline (optional)</label>
              <input id="tagline" type="text" maxLength={160} value={draft.tagline ?? ''} onInput={(e) => patch({ tagline: (e.target as HTMLInputElement).value || null })} />
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Materials you print</h2>
            <p class="hint">Common materials are filled in below. Adjust prices or add your own.</p>
            <MaterialsEditor materials={draft.materials} onChange={(materials) => patch({ materials })} />
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Your pricing formula</h2>
            <PricingFields value={draft} onChange={patch} />
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Shipping &amp; contact</h2>
            <ShippingEditor options={draft.shipping_options} onChange={(shipping_options) => patch({ shipping_options })} />
            <div class="field" style={{ marginTop: '1rem' }}>
              <label for="contact_note">Note shown to customers (optional)</label>
              <textarea id="contact_note" maxLength={1000} value={draft.contact_note ?? ''} onInput={(e) => patch({ contact_note: (e.target as HTMLTextAreaElement).value || null })} />
            </div>
          </div>
        )}

        {step === 4 && (
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Review &amp; publish</h2>
            <ul style={{ paddingLeft: '1.2rem', color: 'var(--text-dim)' }}>
              <li>
                Shop: <strong>{draft.name}</strong> at <code>/s/{draft.slug}</code>
              </li>
              <li>{draft.materials.filter((m) => m.enabled).length} materials enabled</li>
              <li>{draft.shipping_options.length} shipping option(s)</li>
              <li>
                Markup {draft.markup_pct}%, minimum order {draft.min_order}
              </li>
            </ul>
            {Object.keys(errors).length > 0 && (
              <div class="banner banner-warning" role="alert">
                <p style={{ margin: '0 0 0.4rem' }}>Fix these before publishing (use Back to reach them):</p>
                <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                  {errorList.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            {publishError && <div class="banner banner-error">{publishError}</div>}
            <button type="button" class="btn btn-primary btn-block" disabled={publishing} onClick={handlePublish}>
              {publishing ? <span class="spinner" aria-hidden="true" /> : null}
              {publishing ? 'Publishing…' : 'Publish my shop'}
            </button>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.5rem' }}>
          <button type="button" class="btn btn-secondary" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
            Back
          </button>
          {step < STEPS.length - 1 && (
            <button
              type="button"
              class="btn btn-primary"
              disabled={step === 0 && !canLeaveStep0}
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            >
              Next
            </button>
          )}
        </div>
      </div>
    </div>
    <Footer />
    </>
  )
}

function SlugStatusHint({ status }: { status: SlugStatus }) {
  if (status === 'checking') return <span class="hint">Checking availability…</span>
  if (status === 'available') return <span class="hint" style={{ color: 'var(--success)' }}>Available.</span>
  if (status === 'taken') return <span class="error">That link is already taken.</span>
  if (status === 'invalid') return <span class="error">Use lowercase letters, numbers and hyphens (3–40 characters).</span>
  return null
}
