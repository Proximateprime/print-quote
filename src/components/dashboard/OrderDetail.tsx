import { useEffect, useRef, useState } from 'preact/hooks'
import { ApiError, deleteOrder, getModelSignedUrl, updateOrder } from '../../lib/api'
import { formatMoney, formatMoneyRange } from '../../lib/money'
import { parseModelFile } from '../../lib/parseClient'
import { formatLocalDateTime, formatPlainDate, formatRelativeTime } from '../../lib/time'
import type { Order, OrderStatus, Shop } from '../../lib/types'
import { isWebglSupported, Viewer } from '../../viewer/Viewer'

const STATUS_FLOW: OrderStatus[] = ['new', 'quoted', 'accepted', 'done']

export function OrderDetail({
  shop,
  order,
  onClose,
  onUpdated,
  onDeleted,
}: {
  shop: Shop
  order: Order
  onClose: () => void
  onUpdated: (order: Order) => void
  onDeleted: (id: string) => void
}) {
  const [quotedPrice, setQuotedPrice] = useState(order.quoted_price != null ? String(order.quoted_price) : '')
  const [sellerNotes, setSellerNotes] = useState(order.seller_notes ?? '')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [downloadUrl, setDownloadUrl] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const viewerHostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Viewer | null>(null)
  const [webglOk] = useState(() => isWebglSupported())

  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab') trapFocus(e, dialogRef.current)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Move focus into the dialog when it opens and hand it back to the inbox row when it closes.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    return () => previous?.focus?.()
  }, [])

  useEffect(() => {
    getModelSignedUrl(order.file_path, 3600, order.file_name)
      .then((url) => setDownloadUrl(url))
      .catch(() => setDownloadUrl(null))
  }, [order.file_path, order.file_name])

  const quotedPriceNumber = quotedPrice.trim() === '' ? null : Number(quotedPrice.trim().replace(',', '.'))
  const quotedPriceError =
    quotedPriceNumber != null && (!Number.isFinite(quotedPriceNumber) || quotedPriceNumber < 0)
      ? 'Enter a price of 0 or more, or leave it blank.'
      : null

  useEffect(() => {
    if (!webglOk || !viewerHostRef.current) return
    const viewer = new Viewer(viewerHostRef.current, { x: shop.bed_x_mm, y: shop.bed_y_mm, z: shop.bed_z_mm })
    viewerRef.current = viewer

    let cancelled = false
    getModelSignedUrl(order.file_path, 600)
      .then((url) => fetch(url))
      .then((res) => {
        if (!res.ok) throw new Error('Could not download the model file.')
        return res.blob()
      })
      .then((blob) => {
        if (cancelled) return
        const file = new File([blob], order.file_name)
        return parseModelFile(file)
      })
      .then((result) => {
        if (cancelled || !result) return
        viewerRef.current?.setMesh(result.positions)
      })
      .catch((err) => {
        if (!cancelled) setPreviewError(`Could not load the 3D preview${err instanceof Error && err.message ? ` (${err.message})` : ''}. You can still try the download button.`)
      })

    return () => {
      cancelled = true
      viewer.dispose()
      viewerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglOk, order.file_path])

  async function handleSave() {
    if (quotedPriceError) return
    setSaving(true)
    setSaveError(null)
    try {
      const updated = await updateOrder(order.id, {
        quoted_price: quotedPriceNumber,
        seller_notes: sellerNotes.trim() || null,
      })
      onUpdated(updated)
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.friendly : 'Could not save changes.')
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange(status: OrderStatus) {
    try {
      const updated = await updateOrder(order.id, { status })
      onUpdated(updated)
    } catch {
      setSaveError('Could not update status. Please try again.')
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this order and its uploaded file? This cannot be undone.')) return
    setDeleting(true)
    try {
      await deleteOrder({ id: order.id, file_path: order.file_path })
      onDeleted(order.id)
    } catch {
      setSaveError('Could not delete this order. Please try again.')
      setDeleting(false)
    }
  }

  // Use the price typed in the box even before it's saved, so the email matches what the seller sees.
  const mailtoHref = buildMailto(shop, { ...order, quoted_price: quotedPriceError ? order.quoted_price : quotedPriceNumber })

  return (
    <div
      role="presentation"
      style={{ position: 'fixed', inset: 0, background: 'rgba(16,19,26,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Order from ${order.customer_name}`}
        class="card"
        style={{ width: '100%', maxWidth: 720, maxHeight: '92vh', overflowY: 'auto', borderRadius: '16px 16px 0 0', paddingBottom: 72 /* room to scroll the last buttons above Netlify's free-tier badge */ }}
      >
        <div class="card-pad" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--border)' }}>
          <div>
            <h2 style={{ margin: 0 }}>{order.customer_name}</h2>
            <p class="hint" style={{ marginBottom: 0 }}>
              {order.customer_email}
              {order.customer_phone ? ` · ${order.customer_phone}` : ''}
            </p>
            <p class="hint" style={{ marginBottom: 0 }} title={formatLocalDateTime(order.created_at)}>
              Requested {formatRelativeTime(order.created_at)}
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div class="card-pad">
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {STATUS_FLOW.map((s) => (
              <button
                key={s}
                type="button"
                class="chip"
                aria-pressed={order.status === s}
                onClick={() => handleStatusChange(s)}
              >
                {s}
              </button>
            ))}
          </div>

          {webglOk ? (
            <div class="viewer-wrap" style={{ maxHeight: 280 }}>
              <div class="viewer-canvas-host" ref={viewerHostRef} />
            </div>
          ) : (
            <div class="banner banner-warning">3D preview isn't supported in this browser.</div>
          )}
          {previewError && <p class="hint">{previewError}</p>}

          <div class="stat-grid" style={{ margin: '1rem 0' }}>
            <div class="stat-box">
              <div class="label">Material</div>
              <div class="value">
                {order.material}
                {order.color ? ` · ${order.color}` : ''}
              </div>
            </div>
            <div class="stat-box">
              <div class="label">Quantity</div>
              <div class="value">{order.quantity}</div>
            </div>
            <div class="stat-box">
              <div class="label">Volume</div>
              <div class="value">{order.volume_cm3 != null ? `${order.volume_cm3.toFixed(2)} cm³` : '—'}</div>
            </div>
            <div class="stat-box">
              <div class="label">Bounding box</div>
              <div class="value">
                {order.bbox_mm ? `${order.bbox_mm.x.toFixed(0)}×${order.bbox_mm.y.toFixed(0)}×${order.bbox_mm.z.toFixed(0)} mm` : '—'}
              </div>
            </div>
            <div class="stat-box">
              <div class="label">Weight</div>
              <div class="value">{order.weight_g != null ? `${order.weight_g.toFixed(1)} g` : '—'}</div>
            </div>
            <div class="stat-box">
              <div class="label">Print time</div>
              <div class="value">{order.print_time_h != null ? `${order.print_time_h.toFixed(1)} h` : '—'}</div>
            </div>
            <div class="stat-box">
              <div class="label">Infill</div>
              <div class="value">{order.infill_pct != null ? `${order.infill_pct}%` : '—'}</div>
            </div>
            <div class="stat-box">
              <div class="label">Layer height</div>
              <div class="value">{order.layer_height_mm != null ? `${order.layer_height_mm} mm` : '—'}</div>
            </div>
            <div class="stat-box">
              <div class="label">Turnaround</div>
              <div class="value">
                {order.turnaround_option ?? '—'}
                {order.turnaround_surcharge ? ` (+${formatMoney(order.turnaround_surcharge, shop.currency)})` : ''}
              </div>
            </div>
            <div class="stat-box">
              <div class="label">Needed by</div>
              <div class="value">{order.needed_by ? formatPlainDate(order.needed_by) : '—'}</div>
            </div>
            <div class="stat-box">
              <div class="label">Shipping</div>
              <div class="value">{order.shipping_option ?? '—'}</div>
            </div>
          </div>

          <div class="price-box" style={{ marginBottom: '1rem' }}>
            <div class="hint">Estimated range</div>
            <div class="amount">
              {order.est_price_low != null && order.est_price_high != null
                ? formatMoneyRange(order.est_price_low, order.est_price_high, shop.currency)
                : '—'}
            </div>
          </div>

          {order.customer_notes && (
            <div class="field">
              <label>Customer notes</label>
              <p style={{ whiteSpace: 'pre-wrap' }}>{order.customer_notes}</p>
            </div>
          )}

          <div class="field">
            <label for="quoted_price">Quoted price ({shop.currency})</label>
            <input
              id="quoted_price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="e.g. 24.50"
              value={quotedPrice}
              aria-invalid={Boolean(quotedPriceError)}
              aria-describedby={quotedPriceError ? 'quoted-price-error' : undefined}
              onInput={(e) => setQuotedPrice((e.target as HTMLInputElement).value)}
            />
            {quotedPriceError && (
              <p class="error" id="quoted-price-error">
                {quotedPriceError}
              </p>
            )}
          </div>
          <div class="field">
            <label for="seller_notes">Seller notes (private)</label>
            <textarea id="seller_notes" maxLength={2000} value={sellerNotes} onInput={(e) => setSellerNotes((e.target as HTMLTextAreaElement).value)} />
          </div>

          {saveError && <div class="banner banner-error">{saveError}</div>}

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" class="btn btn-primary" disabled={saving || Boolean(quotedPriceError)} onClick={handleSave}>
              {saving ? 'Saving…' : 'Save price & notes'}
            </button>
            <a class="btn btn-secondary" href={mailtoHref}>
              Email customer
            </a>
            {downloadUrl && (
              <a class="btn btn-secondary" href={downloadUrl} download={order.file_name} rel="noopener">
                Download file
              </a>
            )}
            <button type="button" class="btn btn-danger" disabled={deleting} onClick={handleDelete}>
              {deleting ? 'Deleting…' : 'Delete order'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function buildMailto(shop: Shop, order: Order): string {
  const subject = `Your ${shop.name} quote — order #${order.id.slice(0, 8)}`
  const priceLine =
    order.quoted_price != null
      ? `Quoted price: ${formatMoney(order.quoted_price, shop.currency)}`
      : order.est_price_low != null && order.est_price_high != null
        ? `Estimated price: ${formatMoneyRange(order.est_price_low, order.est_price_high, shop.currency)}`
        : ''
  const body = [
    `Hi ${order.customer_name},`,
    '',
    `Thanks for your quote request for ${order.material}${order.color ? ' (' + order.color + ')' : ''}, qty ${order.quantity}.`,
    priceLine,
    '',
    `— ${shop.name}`,
  ].join('\n')
  return `mailto:${encodeURIComponent(order.customer_email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** Keeps Tab and Shift+Tab inside the open dialog. */
function trapFocus(e: KeyboardEvent, container: HTMLElement | null) {
  if (!container) return
  const focusable = Array.from(
    container.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'),
  )
  if (focusable.length === 0) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement
  if (e.shiftKey && (active === first || active === container)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}
