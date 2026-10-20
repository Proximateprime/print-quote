import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ApiError, insertOrder, uploadModelFileWithProgress } from '../lib/api'
import { getShopBySlug } from '../lib/api'
import { formatMoneyRange, formatMoney } from '../lib/money'
import { INCHES_TO_MM, scalePositions } from '../lib/mesh/analyze'
import { parseModelFile } from '../lib/parseClient'
import { estimatePrice, effectiveVolumeMm3 } from '../lib/pricing'
import { INFILL_PRESETS } from '../lib/presets'
import type { RouteProps } from '../lib/routeProps'
import type { FieldErrors } from '../lib/validate'
import { sanitizeFileName, validateOrderForm } from '../lib/validate'
import type { BBoxMm, MeshStats, Shop } from '../lib/types'
import { isWebglSupported, Viewer } from '../viewer/Viewer'
import { NotFound } from './NotFound'
import { CubeMark } from '../components/Brand'

type Unit = 'mm' | 'in'

interface ShopPageProps extends RouteProps {
  slug?: string
}

export function ShopPage({ slug }: ShopPageProps) {
  const [shop, setShop] = useState<Shop | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading')

  useEffect(() => {
    let cancelled = false
    if (!slug) return
    setLoadState('loading')
    getShopBySlug(slug)
      .then((s) => {
        if (cancelled) return
        if (!s) setLoadState('not-found')
        else {
          setShop(s)
          setLoadState('ready')
        }
      })
      .catch(() => {
        if (!cancelled) setLoadState('error')
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  if (loadState === 'loading') {
    return (
      <div class="container-narrow" style={{ padding: '3rem 1.25rem' }}>
        <div class="skeleton" style={{ height: 220, marginBottom: '1rem' }} />
        <div class="skeleton" style={{ height: 24, width: '60%', marginBottom: '0.5rem' }} />
        <div class="skeleton" style={{ height: 16, width: '40%' }} />
      </div>
    )
  }
  if (loadState === 'not-found') return <NotFound />
  if (loadState === 'error' || !shop) {
    return (
      <div class="container-narrow empty-state" style={{ paddingTop: '4rem' }}>
        <h1>Something went wrong</h1>
        <p>We couldn't load this shop. Please refresh and try again.</p>
      </div>
    )
  }

  return <ShopQuoteForm shop={shop} />
}

function ShopQuoteForm({ shop }: { shop: Shop }) {
  const enabledMaterials = useMemo(() => shop.materials.filter((m) => m.enabled), [shop.materials])

  const viewerHostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Viewer | null>(null)
  const [webglOk] = useState(() => isWebglSupported())
  const [wireframe, setWireframe] = useState(false)

  const [file, setFile] = useState<File | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [parsing, setParsing] = useState(false);
  const [parseProgress, setParseProgress] = useState(0)
  const [parseError, setParseError] = useState<string | null>(null)
  const [rawPositions, setRawPositions] = useState<Float32Array | null>(null)
  const [rawStats, setRawStats] = useState<MeshStats | null>(null)
  const [unit, setUnit] = useState<Unit>('mm')

  const [materialId, setMaterialId] = useState(enabledMaterials[0]?.id ?? '')
  const [color, setColor] = useState(enabledMaterials[0]?.colors[0] ?? '')
  const infillOptions = useMemo(() => {
    const set = new Set<number>([...INFILL_PRESETS, shop.default_infill_pct])
    return Array.from(set).sort((a, b) => a - b)
  }, [shop.default_infill_pct])
  const [infillPct, setInfillPct] = useState(shop.default_infill_pct)
  const [quantity, setQuantity] = useState(1)
  const [shippingId, setShippingId] = useState(shop.shipping_options[0]?.id ?? '')

  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerNotes, setCustomerNotes] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [formErrors, setFormErrors] = useState<FieldErrors>({})

  const [submitting, setSubmitting] = useState(false)
  const [submitProgress, setSubmitProgress] = useState(0)
  const [submitStage, setSubmitStage] = useState<'upload' | 'save' | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<{ reference: string; total: [number, number] } | null>(null)

  const material = enabledMaterials.find((m) => m.id === materialId) ?? null

  // --- Viewer lifecycle ---
  useEffect(() => {
    if (!webglOk || !viewerHostRef.current) return
    const viewer = new Viewer(viewerHostRef.current, { x: shop.bed_x_mm, y: shop.bed_y_mm, z: shop.bed_z_mm })
    viewerRef.current = viewer
    return () => {
      viewer.dispose()
      viewerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglOk, shop.bed_x_mm, shop.bed_y_mm, shop.bed_z_mm])

  const displayPositions = useMemo(() => {
    if (!rawPositions) return null
    return unit === 'in' ? scalePositions(rawPositions, INCHES_TO_MM) : rawPositions
  }, [rawPositions, unit])

  const displayStats = useMemo<MeshStats | null>(() => {
    if (!rawStats) return null
    if (unit === 'mm') return rawStats
    const f = INCHES_TO_MM
    const scaleBBox = (b: BBoxMm): BBoxMm => ({ x: b.x * f, y: b.y * f, z: b.z * f })
    return {
      ...rawStats,
      volumeMm3: rawStats.volumeMm3 * f ** 3,
      volumeCm3: (rawStats.volumeMm3 * f ** 3) / 1000,
      surfaceAreaMm2: rawStats.surfaceAreaMm2 * f ** 2,
      bboxMm: scaleBBox(rawStats.bboxMm),
      minMm: scaleBBox(rawStats.minMm),
    }
  }, [rawStats, unit])

  useEffect(() => {
    if (viewerRef.current && displayPositions) {
      viewerRef.current.setMesh(displayPositions)
      viewerRef.current.setWireframe(wireframe)
    }
  }, [displayPositions, wireframe])

  const fitsBed =
    displayStats != null &&
    displayStats.bboxMm.x <= shop.bed_x_mm &&
    displayStats.bboxMm.y <= shop.bed_y_mm &&
    displayStats.bboxMm.z <= shop.bed_z_mm

  useEffect(() => {
    if (viewerRef.current && displayStats) viewerRef.current.setFitsInBed(fitsBed)
  }, [displayStats, fitsBed])

  const suggestInches = unit === 'mm' && rawStats != null && Math.max(rawStats.bboxMm.x, rawStats.bboxMm.y, rawStats.bboxMm.z) < 3

  const shippingOption = shop.shipping_options.find((s) => s.id === shippingId) ?? null

  const pricing = useMemo(() => {
    if (!displayStats || !material) return null
    const effVol = effectiveVolumeMm3(displayStats.volumeMm3, shop.wall_factor, infillPct)
    return estimatePrice({
      material,
      effectiveVolumeMm3: effVol,
      quantity,
      shippingPrice: shippingOption?.price ?? 0,
      machineRatePerHour: shop.machine_rate_per_hour,
      volumetricFlowMm3S: shop.volumetric_flow_mm3_s,
      setupFee: shop.setup_fee,
      laborPerOrder: shop.labor_per_order,
      markupPct: shop.markup_pct,
      minOrder: shop.min_order,
      rangeSpreadPct: shop.range_spread_pct,
    })
  }, [displayStats, material, infillPct, quantity, shippingOption, shop])

  async function handleFile(selected: File) {
    setParseError(null)
    setSubmitError(null)
    const ext = selected.name.toLowerCase().split('.').pop()
    if (ext !== 'stl' && ext !== '3mf') {
      setParseError('Please upload an STL or 3MF file.')
      return
    }
    const maxBytes = shop.max_file_mb * 1024 * 1024
    if (selected.size > maxBytes) {
      setParseError(`This file is too large. The max size for this shop is ${shop.max_file_mb} MB.`)
      return
    }
    if (selected.size === 0) {
      setParseError('This file appears to be empty.')
      return
    }
    setFile(selected)
    setParsing(true)
    setParseProgress(0)
    setRawPositions(null)
    setRawStats(null)
    try {
      const { positions, stats } = await parseModelFile(selected, setParseProgress)
      setRawPositions(positions)
      setRawStats(stats)
      setUnit('mm')
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Could not read this 3D file.')
      setFile(null)
    } finally {
      setParsing(false)
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragActive(false)
    const f = e.dataTransfer?.files?.[0]
    if (f) handleFile(f)
  }

  async function handleSubmit(e: Event) {
    e.preventDefault()
    if (!file || !rawPositions || !displayStats || !pricing || !material) return

    const errors = validateOrderForm(
      {
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone || null,
        material: material.name,
        color: color || null,
        quantity,
        infill_pct: infillPct,
        shipping_option: shippingOption?.label ?? null,
        customer_notes: customerNotes || null,
        file_name: file.name,
        file_size_bytes: file.size,
      },
      shop.max_file_mb,
    )
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    // Honeypot tripped: silently "succeed" without writing anything.
    if (honeypot.trim().length > 0) {
      setConfirmation({ reference: Math.random().toString(36).slice(2, 10), total: [pricing.low, pricing.high] })
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    const orderId = crypto.randomUUID()
    const safeFileName = sanitizeFileName(file.name)
    try {
      setSubmitStage('upload')
      const filePath = await uploadModelFileWithProgress(file, shop.id, orderId, safeFileName, setSubmitProgress)
      setSubmitStage('save')
      await insertOrder({
        id: orderId,
        shop_id: shop.id,
        customer_name: customerName.trim(),
        customer_email: customerEmail.trim(),
        customer_phone: customerPhone.trim() || null,
        material: material.name,
        color: color || null,
        quantity,
        infill_pct: infillPct,
        shipping_option: shippingOption?.label ?? null,
        customer_notes: customerNotes.trim() || null,
        file_path: filePath,
        file_name: safeFileName,
        file_size_bytes: file.size,
        volume_cm3: displayStats.volumeCm3,
        bbox_mm: displayStats.bboxMm,
        weight_g: pricing.weightGPerUnit,
        print_time_h: pricing.printTimeHPerUnit,
        est_price_low: pricing.low,
        est_price_high: pricing.high,
      })
      setConfirmation({ reference: orderId.slice(0, 8), total: [pricing.low, pricing.high] })
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.friendly : 'Something went wrong submitting your request. Please try again.')
    } finally {
      setSubmitting(false)
      setSubmitStage(null)
    }
  }

  if (confirmation) {
    return <ConfirmationScreen shop={shop} reference={confirmation.reference} total={confirmation.total} />
  }

  return (
    <div class="container" style={{ padding: '1.5rem 1.25rem 3rem' }}>
      <ShopHeader shop={shop} />

      <form onSubmit={handleSubmit} noValidate>
        <div class="shop-layout">
          <div>
            {webglOk ? (
              <div class="viewer-wrap">
                <div class="viewer-canvas-host" ref={viewerHostRef} />
                {file && (
                  <div class="viewer-toolbar">
                    <button type="button" onClick={() => setWireframe((w) => !w)} aria-pressed={wireframe}>
                      Wireframe
                    </button>
                    <button type="button" onClick={() => viewerRef.current?.resetView()}>
                      Reset view
                    </button>
                  </div>
                )}
                {!file && !parsing && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'column',
                      gap: '0.5rem',
                      color: 'var(--text-dim)',
                      pointerEvents: 'none',
                    }}
                  >
                    <CubeMark size={40} />
                    <span>Upload a model to preview it here</span>
                  </div>
                )}
              </div>
            ) : (
              <div class="banner banner-warning" role="alert">
                Your browser doesn't support 3D previews (WebGL). You can still upload your file and get a
                price estimate.
              </div>
            )}

            <div style={{ marginTop: '1rem' }}>
              <UploadDropzone
                dragActive={dragActive}
                parsing={parsing}
                parseProgress={parseProgress}
                fileName={file?.name ?? null}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragActive(true)
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={onDrop}
                onPick={(f) => handleFile(f)}
                maxFileMb={shop.max_file_mb}
              />
              {parseError && (
                <div class="banner banner-error" role="alert" style={{ marginTop: '0.75rem' }}>
                  {parseError}
                </div>
              )}
            </div>

            {displayStats && (
              <div class="card card-pad" style={{ marginTop: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h3 style={{ margin: 0 }}>Model details</h3>
                  <div role="group" aria-label="Units" class="chip-row">
                    <button type="button" class="chip" aria-pressed={unit === 'mm'} onClick={() => setUnit('mm')}>
                      mm
                    </button>
                    <button type="button" class="chip" aria-pressed={unit === 'in'} onClick={() => setUnit('in')}>
                      inches
                    </button>
                  </div>
                </div>

                {suggestInches && (
                  <div class="banner banner-info">
                    This model is tiny in millimeters — did you design it in inches?{' '}
                    <button type="button" class="btn btn-sm btn-secondary" onClick={() => setUnit('in')}>
                      Switch to inches
                    </button>
                  </div>
                )}

                <div class="stat-grid">
                  <div class="stat-box">
                    <div class="label">Volume</div>
                    <div class="value">{displayStats.volumeCm3.toFixed(2)} cm³</div>
                  </div>
                  <div class="stat-box">
                    <div class="label">Bounding box</div>
                    <div class="value">
                      {displayStats.bboxMm.x.toFixed(0)} × {displayStats.bboxMm.y.toFixed(0)} ×{' '}
                      {displayStats.bboxMm.z.toFixed(0)} mm
                    </div>
                  </div>
                  <div class="stat-box">
                    <div class="label">Est. weight</div>
                    <div class="value">
                      {pricing ? `${pricing.weightGPerUnit.toFixed(1)} g` : '—'}
                    </div>
                  </div>
                  <div class="stat-box">
                    <div class="label">Est. print time</div>
                    <div class="value">{pricing ? `${pricing.printTimeHPerUnit.toFixed(1)} h` : '—'}</div>
                  </div>
                </div>

                {!fitsBed && (
                  <div class="banner banner-warning" style={{ marginTop: '0.75rem' }}>
                    This model is larger than the {shop.bed_x_mm}×{shop.bed_y_mm}×{shop.bed_z_mm} mm print bed.
                    Try rotating/scaling it, or the seller can advise on splitting it into parts.
                  </div>
                )}
                {displayStats.nonManifold && (
                  <div class="banner banner-warning" style={{ marginTop: '0.75rem' }}>
                    {displayStats.warnings[0] ?? 'This model may have geometry issues — the estimate could be off.'}
                  </div>
                )}

                <details style={{ marginTop: '0.75rem' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
                    How is this estimated?
                  </summary>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                    <p>
                      We estimate the printed volume from your file, apply the shop's wall thickness and
                      your chosen infill %, then price material cost (weight × $/kg) plus machine time
                      (print hours × $/hour), add markup, setup and labor fees, and finally your chosen
                      shipping. The result is a range (± the shop's spread %) because infill patterns,
                      supports and travel moves vary — <strong>the seller confirms the final price</strong>{' '}
                      before printing.
                    </p>
                  </div>
                </details>
              </div>
            )}
          </div>

          <div>
            <div class="card card-pad">
              <h3 style={{ marginTop: 0 }}>Choose your options</h3>

              <div class="field">
                <label for="material">Material</label>
                <select
                  id="material"
                  value={materialId}
                  onChange={(e) => {
                    const id = (e.target as HTMLSelectElement).value
                    setMaterialId(id)
                    const m = enabledMaterials.find((x) => x.id === id)
                    setColor(m?.colors[0] ?? '')
                  }}
                >
                  {enabledMaterials.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {material && material.colors.length > 0 && (
                <div class="field">
                  <label for="color">Colour</label>
                  <select id="color" value={color} onChange={(e) => setColor((e.target as HTMLSelectElement).value)}>
                    {material.colors.map((c) => (
                      <option value={c} key={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div class="field">
                <label for="infill">Infill</label>
                <select id="infill" value={infillPct} onChange={(e) => setInfillPct(Number((e.target as HTMLSelectElement).value))}>
                  {infillOptions.map((pct) => (
                    <option value={pct} key={pct}>
                      {pct}%{pct === shop.default_infill_pct ? ' (shop default)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div class="field">
                <label for="quantity">Quantity</label>
                <input
                  id="quantity"
                  type="number"
                  min={1}
                  max={1000}
                  value={quantity}
                  onInput={(e) => setQuantity(Math.max(1, Math.min(1000, Number((e.target as HTMLInputElement).value) || 1)))}
                />
              </div>

              {shop.shipping_options.length > 0 && (
                <div class="field">
                  <label for="shipping">Shipping</label>
                  <select id="shipping" value={shippingId} onChange={(e) => setShippingId((e.target as HTMLSelectElement).value)}>
                    {shop.shipping_options.map((s) => (
                      <option value={s.id} key={s.id}>
                        {s.label} — {formatMoney(s.price, shop.currency)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {pricing && (
                <div class="price-box" aria-live="polite">
                  <div class="hint">Estimated price</div>
                  <div class="amount">{formatMoneyRange(pricing.low, pricing.high, shop.currency)}</div>
                  <div class="hint">Estimate only — the seller confirms your final price</div>
                </div>
              )}
            </div>

            <div class="card card-pad" style={{ marginTop: '1rem' }}>
              <h3 style={{ marginTop: 0 }}>Your details</h3>

              <div class="field">
                <label for="customer_name">Name</label>
                <input
                  id="customer_name"
                  type="text"
                  required
                  value={customerName}
                  onInput={(e) => setCustomerName((e.target as HTMLInputElement).value)}
                  aria-invalid={Boolean(formErrors.customer_name)}
                  aria-describedby={formErrors.customer_name ? 'err-name' : undefined}
                />
                {formErrors.customer_name && (
                  <span id="err-name" class="error">
                    {formErrors.customer_name}
                  </span>
                )}
              </div>

              <div class="field">
                <label for="customer_email">Email</label>
                <input
                  id="customer_email"
                  type="email"
                  required
                  value={customerEmail}
                  onInput={(e) => setCustomerEmail((e.target as HTMLInputElement).value)}
                  aria-invalid={Boolean(formErrors.customer_email)}
                  aria-describedby={formErrors.customer_email ? 'err-email' : undefined}
                />
                {formErrors.customer_email && (
                  <span id="err-email" class="error">
                    {formErrors.customer_email}
                  </span>
                )}
              </div>

              <div class="field">
                <label for="customer_phone">Phone (optional)</label>
                <input
                  id="customer_phone"
                  type="tel"
                  value={customerPhone}
                  onInput={(e) => setCustomerPhone((e.target as HTMLInputElement).value)}
                />
              </div>

              <div class="field">
                <label for="customer_notes">Notes (optional)</label>
                <textarea
                  id="customer_notes"
                  maxLength={2000}
                  value={customerNotes}
                  onInput={(e) => setCustomerNotes((e.target as HTMLTextAreaElement).value)}
                />
              </div>

              {/* Honeypot — hidden from sighted users, left blank by humans */}
              <div class="visually-hidden" aria-hidden="true">
                <label for="website">Leave this field blank</label>
                <input
                  id="website"
                  type="text"
                  tabIndex={-1}
                  autocomplete="off"
                  value={honeypot}
                  onInput={(e) => setHoneypot((e.target as HTMLInputElement).value)}
                />
              </div>

              {shop.contact_note && <p class="hint">{shop.contact_note}</p>}

              {submitError && (
                <div class="banner banner-error" role="alert">
                  {submitError}
                </div>
              )}

              {submitting && (
                <div style={{ marginBottom: '0.75rem' }} aria-live="polite">
                  <div class="hint">{submitStage === 'upload' ? `Uploading… ${Math.round(submitProgress * 100)}%` : 'Saving your request…'}</div>
                  <div class="progress-track">
                    <div
                      class="progress-fill"
                      style={{ width: `${submitStage === 'upload' ? Math.round(submitProgress * 100) : 100}%` }}
                    />
                  </div>
                </div>
              )}

              <button type="submit" class="btn btn-primary btn-block" disabled={!file || parsing || submitting}>
                {submitting ? <span class="spinner" aria-hidden="true" /> : null}
                {submitting ? 'Submitting…' : 'Send quote request'}
              </button>
              <p class="hint" style={{ marginTop: '0.5rem', textAlign: 'center' }}>
                This is an estimate. {shop.name} will confirm your final price before printing.
              </p>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

function ShopHeader({ shop }: { shop: Shop }) {
  return (
    <header style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', marginBottom: '1.25rem' }}>
      {shop.logo_url ? (
        <img
          src={shop.logo_url}
          alt=""
          width={52}
          height={52}
          style={{ borderRadius: 12, objectFit: 'cover', border: '1px solid var(--border)' }}
        />
      ) : (
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: 12,
            background: 'var(--accent-bg)',
            color: 'var(--accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CubeMark size={30} />
        </div>
      )}
      <div>
        <h1 style={{ margin: 0, fontSize: '1.5rem' }}>{shop.name}</h1>
        {shop.tagline && <p style={{ margin: 0, color: 'var(--text-dim)' }}>{shop.tagline}</p>}
      </div>
    </header>
  )
}

interface UploadDropzoneProps {
  dragActive: boolean
  parsing: boolean
  parseProgress: number
  fileName: string | null
  maxFileMb: number
  onDragOver: (e: DragEvent) => void
  onDragLeave: (e: DragEvent) => void
  onDrop: (e: DragEvent) => void
  onPick: (file: File) => void
}

function UploadDropzone(props: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      class={`dropzone${props.dragActive ? ' dropzone-active' : ''}`}
      onDragOver={props.onDragOver}
      onDragLeave={props.onDragLeave}
      onDrop={props.onDrop}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
      aria-label="Upload a 3D model file (STL or 3MF)"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".stl,.3mf"
        onChange={(e) => {
          const f = (e.target as HTMLInputElement).files?.[0]
          if (f) props.onPick(f)
        }}
      />
      {props.parsing ? (
        <div>
          <span class="spinner" aria-hidden="true" />
          <p style={{ marginTop: '0.5rem' }}>Reading your file… {Math.round(props.parseProgress * 100)}%</p>
        </div>
      ) : props.fileName ? (
        <div>
          <p style={{ fontWeight: 700, color: 'var(--text-h)' }}>{props.fileName}</p>
          <p class="hint">Tap to choose a different file</p>
        </div>
      ) : (
        <div>
          <p style={{ fontWeight: 700, color: 'var(--text-h)' }}>Drop your STL or 3MF here</p>
          <p class="hint">or tap to choose a file — up to {props.maxFileMb} MB</p>
        </div>
      )}
    </div>
  )
}

function ConfirmationScreen({ shop, reference, total }: { shop: Shop; reference: string; total: [number, number] }) {
  return (
    <div class="container-narrow" style={{ padding: '3rem 1.25rem', textAlign: 'center' }}>
      <div style={{ color: 'var(--success)', marginBottom: '0.5rem' }}>
        <CheckIcon />
      </div>
      <h1>Request sent!</h1>
      <p style={{ color: 'var(--text-dim)' }}>
        Your reference is <strong>#{reference}</strong>. {shop.name} will review your model and confirm
        your final price — this was only an estimate of{' '}
        <strong>{formatMoneyRange(total[0], total[1], shop.currency)}</strong>.
      </p>
      <a class="btn btn-primary" href={`/s/${shop.slug}`}>
        Submit another request
      </a>
    </div>
  )
}

function CheckIcon() {
  return (
    <svg width={48} height={48} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M7 12.5 L10.5 16 L17 8.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  )
}
