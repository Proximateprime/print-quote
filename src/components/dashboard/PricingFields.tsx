import { useState } from 'preact/hooks'
import { formatMoneyRange } from '../../lib/money'
import { priceByWeight, priceSample } from '../../lib/pricing'
import type { ShopInput } from '../../lib/types'

export function PricingFields({ value, onChange }: { value: ShopInput; onChange: (patch: Partial<ShopInput>) => void }) {
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const previewMaterial = value.materials.find((m) => m.enabled) ?? value.materials[0]

  function num(key: keyof ShopInput) {
    return (e: Event) => onChange({ [key]: Number((e.target as HTMLInputElement).value) || 0 } as Partial<ShopInput>)
  }
  function int(key: keyof ShopInput) {
    return (e: Event) => onChange({ [key]: Math.round(Number((e.target as HTMLInputElement).value) || 0) } as Partial<ShopInput>)
  }

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
        <div class="field">
          <label for="currency">Currency</label>
          <input id="currency" type="text" maxLength={3} value={value.currency} onInput={(e) => onChange({ currency: (e.target as HTMLInputElement).value.toUpperCase() })} />
        </div>
        <div class="field">
          <label for="machine_rate">Machine $/hour</label>
          <input id="machine_rate" type="number" min={0} step={0.1} value={value.machine_rate_per_hour} onInput={num('machine_rate_per_hour')} />
        </div>
        <div class="field">
          <label for="flow">Volumetric flow (mm³/s)</label>
          <input id="flow" type="number" min={0.1} step={0.5} value={value.volumetric_flow_mm3_s} onInput={num('volumetric_flow_mm3_s')} />
          <span class="hint">Bambu P1S PLA ~15–21 mm³/s max; realistic average incl. travel ~8–12.</span>
        </div>
        <div class="field">
          <label for="infill">Default infill %</label>
          <input id="infill" type="number" min={0} max={100} value={value.default_infill_pct} onInput={int('default_infill_pct')} />
        </div>
        <div class="field">
          <label for="setup_fee">Setup fee</label>
          <input id="setup_fee" type="number" min={0} step={0.5} value={value.setup_fee} onInput={num('setup_fee')} />
        </div>
        <div class="field">
          <label for="labor">Labor per order</label>
          <input id="labor" type="number" min={0} step={0.5} value={value.labor_per_order} onInput={num('labor_per_order')} />
        </div>
        <div class="field">
          <label for="markup">Markup %</label>
          <input id="markup" type="number" min={0} step={1} value={value.markup_pct} onInput={num('markup_pct')} />
        </div>
        <div class="field">
          <label for="min_order">Minimum order</label>
          <input id="min_order" type="number" min={0} step={0.5} value={value.min_order} onInput={num('min_order')} />
        </div>
        <div class="field">
          <label for="spread">Price range spread %</label>
          <input id="spread" type="number" min={0} max={100} step={1} value={value.range_spread_pct} onInput={num('range_spread_pct')} />
        </div>
        <div class="field">
          <label for="max_file_mb">Max file size (MB)</label>
          <input id="max_file_mb" type="number" min={1} max={50} value={value.max_file_mb} onInput={int('max_file_mb')} />
        </div>
      </div>

      <button type="button" class="btn btn-ghost btn-sm" style={{ marginTop: '0.5rem' }} onClick={() => setAdvancedOpen((v) => !v)} aria-expanded={advancedOpen}>
        {advancedOpen ? 'Hide' : 'Show'} advanced settings
      </button>

      {advancedOpen && (
        <div style={{ marginTop: '0.75rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          <div class="field">
            <label for="wall_factor">Wall / shell factor</label>
            <input id="wall_factor" type="number" min={0} max={1} step={0.05} value={value.wall_factor} onInput={num('wall_factor')} />
            <span class="hint">
              Share of the part that always prints solid (walls, top/bottom) regardless of infill — 0 = pure
              infill model, 1 = always fully solid. 0.25 is a reasonable default for typical wall counts.
            </span>
          </div>
          <div class="field">
            <label for="bed_x">Bed X (mm)</label>
            <input id="bed_x" type="number" min={10} max={2000} value={value.bed_x_mm} onInput={int('bed_x_mm')} />
          </div>
          <div class="field">
            <label for="bed_y">Bed Y (mm)</label>
            <input id="bed_y" type="number" min={10} max={2000} value={value.bed_y_mm} onInput={int('bed_y_mm')} />
          </div>
          <div class="field">
            <label for="bed_z">Bed Z (mm)</label>
            <input id="bed_z" type="number" min={10} max={2000} value={value.bed_z_mm} onInput={int('bed_z_mm')} />
          </div>
        </div>
      )}

      {previewMaterial && (
        <div class="card card-pad" style={{ marginTop: '1rem', background: 'var(--bg)' }}>
          <h3 style={{ marginTop: 0, fontSize: '1rem' }}>Live price preview</h3>
          <p class="hint">Using {previewMaterial.name} at these settings:</p>
          <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
            <PreviewLine
              label="20mm calibration cube"
              range={priceSample(8000, previewMaterial, value)}
              currency={value.currency}
            />
            <PreviewLine label="50g part" range={priceByWeight(50, previewMaterial, value)} currency={value.currency} />
          </div>
        </div>
      )}
    </div>
  )
}

function PreviewLine({ label, range, currency }: { label: string; range: { low: number; high: number }; currency: string }) {
  return (
    <div>
      <div class="hint">{label}</div>
      <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-h)' }}>{formatMoneyRange(range.low, range.high, currency)}</div>
    </div>
  )
}
