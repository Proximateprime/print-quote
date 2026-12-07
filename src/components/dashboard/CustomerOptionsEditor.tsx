import type { LayerHeightChoice, ShopInput, TurnaroundOption } from '../../lib/types'
import { NumberField } from '../NumberField'

let nextId = 1
function newTurnaroundId() {
  return `turn-${Date.now()}-${nextId++}`
}

export function CustomerOptionsEditor({ value, onChange }: { value: ShopInput; onChange: (patch: Partial<ShopInput>) => void }) {
  return (
    <div>
      <div class="field">
        <label for="max_quantity">Max quantity per order</label>
        <NumberField
          id="max_quantity"
          integer
          min={1}
          max={1000}
          style={{ maxWidth: 160 }}
          value={value.max_quantity}
          onValue={(n) => onChange({ max_quantity: n })}
        />
      </div>

      <h4>Infill choices</h4>
      <p class="hint">The infill percentages customers can pick from.</p>
      <InfillChoices value={value} onChange={onChange} />

      <h4 style={{ marginTop: '1.25rem' }}>Layer height choices</h4>
      <p class="hint">Finer layers look smoother but take longer to print.</p>
      <LayerHeightChoices value={value} onChange={onChange} />

      <h4 style={{ marginTop: '1.25rem' }}>Turnaround options</h4>
      <p class="hint">Offer a rush option with a surcharge, as a flat fee or a percent of the order.</p>
      <TurnaroundOptions value={value} onChange={onChange} />
    </div>
  )
}

function InfillChoices({ value, onChange }: { value: ShopInput; onChange: (patch: Partial<ShopInput>) => void }) {
  function setAt(i: number, pct: number) {
    const next = value.infill_choices.slice()
    next[i] = pct
    onChange({ infill_choices: next })
  }
  function remove(i: number) {
    onChange({ infill_choices: value.infill_choices.filter((_, idx) => idx !== i) })
  }
  function add() {
    onChange({ infill_choices: [...value.infill_choices, 50] })
  }
  return (
    <div>
      <div class="chip-row" style={{ marginBottom: '0.5rem' }}>
        {value.infill_choices.map((pct, i) => (
          <span class="chip" key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <NumberField
              min={0}
              max={100}
              value={pct}
              style={{ width: 56, border: 'none', background: 'transparent', padding: 0 }}
              onValue={(n) => setAt(i, n)}
              aria-label={`Infill choice ${i + 1}`}
            />
            %
            <button type="button" aria-label={`Remove infill choice ${pct}%`} onClick={() => remove(i)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
              ×
            </button>
          </span>
        ))}
      </div>
      <button type="button" class="btn btn-secondary btn-sm" onClick={add}>
        + Add infill choice
      </button>
    </div>
  )
}

function LayerHeightChoices({ value, onChange }: { value: ShopInput; onChange: (patch: Partial<ShopInput>) => void }) {
  function update(i: number, patch: Partial<LayerHeightChoice>) {
    const next = value.layer_height_choices.map((lh, idx) => (idx === i ? { ...lh, ...patch } : lh))
    const shopPatch: Partial<ShopInput> = { layer_height_choices: next }
    // Editing the millimetres of the default row keeps it the default (it's matched by value).
    if (patch.mm !== undefined && isDefault(value.layer_height_choices[i]?.mm, value.default_layer_height_mm)) {
      shopPatch.default_layer_height_mm = patch.mm
    }
    onChange(shopPatch)
  }
  function remove(i: number) {
    const removedMm = value.layer_height_choices[i]?.mm
    const next = value.layer_height_choices.filter((_, idx) => idx !== i)
    const patch: Partial<ShopInput> = { layer_height_choices: next }
    if (removedMm === value.default_layer_height_mm && next.length > 0) patch.default_layer_height_mm = next[0].mm
    onChange(patch)
  }
  function add() {
    onChange({ layer_height_choices: [...value.layer_height_choices, { mm: 0.2, multiplier: 1, label: 'Standard (0.2 mm)' }] })
  }
  return (
    <div>
      {value.layer_height_choices.map((lh, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto auto', gap: '0.5rem', alignItems: 'end', marginBottom: '0.5rem' }}>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Label</label>
            <input type="text" placeholder="Label" value={lh.label ?? ''} onInput={(e) => update(i, { label: (e.target as HTMLInputElement).value })} />
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Millimeters</label>
            <NumberField aria-label="Millimeters"
              min={0.05}
              max={1}
              step={0.01}
              value={lh.mm}
              onValue={(n) => update(i, { mm: n })}
            />
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Time multiplier</label>
            <NumberField aria-label="Time multiplier"
              min={0.3}
              max={3}
              step={0.05}
              value={lh.multiplier}
              onValue={(n) => update(i, { multiplier: n })}
            />
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.85rem' }}>
            <input
              type="radio"
              name="default_layer_height"
              checked={isDefault(lh.mm, value.default_layer_height_mm)}
              onChange={() => onChange({ default_layer_height_mm: lh.mm })}
            />
            Default
          </label>
          <button type="button" class="btn btn-danger btn-sm" onClick={() => remove(i)} aria-label={`Remove layer height ${lh.mm}mm`}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" class="btn btn-secondary btn-sm" onClick={add}>
        + Add layer height
      </button>
    </div>
  )
}

function TurnaroundOptions({ value, onChange }: { value: ShopInput; onChange: (patch: Partial<ShopInput>) => void }) {
  function update(i: number, patch: Partial<TurnaroundOption>) {
    const next = value.turnaround_options.map((t, idx) => (idx === i ? { ...t, ...patch } : t))
    onChange({ turnaround_options: next })
  }
  function remove(i: number) {
    onChange({ turnaround_options: value.turnaround_options.filter((_, idx) => idx !== i) })
  }
  function add() {
    onChange({ turnaround_options: [...value.turnaround_options, { id: newTurnaroundId(), label: 'New option', surchargePct: 0, surchargeFlat: 0 }] })
  }
  return (
    <div>
      {value.turnaround_options.map((t, i) => (
        <div key={t.id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: '0.5rem', alignItems: 'start', marginBottom: '0.5rem' }}>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Label</label>
            <input type="text" placeholder="Label" value={t.label} onInput={(e) => update(i, { label: (e.target as HTMLInputElement).value })} />
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Surcharge %</label>
            <NumberField aria-label="Surcharge %"
              min={0}
              max={500}
              placeholder="+ %"
              value={t.surchargePct}
              onValue={(n) => update(i, { surchargePct: n })}
            />
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label class="visually-hidden">Flat surcharge</label>
            <NumberField aria-label="Flat surcharge"
              min={0}
              max={10000}
              step={0.5}
              placeholder="+ $"
              value={t.surchargeFlat}
              onValue={(n) => update(i, { surchargeFlat: n })}
            />
          </div>
          <button type="button" class="btn btn-danger btn-sm" onClick={() => remove(i)} aria-label={`Remove ${t.label}`}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" class="btn btn-secondary btn-sm" onClick={add}>
        + Add turnaround option
      </button>
    </div>
  )
}

function isDefault(mm: number | undefined, defaultMm: number): boolean {
  if (mm === undefined) return false
  if (Number.isNaN(mm) && Number.isNaN(defaultMm)) return true
  return Math.abs(mm - defaultMm) < 0.001
}
