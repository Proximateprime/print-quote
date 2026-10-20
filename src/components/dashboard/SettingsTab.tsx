import { useRef, useState } from 'preact/hooks'
import { ApiError, updateShop, uploadLogo } from '../../lib/api'
import type { Shop, ShopInput } from '../../lib/types'
import { validateShopSettings } from '../../lib/validate'
import { MaterialsEditor } from './MaterialsEditor'
import { PricingFields } from './PricingFields'
import { ShippingEditor } from './ShippingEditor'

function toInput(shop: Shop): ShopInput {
  const { id: _id, owner_id: _owner, created_at: _created, updated_at: _updated, ...rest } = shop
  return rest
}

export function SettingsTab({ shop, onUpdated }: { shop: Shop; onUpdated: (shop: Shop) => void }) {
  const [draft, setDraft] = useState<ShopInput>(() => toInput(shop))
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [logoUploading, setLogoUploading] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)

  function patch(p: Partial<ShopInput>) {
    setSaved(false)
    setDraft((d) => ({ ...d, ...p }))
  }

  const errors = validateShopSettings(draft)

  async function handleLogoChange(file: File) {
    setLogoError(null)
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Logo must be 2 MB or smaller.')
      return
    }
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

  async function handleSave(e: Event) {
    e.preventDefault()
    if (Object.keys(errors).length > 0) {
      setSaveError('Please fix the highlighted settings before saving.')
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      const updated = await updateShop(shop.id, draft)
      onUpdated(updated)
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
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              class="visually-hidden"
              onChange={(e) => {
                const f = (e.target as HTMLInputElement).files?.[0]
                if (f) handleLogoChange(f)
              }}
            />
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
          <label for="s_contact">Contact note shown to customers</label>
          <textarea id="s_contact" maxLength={1000} value={draft.contact_note ?? ''} onInput={(e) => patch({ contact_note: (e.target as HTMLTextAreaElement).value || null })} />
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
          <input type="checkbox" checked={draft.is_published} onChange={(e) => patch({ is_published: (e.target as HTMLInputElement).checked })} />
          Published (visible to customers)
        </label>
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
        <h3 style={{ marginTop: 0 }}>Shipping / pickup</h3>
        <ShippingEditor options={draft.shipping_options} onChange={(shipping_options) => patch({ shipping_options })} />
      </div>

      {saveError && <div class="banner banner-error">{saveError}</div>}
      {saved && (
        <div class="banner banner-success" role="status">
          Saved!
        </div>
      )}

      <button type="submit" class="btn btn-primary" disabled={saving}>
        {saving ? 'Saving…' : 'Save settings'}
      </button>
    </form>
  )
}
