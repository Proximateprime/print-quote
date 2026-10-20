import type { FieldVisibility, PriceDisplay } from '../../lib/types'

const TOGGLES: Array<{ key: keyof Omit<FieldVisibility, 'priceDisplay'>; label: string }> = [
  { key: 'material', label: 'Material' },
  { key: 'color', label: 'Color' },
  { key: 'infill', label: 'Infill' },
  { key: 'layerHeight', label: 'Layer height' },
  { key: 'quantity', label: 'Quantity' },
  { key: 'turnaround', label: 'Turnaround' },
  { key: 'shipping', label: 'Shipping' },
  { key: 'neededBy', label: 'Needed-by date' },
  { key: 'phone', label: 'Phone number' },
  { key: 'notes', label: 'Notes' },
  { key: 'modelStats', label: 'Model stats (weight/print time)' },
]

const PRICE_DISPLAYS: Array<{ value: PriceDisplay; label: string }> = [
  { value: 'range', label: 'A price range (e.g. $18–$22)' },
  { value: 'single', label: 'A single estimated price' },
  { value: 'hidden', label: 'No price — "Request a quote"' },
]

export function FieldVisibilityEditor({
  value,
  onChange,
}: {
  value: FieldVisibility
  onChange: (v: FieldVisibility) => void
}) {
  function toggle(key: keyof Omit<FieldVisibility, 'priceDisplay'>) {
    onChange({ ...value, [key]: !value[key] })
  }

  return (
    <div>
      <p class="hint">Turn off anything you don't need. Hidden options still use your shop default.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.5rem', marginBottom: '1rem' }}>
        {TOGGLES.map((t) => (
          <label key={t.key} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <input type="checkbox" checked={value[t.key]} onChange={() => toggle(t.key)} />
            {t.label}
          </label>
        ))}
      </div>

      <div class="field">
        <label>Show customers</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {PRICE_DISPLAYS.map((p) => (
            <label key={p.value} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 400 }}>
              <input
                type="radio"
                name="price_display"
                checked={value.priceDisplay === p.value}
                onChange={() => onChange({ ...value, priceDisplay: p.value })}
              />
              {p.label}
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}
