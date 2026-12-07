import { useState } from 'preact/hooks'
import { formatMoneyRange } from '../../lib/money'
import { priceByWeight, priceSample } from '../../lib/pricing'
import { SUPPORTED_CURRENCIES, type ShopInput } from '../../lib/types'
import { NumberField } from '../NumberField'

export function PricingFields({ value, onChange }: { value: ShopInput; onChange: (patch: Partial<ShopInput>) => void }) {
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const previewMaterial = value.materials.find((m) => m.enabled) ?? value.materials[0]

  function set(key: keyof ShopInput) {
    return (n: number) => onChange({ [key]: n } as Partial<ShopInput>)
  }

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
        <div class="field">
          <label for="currency">Currency</label>
          <select id="currency" value={value.currency} onChange={(e) => onChange({ currency: (e.target as HTMLSelectElement).value })}>
            {SUPPORTED_CURRENCIES.map((c) => (
              <option value={c} key={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <label for="machine_rate">Printer time, $ per hour</label>
          <NumberField id="machine_rate" min={0} step={0.1} value={value.machine_rate_per_hour} onValue={set('machine_rate_per_hour')} />
          <span class="hint">What an hour of printing costs you: power, wear, your time.</span>
        </div>
        <div class="field">
          <label for="infill">Default infill %</label>
          <NumberField id="infill" min={0} max={100} value={value.default_infill_pct} onValue={set('default_infill_pct')} />
        </div>
        <div class="field">
          <label for="setup_fee">Setup fee</label>
          <NumberField id="setup_fee" min={0} step={0.5} value={value.setup_fee} onValue={set('setup_fee')} />
        </div>
        <div class="field">
          <label for="labor">Handling per order</label>
          <NumberField id="labor" min={0} step={0.5} value={value.labor_per_order} onValue={set('labor_per_order')} />
        </div>
        <div class="field">
          <label for="markup">Markup %</label>
          <NumberField id="markup" min={0} step={1} value={value.markup_pct} onValue={set('markup_pct')} />
        </div>
        <div class="field">
          <label for="min_order">Minimum order</label>
          <NumberField id="min_order" min={0} step={0.5} value={value.min_order} onValue={set('min_order')} />
        </div>
        <div class="field">
          <label for="max_file_mb">Max file size (MB)</label>
          <NumberField id="max_file_mb" min={1} max={50} value={value.max_file_mb} onValue={set('max_file_mb')} />
        </div>
      </div>

      <button type="button" class="btn btn-ghost btn-sm" style={{ marginTop: '0.5rem' }} onClick={() => setAdvancedOpen((v) => !v)} aria-expanded={advancedOpen}>
        {advancedOpen ? 'Hide' : 'Show'} advanced settings
      </button>

      {advancedOpen && (
        <div style={{ marginTop: '0.75rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          <div class="field">
            <label for="flow">Average print speed (mm³/s)</label>
            <NumberField id="flow" min={0.1} step={0.5} value={value.volumetric_flow_mm3_s} onValue={set('volumetric_flow_mm3_s')} />
            <span class="hint">Most FDM printers average 8-12. Higher means shorter print-time estimates.</span>
          </div>
          <div class="field">
            <label for="wall_factor">Walls and top/bottom (extra %)</label>
            <NumberField id="wall_factor" value={Math.round(value.wall_factor * 100)} onValue={(n) => onChange({ wall_factor: n / 100 })} />
            <span class="hint">Share of the part that always prints solid regardless of infill — walls, top and bottom layers.</span>
          </div>
          <div class="field">
            <label for="spread">Show a range of ± %</label>
            <NumberField id="spread" min={0} max={100} step={1} value={value.range_spread_pct} onValue={set('range_spread_pct')} />
          </div>
          <div class="field">
            <label for="bed_x">Bed X (mm)</label>
            <NumberField id="bed_x" min={10} max={2000} value={value.bed_x_mm} onValue={set('bed_x_mm')} />
          </div>
          <div class="field">
            <label for="bed_y">Bed Y (mm)</label>
            <NumberField id="bed_y" min={10} max={2000} value={value.bed_y_mm} onValue={set('bed_y_mm')} />
          </div>
          <div class="field">
            <label for="bed_z">Bed Z (mm)</label>
            <NumberField id="bed_z" min={10} max={2000} value={value.bed_z_mm} onValue={set('bed_z_mm')} />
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
      <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-h)' }}>
        {Number.isFinite(range.low) && Number.isFinite(range.high) ? formatMoneyRange(range.low, range.high, currency) : 'Fill in the settings above'}
      </div>
    </div>
  )
}
