import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ApiError, insertOrder, uploadModelFileWithProgress } from '../lib/api'
import { getShopBySlug } from '../lib/api'
import { contrastTextColor, darken, tint } from '../lib/color'
import { EXAMPLE_SHOP, EXAMPLE_SLUG } from '../lib/exampleShop'
import { formatMoneyRange, formatMoney } from '../lib/money'
import { INCHES_TO_MM, scalePositions } from '../lib/mesh/analyze'
import { shopMeta, useDocumentMeta } from '../lib/meta'
import { parseModelFile } from '../lib/parseClient'
import { estimatePrice, effectiveVolumeMm3 } from '../lib/pricing'
import type { RouteProps } from '../lib/routeProps'
import { isSupabaseConfigured } from '../lib/supabase'
import type { FieldErrors } from '../lib/validate'
import { sanitizeFileName, validateOrderForm } from '../lib/validate'
import type { BBoxMm, MeshStats, Shop } from '../lib/types'
import { isWebglSupported, Viewer } from '../viewer/Viewer'
import { ConfigError } from '../components/ConfigError'
import { Footer } from '../components/Footer'
import { NotFound } from './NotFound'
import { DropletMark } from '../components/Brand'
import { FETCH_TIMEOUT_MS, withTimeout } from '../lib/withTimeout'

type Unit = 'mm' | 'in'

interface ShopPageProps extends RouteProps {
  slug?: string
}

export function ShopPage({ slug }: ShopPageProps) {
  const isExample = slug === EXAMPLE_SLUG
  const [shop, setShop] = useState<Shop | null>(isExample ? EXAMPLE_SHOP : null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'not-found' | 'error'>(isExample ? 'ready' : 'loading')
  const [retryToken, setRetryToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    if (isExample || !slug) return
    if (!isSupabaseConfigured) {
      setLoadState('error')
      return
    }
    setLoadState('loading')
    withTimeout(getShopBySlug(slug), FETCH_TIMEOUT_MS)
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
  }, [slug, isExample, retryToken])

  if (!isExample && !isSupabaseConfigured) {
    return <ConfigError />
  }

  if (loadState === 'loading') {
    return (
      <div class="container-narrow" style={{ padding: '3rem 1.25rem' }}>
        <div class="skeleton" style={{ height: 220, marginBottom: '1rem' }} />
        <div class="skeleton" style={{ height: 24, width: '60%', marginBottom: '0.5rem' }} />
        <div class="skeleton" style={{ height: 16, width: '40%' }} />
      </div>
    )
  }
  if (loadState === 'not-found') return <NotFound isShopRoute />
  if (loadState === 'error' || !shop) {
    return (
      <>
        <div class="container-narrow empty-state" style={{ paddingTop: '4rem' }}>
          <h1>This page is having trouble loading</h1>
          <p>Please try again in a minute.</p>
          <button type="button" class="btn btn-primary" onClick={() => setRetryToken((t) => t + 1)}>
            Retry
          </button>
        </div>
        <Footer />
      </>
    )
  }

  return <ShopQuoteForm shop={shop} isExample={isExample} />
}

function ShopQuoteForm({ shop, isExample }: { shop: Shop; isExample: boolean }) {
  useDocumentMeta(useMemo(() => shopMeta(shop), [shop]))

  const fv = shop.field_visibility
  const enabledMaterials = useMemo(() => shop.materials.filter((m) => m.enabled), [shop.materials])

  const accentContrast = useMemo(() => contrastTextColor(shop.brand_color), [shop.brand_color])
  const brandStyle = useMemo(
    () =>
      ({
        '--accent': shop.brand_color,
        '--accent-dark': darken(shop.brand_color, 0.15),
        '--accent-bg': tint(shop.brand_color, 0.88),
        '--accent-contrast': accentContrast,
        '--focus': shop.brand_color,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      }) as any,
    [shop.brand_color, accentContrast],
  )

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
  const material = enabledMaterials.find((m) => m.id === materialId) ?? null
  const [color, setColor] = useState(enabledMaterials[0]?.colors[0]?.name ?? '')
  const infillOptions = useMemo(() => {
    const set = new Set<number>([...shop.infill_choices, shop.default_infill_pct])
    return Array.from(set).sort((a, b) => a - b)
  }, [shop.infill_choices, shop.default_infill_pct])
  const [infillPct, setInfillPct] = useState(shop.default_infill_pct)
  const [layerHeightMm, setLayerHeightMm] = useState(shop.default_layer_height_mm)
  const [quantity, setQuantity] = useState(1)
  const [quantityText, setQuantityText] = useState('1')
  const parseTokenRef = useRef(0)
  const [turnaroundId, setTurnaroundId] = useState(shop.turnaround_options[0]?.id ?? '')
  const [shippingId, setShippingId] = useState(shop.shipping_options[0]?.id ?? '')
  const [neededBy, setNeededBy] = useState('')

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
    // Wireframe has its own effect below: re-sending the mesh reset the camera and the bed-fit tint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayPositions])

  useEffect(() => {
    viewerRef.current?.setWireframe(wireframe)
  }, [wireframe])

  const fitsBed =
    displayStats != null &&
    displayStats.bboxMm.x <= shop.bed_x_mm &&
    displayStats.bboxMm.y <= shop.bed_y_mm &&
    displayStats.bboxMm.z <= shop.bed_z_mm

  useEffect(() => {
    if (viewerRef.current && displayStats) viewerRef.current.setFitsInBed(fitsBed)
  }, [displayStats, displayPositions, fitsBed])

  const suggestInches = unit === 'mm' && rawStats != null && Math.max(rawStats.bboxMm.x, rawStats.bboxMm.y, rawStats.bboxMm.z) < 3

  const shippingOption = shop.shipping_options.find((s) => s.id === shippingId) ?? null
  const turnaroundOption = shop.turnaround_options.find((t) => t.id === turnaroundId) ?? shop.turnaround_options[0] ?? null
  // Fields the seller has hidden still use the shop default, computed here rather than in the JSX.
  const effectiveInfillPct = fv.infill ? infillPct : shop.default_infill_pct
  const effectiveLayerHeightMm = fv.layerHeight ? layerHeightMm : shop.default_layer_height_mm
  const layerHeightChoice =
    shop.layer_height_choices.find((lh) => Math.abs(lh.mm - effectiveLayerHeightMm) < 0.001) ?? shop.layer_height_choices[0]
  const effectiveQuantity = fv.quantity ? quantity : 1
  const effectiveTurnaround = fv.turnaround ? turnaroundOption : (shop.turnaround_options[0] ?? null)

  const pricing = useMemo(() => {
    if (!displayStats || !material) return null
    const effVol = effectiveVolumeMm3(displayStats.volumeMm3, shop.wall_factor, effectiveInfillPct)
    return estimatePrice({
      material,
      effectiveVolumeMm3: effVol,
      quantity: effectiveQuantity,
      shippingPrice: shippingOption?.price ?? 0,
      machineRatePerHour: shop.machine_rate_per_hour,
      volumetricFlowMm3S: shop.volumetric_flow_mm3_s,
      setupFee: shop.setup_fee,
      laborPerOrder: shop.labor_per_order,
      markupPct: shop.markup_pct,
      minOrder: shop.min_order,
      rangeSpreadPct: shop.range_spread_pct,
      layerHeightMultiplier: layerHeightChoice?.multiplier ?? 1,
      turnaroundSurchargePct: effectiveTurnaround?.surchargePct ?? 0,
      turnaroundSurchargeFlat: effectiveTurnaround?.surchargeFlat ?? 0,
    })
  }, [displayStats, material, effectiveInfillPct, effectiveQuantity, shippingOption, shop, layerHeightChoice, effectiveTurnaround])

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
    const token = ++parseTokenRef.current
    const isCurrent = () => token === parseTokenRef.current
    setFile(selected)
    setParsing(true)
    setParseProgress(0)
    setRawPositions(null)
    setRawStats(null)
    try {
      const { positions, stats } = await parseModelFile(selected, (p) => {
        if (isCurrent()) setParseProgress(p)
      })
      if (!isCurrent()) return
      setRawPositions(positions)
      setRawStats(stats)
      setUnit('mm')
    } catch (err) {
      if (!isCurrent()) return
      setParseError(err instanceof Error ? err.message : 'Could not read this 3D file.')
      setFile(null)
    } finally {
      if (isCurrent()) setParsing(false)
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
    if (isExample) return
    if (!material) {
      setSubmitError(`${shop.name} hasn't set up any materials yet, so requests can't be sent. Please contact them directly.`)
      return
    }
    if (!file || !rawPositions || !displayStats || !pricing) {
      setSubmitError('Add your 3D model above first.')
      return
    }

    const errors = validateOrderForm(
      {
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: fv.phone ? customerPhone || null : null,
        material: material.name,
        color: fv.color ? color || null : null,
        quantity: effectiveQuantity,
        infill_pct: effectiveInfillPct,
        layer_height_mm: effectiveLayerHeightMm,
        turnaround_option: effectiveTurnaround?.label ?? null,
        needed_by: fv.neededBy ? neededBy || null : null,
        shipping_option: shippingOption?.label ?? null,
        customer_notes: fv.notes ? customerNotes || null : null,
        file_name: file.name,
        file_size_bytes: file.size,
      },
      shop.max_file_mb,
      shop.max_quantity,
    )
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) {
      setSubmitError(null)
      return
    }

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
        customer_phone: fv.phone ? customerPhone.trim() || null : null,
        material: material.name,
        color: fv.color ? color || null : null,
        quantity: effectiveQuantity,
        infill_pct: effectiveInfillPct,
        layer_height_mm: effectiveLayerHeightMm,
        turnaround_option: effectiveTurnaround?.label ?? null,
        turnaround_surcharge: pricing.turnaroundAmount,
        needed_by: fv.neededBy ? neededBy || null : null,
        shipping_option: shippingOption?.label ?? null,
        customer_notes: fv.notes ? customerNotes.trim() || null : null,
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
    return <ConfirmationScreen shop={shop} reference={confirmation.reference} total={confirmation.total} priceDisplay={fv.priceDisplay} />
  }

  return (
    <div style={brandStyle}>
      <div class="container" style={{ padding: '1.5rem 1.25rem 3rem' }}>
        {isExample && (
          <div class="banner banner-info" role="status">
            <strong>Example shop</strong> — not a real business. Try it with any STL; requests are not sent.{' '}
            <a href="/">Back to QuoteDrop</a>
          </div>
        )}

        <ShopHeader shop={shop} />

        {shop.gallery.length > 0 && (
          <div
            style={{ display: 'flex', gap: '0.6rem', overflowX: 'auto', paddingBottom: '0.5rem', marginBottom: '1.25rem' }}
            aria-label={`Photos of ${shop.name}'s work`}
          >
            {shop.gallery.map((g) => (
              <figure key={g.url} style={{ margin: 0, flex: '0 0 auto' }}>
                <img src={g.url} alt={g.caption || ''} width={120} height={90} style={{ width: 120, height: 90, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
                {g.caption && <figcaption class="hint" style={{ maxWidth: 120, textAlign: 'center' }}>{g.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}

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
                      <DropletMark size={40} />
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

                  {fv.modelStats && (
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
                  )}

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
                        The estimate starts from the printed volume of your file, applies the shop's wall
                        thickness and your chosen infill %, then prices material cost (weight × $/kg) plus
                        machine time (print hours × $/hour), adds markup, setup and handling fees, and
                        finally your chosen shipping. The result is a range (± the shop's spread %) because
                        infill patterns, supports and travel moves vary. {shop.name} confirms the final price
                        before printing.
                      </p>
                    </div>
                  </details>
                </div>
              )}
            </div>

            <div>
              <div class="card card-pad">
                <h3 style={{ marginTop: 0 }}>Your print</h3>

                {fv.material && (
                  <div class="field">
                    <label for="material">Material</label>
                    <select
                      id="material"
                      value={materialId}
                      onChange={(e) => {
                        const id = (e.target as HTMLSelectElement).value
                        setMaterialId(id)
                        const m = enabledMaterials.find((x) => x.id === id)
                        setColor(m?.colors[0]?.name ?? '')
                      }}
                    >
                      {enabledMaterials.map((m) => (
                        <option value={m.id} key={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {fv.color && material && material.colors.length > 0 && (
                  <div class="field">
                    <label id="color-label">Color</label>
                    <div role="group" aria-labelledby="color-label" class="chip-row">
                      {material.colors.map((c) => (
                        <button
                          type="button"
                          key={c.name}
                          class="chip"
                          aria-pressed={color === c.name}
                          onClick={() => setColor(c.name)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                        >
                          {c.hex && (
                            <span
                              aria-hidden="true"
                              style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: c.hex, border: '1px solid var(--border-strong)' }}
                            />
                          )}
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {fv.infill && (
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
                )}

                {fv.layerHeight && shop.layer_height_choices.length > 0 && (
                  <div class="field">
                    <label for="layer_height">Layer height</label>
                    <select id="layer_height" value={layerHeightMm} onChange={(e) => setLayerHeightMm(Number((e.target as HTMLSelectElement).value))}>
                      {shop.layer_height_choices.map((lh) => (
                        <option value={lh.mm} key={lh.mm}>
                          {lh.label ?? `${lh.mm} mm`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {fv.quantity && (
                  <div class="field">
                    <label for="quantity">Quantity</label>
                    <input
                      id="quantity"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={quantityText}
                      aria-describedby="quantity-hint"
                      onInput={(e) => {
                        // Keep what's typed (clearing the box to type "12" used to snap back to 1); clamp on blur.
                        const t = (e.target as HTMLInputElement).value
                        setQuantityText(t)
                        const n = Math.round(Number(t))
                        if (t.trim() !== '' && Number.isFinite(n)) setQuantity(Math.max(1, Math.min(shop.max_quantity, n)))
                      }}
                      onBlur={() => setQuantityText(String(quantity))}
                    />
                    <span class="hint" id="quantity-hint">
                      1 to {shop.max_quantity}
                    </span>
                  </div>
                )}

                {fv.turnaround && shop.turnaround_options.length > 0 && (
                  <div class="field">
                    <label for="turnaround">Turnaround</label>
                    <select id="turnaround" value={turnaroundId} onChange={(e) => setTurnaroundId((e.target as HTMLSelectElement).value)}>
                      {shop.turnaround_options.map((t) => (
                        <option value={t.id} key={t.id}>
                          {t.label}
                          {t.surchargePct > 0 ? ` (+${t.surchargePct}%)` : ''}
                          {t.surchargeFlat > 0 ? ` (+${formatMoney(t.surchargeFlat, shop.currency)})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {fv.shipping && shop.shipping_options.length > 0 && (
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

                {fv.neededBy && (
                  <div class="field">
                    <label for="needed_by">Needed by (optional)</label>
                    <input id="needed_by" type="date" min={todayIso()} value={neededBy} onInput={(e) => setNeededBy((e.target as HTMLInputElement).value)} />
                  </div>
                )}

                {pricing && <PriceBox pricing={pricing} currency={shop.currency} display={fv.priceDisplay} shopName={shop.name} />}
              </div>

              <div class="card card-pad" style={{ marginTop: '1rem' }}>
                <h3 style={{ marginTop: 0 }}>Where should the quote go?</h3>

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

                {fv.phone && (
                  <div class="field">
                    <label for="customer_phone">Phone (optional)</label>
                    <input
                      id="customer_phone"
                      type="tel"
                      value={customerPhone}
                      onInput={(e) => setCustomerPhone((e.target as HTMLInputElement).value)}
                    />
                  </div>
                )}

                {fv.notes && (
                  <div class="field">
                    <label for="customer_notes">Notes (optional)</label>
                    <textarea
                      id="customer_notes"
                      maxLength={2000}
                      value={customerNotes}
                      onInput={(e) => setCustomerNotes((e.target as HTMLTextAreaElement).value)}
                    />
                  </div>
                )}

                {/* Honeypot — hidden from sighted users and screen readers; left blank by humans */}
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

                {otherFormErrors(formErrors).length > 0 && (
                  <div class="banner banner-error" role="alert">
                    {otherFormErrors(formErrors).map((m) => (
                      <div key={m}>{m}</div>
                    ))}
                  </div>
                )}

                {submitError && (
                  <div class="banner banner-error" role="alert">
                    {submitError}
                  </div>
                )}

                {enabledMaterials.length === 0 && (
                  <div class="banner banner-warning" role="status">
                    {shop.name} hasn't finished setting up this page yet, so requests can't be sent right now.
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

                {!file && !isExample && (
                  <p class="hint" style={{ textAlign: 'center' }}>
                    Add your 3D model above to send a request.
                  </p>
                )}
                <button type="submit" class="btn btn-primary btn-block" disabled={isExample || !file || parsing || submitting || enabledMaterials.length === 0} title={isExample ? "Requests aren't sent from the example shop." : undefined}>
                  {submitting ? <span class="spinner" aria-hidden="true" /> : null}
                  {submitting ? 'Submitting…' : 'Send quote request'}
                </button>
                {isExample && (
                  <p class="hint" style={{ marginTop: '0.5rem', textAlign: 'center' }}>
                    Requests aren't sent from the example shop.
                  </p>
                )}
                <p class="hint" style={{ marginTop: '0.5rem', textAlign: 'center' }}>
                  {fv.priceDisplay === 'hidden'
                    ? `${shop.name} will follow up with a price before printing.`
                    : `Estimated price. ${shop.name} confirms the final price before printing.`}
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
      <Footer poweredBy />
    </div>
  )
}

function PriceBox({
  pricing,
  currency,
  display,
  shopName,
}: {
  pricing: ReturnType<typeof estimatePrice>
  currency: string
  display: Shop['field_visibility']['priceDisplay']
  shopName: string
}) {
  if (display === 'hidden') {
    return (
      <div class="price-box" aria-live="polite">
        <div class="hint">Request a quote</div>
        <p style={{ margin: 0 }}>{shopName} prices custom work by hand. Send your details and they'll follow up with a price.</p>
      </div>
    )
  }
  return (
    <div class="price-box" aria-live="polite">
      <div class="hint">Estimated price</div>
      <div class="amount">
        {display === 'single' ? formatMoney(pricing.high, currency) : formatMoneyRange(pricing.low, pricing.high, currency)}
      </div>
      {pricing.minOrderApplied && <div class="hint">Minimum order {formatMoney(pricing.total, currency)} applies.</div>}
    </div>
  )
}

function ShopHeader({ shop }: { shop: Shop }) {
  return (
    <header class="shop-header" style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', marginBottom: '1.25rem' }}>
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
          <DropletMark size={30} />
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
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          inputRef.current?.click()
        }
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".stl,.3mf"
        onChange={(e) => {
          const input = e.target as HTMLInputElement
          const f = input.files?.[0]
          if (f) props.onPick(f)
          input.value = ''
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
          <p class="hint">Choose a different file</p>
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

function ConfirmationScreen({
  shop,
  reference,
  total,
  priceDisplay,
}: {
  shop: Shop
  reference: string
  total: [number, number]
  priceDisplay: Shop['field_visibility']['priceDisplay']
}) {
  return (
    <>
    <div class="container-narrow" style={{ padding: '3rem 1.25rem', textAlign: 'center' }}>
      <div style={{ color: 'var(--success)', marginBottom: '0.5rem' }}>
        <CheckIcon />
      </div>
      <h1>Request sent</h1>
      <p style={{ color: 'var(--text-dim)' }}>
        Your reference is <strong>#{reference}</strong>. {shop.name} will reply by email, usually within a day.{' '}
        {priceDisplay === 'hidden' ? (
          "They'll follow up with a price before printing."
        ) : (
          <>
            This was only an estimate of{' '}
            <strong>{priceDisplay === 'single' ? formatMoney(total[1], shop.currency) : formatMoneyRange(total[0], total[1], shop.currency)}</strong>.
          </>
        )}
      </p>
      <a class="btn btn-primary" href={`/s/${shop.slug}`}>
        Submit another request
      </a>
    </div>
    <Footer poweredBy />
    </>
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

/** Today's date as YYYY-MM-DD in the customer's own time zone, for the date picker's minimum. */
function todayIso(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Name and email show their errors under the field; everything else is listed by the button. */
function otherFormErrors(errors: FieldErrors): string[] {
  return Object.entries(errors)
    .filter(([key]) => key !== 'customer_name' && key !== 'customer_email')
    .map(([, message]) => message)
}
