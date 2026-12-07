import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ApiError, GALLERY_MAX_IMAGES, updateShop, uploadGalleryImage, uploadLogo } from '../../lib/api'
import type { GalleryImage, Shop, ShopInput } from '../../lib/types'
import { describeShopErrors, validateShopSettings } from '../../lib/validate'
import { CustomerOptionsEditor } from './CustomerOptionsEditor'
import { FieldVisibilityEditor } from './FieldVisibilityEditor'
import { MaterialsEditor } from './MaterialsEditor'
import { PricingFields } from './PricingFields'
import { ShippingEditor } from './ShippingEditor'

function toInput(shop: Shop): ShopInput {
  const { id: _id, owner_id: _owner, created_at: _created, updated_at: _updated, ...rest } = shop
  return rest
}

export function SettingsTab({
  shop,
  onUpdated,
  onDirtyChange,
}: {
  shop: Shop
  onUpdated: (shop: Shop) => void
  onDirtyChange?: (dirty: boolean) => void
}) {
  const [draft, setDraft] = useState<ShopInput>(() => toInput(shop))
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [logoUploading, setLogoUploading] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [galleryUploading, setGalleryUploading] = useState(false)
  const [galleryError, setGalleryError] = useState<string | null>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  function patch(p: Partial<ShopInput>) {
    setSaved(false)
    setDraft((d) => ({ ...d, ...p }))
  }

  const errors = validateShopSettings(draft)
  const [showErrors, setShowErrors] = useState(false)
  const errorList = useMemo(() => describeShopErrors(errors, draft), [errors, draft])
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(toInput(shop)), [draft, shop])

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  // An uploaded logo or photo isn't on the live page until Save, so warn before leaving with changes.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function handleLogoChange(file: File) {
    setLogoError(null)
    setLogoUploading(true)
    try {
      const url = await uploadLogo(file, shop.owner_id)
      patch({ logo_url: url })
    } catch (err) {
      setLogoError(err instanceof ApiError ? err.friendly : 'Could not upload logo.')
    } finally {
      setLogoUploading(false)
    }
  }

  async function handleGalleryAdd(file: File) {
    setGalleryError(null)
    if (draft.gallery.length >= GALLERY_MAX_IMAGES) {
      setGalleryError(`You can have up to ${GALLERY_MAX_IMAGES} photos.`)
      return
    }
    setGalleryUploading(true)
    try {
      const url = await uploadGalleryImage(file, shop.id)
      patch({ gallery: [...draft.gallery, { url, caption: '' }] })
    } catch (err) {
      setGalleryError(err instanceof ApiError ? err.friendly : 'Could not upload this photo.')
    } finally {
      setGalleryUploading(false)
    }
  }

  function updateGalleryCaption(i: number, caption: string) {
    patch({ gallery: draft.gallery.map((g, idx) => (idx === i ? { ...g, caption } : g)) })
  }

  function removeGalleryImage(i: number) {
    patch({ gallery: draft.gallery.filter((_, idx) => idx !== i) })
  }

  async function handleSave(e: Event) {
    e.preventDefault()
    if (Object.keys(errors).length > 0) {
      setShowErrors(true)
      setSaveError(null)
      return
    }
    setShowErrors(false)
    setSaving(true)
    setSaveError(null)
    try {
      const updated = await updateShop(shop.id, draft)
      onUpdated(updated)
      setDraft(toInput(updated))
      setSaved(true)
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.friendly : 'Could not save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSave} noValidate>
      <div class="card card-pad" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>Shop details</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
          {draft.logo_url ? (
            <img src={draft.logo_url} alt="" width={64} height={64} style={{ borderRadius: 12, objectFit: 'cover', border: '1px solid var(--border)' }} />
          ) : (
            <div style={{ width: 64, height: 64, borderRadius: 12, background: 'var(--accent-bg)' }} />
          )}
          <div>
            <button type="button" class="btn btn-secondary btn-sm" disabled={logoUploading} onClick={() => logoInputRef.current?.click()}>
              {logoUploading ? 'Uploading…' : 'Change logo'}
            </button>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              class="visually-hidden"
              onChange={(e) => {
                const f = (e.target as HTMLInputElement).files?.[0]
                if (f) handleLogoChange(f)
                ;(e.target as HTMLInputElement).value = ''
              }}
            />
            <p class="hint" style={{ marginBottom: 0 }}>PNG, JPG or WEBP, up to 1 MB.</p>
            {logoError && <p class="error">{logoError}</p>}
          </div>
        </div>

        <div class="field">
          <label for="s_name">Shop name</label>
          <input id="s_name" type="text" value={draft.name} onInput={(e) => patch({ name: (e.target as HTMLInputElement).value })} aria-invalid={Boolean(errors.name)} />
          {errors.name && <span class="error">{errors.name}</span>}
        </div>

        <div class="field">
          <label for="s_slug">Link (/s/...)</label>
          <input id="s_slug" type="text" value={draft.slug} onInput={(e) => patch({ slug: (e.target as HTMLInputElement).value.toLowerCase() })} aria-invalid={Boolean(errors.slug)} />
          {draft.slug !== shop.slug && <span class="hint" style={{ color: 'var(--warning)' }}>Changing this will break any links you've already shared.</span>}
          {errors.slug && <span class="error">{errors.slug}</span>}
        </div>

        <div class="field">
          <label for="s_tagline">Tagline</label>
          <input id="s_tagline" type="text" maxLength={160} value={draft.tagline ?? ''} onInput={(e) => patch({ tagline: (e.target as HTMLInputElement).value || null })} />
        </div>

        <div class="field">
          <label for="s_brand_color">Brand color</label>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="color"
              aria-label="Brand color picker"
              value={/^#[0-9a-fA-F]{6}$/.test(draft.brand_color) ? draft.brand_color : '#e8590c'}
              style={{ width: 44, height: 38, padding: 0 }}
              onInput={(e) => patch({ brand_color: (e.target as HTMLInputElement).value })}
            />
            <input
              id="s_brand_color"
              type="text"
              style={{ maxWidth: 140 }}
              value={draft.brand_color}
              onInput={(e) => patch({ brand_color: (e.target as HTMLInputElement).value })}
              aria-invalid={Boolean(errors.brand_color)}
            />
          </div>
          <span class="hint">Used for your buttons, price box and header on your quote page.</span>
          {errors.brand_color && <span class="error">{errors.brand_color}</span>}
        </div>

        <div class="field">
          <label for="s_contact">Contact note shown to customers</label>
          <textarea id="s_contact" maxLength={1000} value={draft.contact_note ?? ''} onInput={(e) => patch({ contact_note: (e.target as HTMLTextAreaElement).value || null })} />
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
          <input type="checkbox" checked={draft.is_published} onChange={(e) => patch({ is_published: (e.target as HTMLInputElement).checked })} />
          Published (visible to customers)
        </label>
      </div>

      <div class="card card-pad" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>Gallery</h3>
        <p class="hint">Show up to {GALLERY_MAX_IMAGES} photos of finished pieces on your quote page.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '0.75rem', marginBottom: '0.75rem' }}>
          {draft.gallery.map((g: GalleryImage, i) => (
            <div key={g.url} class="card" style={{ padding: '0.5rem' }}>
              <img src={g.url} alt="" width={120} height={90} style={{ width: '100%', height: 90, objectFit: 'cover', borderRadius: 8 }} />
              <input
                type="text"
                placeholder="Caption (optional)"
                value={g.caption ?? ''}
                maxLength={160}
                style={{ marginTop: '0.4rem', fontSize: '0.8rem' }}
                onInput={(e) => updateGalleryCaption(i, (e.target as HTMLInputElement).value)}
              />
              <button type="button" class="btn btn-danger btn-sm" style={{ marginTop: '0.4rem', width: '100%' }} onClick={() => removeGalleryImage(i)}>
                Remove
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          disabled={galleryUploading || draft.gallery.length >= GALLERY_MAX_IMAGES}
          onClick={() => galleryInputRef.current?.click()}
        >
          {galleryUploading ? 'Uploading…' : '+ Add photo'}
        </button>
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          class="visually-hidden"
          onChange={(e) => {
            const f = (e.target as HTMLInputElement).files?.[0]
            if (f) handleGalleryAdd(f)
            ;(e.target as HTMLInputElement).value = ''
          }}
        />
        <p class="hint" style={{ marginTop: '0.4rem' }}>PNG, JPG or WEBP, up to 2 MB each.</p>
        {galleryError && <p class="error">{galleryError}</p>}
      </div>

      <div class="card card-pad" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>Materials</h3>
        <MaterialsEditor materials={draft.materials} onChange={(materials) => patch({ materials })} />
      </div>

      <div class="card card-pad" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>Pricing</h3>
        <PricingFields value={draft} onChange={patch} />
      </div>

      <div class="card card-pad" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>Customer options</h3>
        <CustomerOptionsEditor value={draft} onChange={patch} />
      </div>

      <div class="card card-pad" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>Shipping / pickup</h3>
        <ShippingEditor options={draft.shipping_options} onChange={(shipping_options) => patch({ shipping_options })} />
      </div>

      <div class="card card-pad" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>What customers see</h3>
        <FieldVisibilityEditor value={draft.field_visibility} onChange={(field_visibility) => patch({ field_visibility })} />
      </div>

      {showErrors && errorList.length > 0 && (
        <div class="banner banner-error" role="alert">
          <p style={{ margin: '0 0 0.4rem' }}>Fix these before saving:</p>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {errorList.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      {saveError && <div class="banner banner-error" role="alert">{saveError}</div>}

      <div class="save-bar">
        <span class="hint" role="status" style={{ margin: 0 }}>
          {saved && !dirty ? 'Saved. Your quote page is up to date.' : dirty ? 'You have unsaved changes.' : 'No changes yet.'}
        </span>
        <button type="submit" class="btn btn-primary" disabled={saving || !dirty}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </form>
  )
}
