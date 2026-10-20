import { useState } from 'preact/hooks'
import type { Material } from '../../lib/types'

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
  function add() {
    onChange([
      ...materials,
      {
        id: newMaterialId(),
        name: 'New material',
        type: 'PLA',
        pricePerKg: 20,
        densityGCm3: 1.24,
        speedMultiplier: 1,
        colors: ['Black'],
        enabled: true,
      },
    ])
  }

  return (
    <div>
      {materials.length === 0 && <p class="hint">No materials yet — add at least one so customers can order.</p>}
      {materials.map((m, i) => (
        <MaterialRow key={m.id} material={m} onChange={(patch) => update(i, patch)} onRemove={() => remove(i)} />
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
}: {
  material: Material
  onChange: (patch: Partial<Material>) => void
  onRemove: () => void
}) {
  const [colorInput, setColorInput] = useState('')

  function addColor() {
    const c = colorInput.trim()
    if (!c || material.colors.includes(c)) return
    onChange({ colors: [...material.colors, c] })
    setColorInput('')
  }
  function removeColor(c: string) {
    onChange({ colors: material.colors.filter((x) => x !== c) })
  }

  return (
    <fieldset style={{ opacity: material.enabled ? 1 : 0.6 }}>
      <legend>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}>
          <input type="checkbox" checked={material.enabled} onChange={(e) => onChange({ enabled: (e.target as HTMLInputElement).checked })} />
          {material.name || 'Material'}
        </label>
      </legend>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem' }}>
        <div class="field" style={{ marginBottom: 0 }}>
          <label>Name</label>
          <input type="text" value={material.name} onInput={(e) => onChange({ name: (e.target as HTMLInputElement).value })} />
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
            min={0}
            step={0.5}
            value={material.pricePerKg}
            onInput={(e) => onChange({ pricePerKg: Number((e.target as HTMLInputElement).value) || 0 })}
          />
        </div>
        <div class="field" style={{ marginBottom: 0 }}>
          <label>Density g/cm³</label>
          <input
            type="number"
            min={0.01}
            step={0.01}
            value={material.densityGCm3}
            onInput={(e) => onChange({ densityGCm3: Number((e.target as HTMLInputElement).value) || 0 })}
          />
        </div>
        <div class="field" style={{ marginBottom: 0 }}>
          <label>Speed multiplier</label>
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
        <label>Colours</label>
        <div class="chip-row" style={{ marginBottom: '0.5rem' }}>
          {material.colors.map((c) => (
            <span class="chip" key={c}>
              {c}{' '}
              <button
                type="button"
                aria-label={`Remove colour ${c}`}
                onClick={() => removeColor(c)}
                style={{ background: 'none', border: 'none', marginLeft: '0.25rem', cursor: 'pointer' }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            type="text"
            placeholder="Add colour"
            value={colorInput}
            onInput={(e) => setColorInput((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addColor()
              }
            }}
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
