import { useState } from 'preact/hooks'
import type { Material, MaterialColor } from '../../lib/types'

let nextId = 1
function newMaterialId() {
  return `mat-${Date.now()}-${nextId++}`
}

export function MaterialsEditor({ materials, onChange }: { materials: Material[]; onChange: (m: Material[]) => void }) {
  function update(i: number, patch: Partial<Material>) {
    onChange(materials.map((m, idx) => (idx === i ? { ...m, ...patch } : m)))
  }
  function remove(i: number) {
    onChange(materials.filter((_, idx) => idx !== i))
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= materials.length) return
    const next = materials.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  function add() {
    onChange([
      ...materials,
      {
        id: newMaterialId(),
        name: '',
        type: 'PLA',
        pricePerKg: 20,
        densityGCm3: 1.24,
        speedMultiplier: 1,
        colors: [{ name: 'Black', hex: '#0b0b0e' }],
        enabled: true,
      },
    ])
  }

  return (
    <div>
      {materials.length === 0 && <p class="hint">No materials yet — add at least one so customers can order.</p>}
      {materials.map((m, i) => (
        <MaterialRow
          key={m.id}
          material={m}
          onChange={(patch) => update(i, patch)}
          onRemove={() => remove(i)}
          onMoveUp={i > 0 ? () => move(i, -1) : undefined}
          onMoveDown={i < materials.length - 1 ? () => move(i, 1) : undefined}
        />
      ))}
      <button type="button" class="btn btn-secondary btn-sm" onClick={add}>
        + Add material
      </button>
    </div>
  )
}

function MaterialRow({
  material,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
}: {
  material: Material
  onChange: (patch: Partial<Material>) => void
  onRemove: () => void
  onMoveUp?: () => void
  onMoveDown?: () => void
}) {
  const [colorInput, setColorInput] = useState('')
  const [colorHexInput, setColorHexInput] = useState('')

  function addColor() {
    const name = colorInput.trim()
    if (!name || material.colors.some((c) => c.name === name)) return
    const hex = colorHexInput.trim()
    const color: MaterialColor = hex ? { name, hex } : { name }
    onChange({ colors: [...material.colors, color] })
    setColorInput('')
    setColorHexInput('')
  }
  function removeColor(name: string) {
    onChange({ colors: material.colors.filter((c) => c.name !== name) })
  }

  return (
    <fieldset style={{ opacity: material.enabled ? 1 : 0.6 }}>
      <legend>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}>
          <input type="checkbox" checked={material.enabled} onChange={(e) => onChange({ enabled: (e.target as HTMLInputElement).checked })} />
          {material.name || 'New material'}
        </label>
      </legend>
      <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '0.5rem' }}>
        <button type="button" class="btn btn-ghost btn-sm" disabled={!onMoveUp} onClick={onMoveUp} aria-label={`Move ${material.name || 'material'} up`}>
          ↑
        </button>
        <button type="button" class="btn btn-ghost btn-sm" disabled={!onMoveDown} onClick={onMoveDown} aria-label={`Move ${material.name || 'material'} down`}>
          ↓
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem' }}>
        <div class="field" style={{ marginBottom: 0 }}>
          <label>Name</label>
          <input type="text" placeholder="e.g. Silk PLA Gold" value={material.name} onInput={(e) => onChange({ name: (e.target as HTMLInputElement).value })} />
        </div>
        <div class="field" style={{ marginBottom: 0 }}>
          <label>Type</label>
          <input
            type="text"
            placeholder="PLA, PETG, TPU…"
            value={material.type}
            onInput={(e) => onChange({ type: (e.target as HTMLInputElement).value })}
          />
        </div>
        <div class="field" style={{ marginBottom: 0 }}>
          <label>$ / kg</label>
          <input
            type="number"
            min={1}
            max={1000}
            step={0.5}
            value={material.pricePerKg}
            onInput={(e) => onChange({ pricePerKg: Number((e.target as HTMLInputElement).value) || 0 })}
          />
        </div>
        <div class="field" style={{ marginBottom: 0 }}>
          <label>Density g/cm³</label>
          <input
            type="number"
            min={0.5}
            max={3.0}
            step={0.01}
            value={material.densityGCm3}
            onInput={(e) => onChange({ densityGCm3: Number((e.target as HTMLInputElement).value) || 0 })}
          />
        </div>
        <div class="field" style={{ marginBottom: 0 }}>
          <label>Prints slower/faster than PLA (x)</label>
          <input
            type="number"
            min={0.05}
            step={0.05}
            value={material.speedMultiplier}
            onInput={(e) => onChange({ speedMultiplier: Number((e.target as HTMLInputElement).value) || 0 })}
          />
        </div>
      </div>

      <div class="field" style={{ marginTop: '0.75rem' }}>
        <label>Colors</label>
        <div class="chip-row" style={{ marginBottom: '0.5rem' }}>
          {material.colors.map((c) => (
            <span class="chip" key={c.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              {c.hex && (
                <span
                  aria-hidden="true"
                  style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', background: c.hex, border: '1px solid var(--border-strong)' }}
                />
              )}
              {c.name}{' '}
              <button
                type="button"
                aria-label={`Remove color ${c.name}`}
                onClick={() => removeColor(c.name)}
                style={{ background: 'none', border: 'none', marginLeft: '0.25rem', cursor: 'pointer' }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="Add color"
            value={colorInput}
            style={{ maxWidth: 160 }}
            onInput={(e) => setColorInput((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addColor()
              }
            }}
          />
          <input
            type="color"
            aria-label="Swatch color (optional)"
            value={colorHexInput || '#808080'}
            style={{ width: 44, padding: 0 }}
            onInput={(e) => setColorHexInput((e.target as HTMLInputElement).value)}
          />
          <button type="button" class="btn btn-secondary btn-sm" onClick={addColor}>
            Add
          </button>
        </div>
      </div>

      <button type="button" class="btn btn-danger btn-sm" onClick={onRemove}>
        Remove material
      </button>
    </fieldset>
  )
}
