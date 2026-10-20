import type { ShippingOption } from '../../lib/types'

let nextId = 1
function newShippingId() {
  return `ship-${Date.now()}-${nextId++}`
}

export function ShippingEditor({
  options,
  onChange,
}: {
  options: ShippingOption[]
  onChange: (o: ShippingOption[]) => void
}) {
  function update(i: number, patch: Partial<ShippingOption>) {
    onChange(options.map((o, idx) => (idx === i ? { ...o, ...patch } : o)))
  }
  function remove(i: number) {
    onChange(options.filter((_, idx) => idx !== i))
  }
  function add() {
    onChange([...options, { id: newShippingId(), label: 'New option', price: 0 }])
  }

  return (
    <div>
      {options.length === 0 && <p class="hint">Add at least one option (e.g. "Local pickup" at $0).</p>}
      {options.map((o, i) => (
        <div key={o.id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 2fr auto', gap: '0.5rem', alignItems: 'start', marginBottom: '0.5rem' }}>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Label</label>
            <input type="text" placeholder="Label" value={o.label} onInput={(e) => update(i, { label: (e.target as HTMLInputElement).value })} />
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Price</label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={o.price}
              onInput={(e) => update(i, { price: Number((e.target as HTMLInputElement).value) || 0 })}
            />
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Note</label>
            <input
              type="text"
              placeholder="Note (optional)"
              value={o.note ?? ''}
              onInput={(e) => update(i, { note: (e.target as HTMLInputElement).value || undefined })}
            />
          </div>
          <button type="button" class="btn btn-danger btn-sm" onClick={() => remove(i)} aria-label={`Remove ${o.label}`}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" class="btn btn-secondary btn-sm" onClick={add}>
        + Add shipping option
      </button>
    </div>
  )
}
