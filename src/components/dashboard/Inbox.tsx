import { useCallback, useEffect, useRef, useState } from 'preact/hooks'
import { ApiError, getOrders } from '../../lib/api'
import { formatMoney, formatMoneyRange } from '../../lib/money'
import { formatLocalDateTime, formatRelativeTime } from '../../lib/time'
import type { Order, OrderStatus, Shop } from '../../lib/types'
import { FETCH_TIMEOUT_MS, withTimeout } from '../../lib/withTimeout'
import { OrderDetail } from './OrderDetail'
import { StatusPill } from './StatusPill'
import { UnpublishedNotice } from './UnpublishedNotice'

type Filter = 'all' | OrderStatus

const FILTERS: Filter[] = ['all', 'new', 'quoted', 'accepted', 'done']

export function Inbox({ shop }: { shop: Shop }) {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const loadSeq = useRef(0)
  const load = useCallback(() => {
    // The inbox reloads on every window focus; only the newest load may land.
    const seq = ++loadSeq.current
    setLoading(true)
    setError(null)
    withTimeout(getOrders(shop.id), FETCH_TIMEOUT_MS)
      .then((rows) => {
        if (seq === loadSeq.current) setOrders(rows)
      })
      .catch((err) => {
        if (seq === loadSeq.current) setError(err instanceof ApiError ? err.friendly : 'Could not load your inbox right now.')
      })
      .finally(() => {
        if (seq === loadSeq.current) setLoading(false)
      })
  }, [shop.id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    function onFocus() {
      load()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])

  const shopUrl = `${location.origin}/s/${shop.slug}`

  function copyLink() {
    const fallback = () => window.prompt('Copy your quote link:', shopUrl)
    if (!navigator.clipboard) return fallback()
    navigator.clipboard.writeText(shopUrl).then(
      () => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      },
      fallback,
    )
  }

  const counts = {
    all: orders?.length ?? 0,
    new: orders?.filter((o) => o.status === 'new').length ?? 0,
    quoted: orders?.filter((o) => o.status === 'quoted').length ?? 0,
    accepted: orders?.filter((o) => o.status === 'accepted').length ?? 0,
    done: orders?.filter((o) => o.status === 'done').length ?? 0,
  }

  const visible = (orders ?? []).filter((o) => filter === 'all' || o.status === filter)
  const selected = visible.find((o) => o.id === selectedId) ?? orders?.find((o) => o.id === selectedId) ?? null

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div role="tablist" aria-label="Filter by status" class="chip-row">
          {FILTERS.map((f) => (
            <button key={f} type="button" class="chip" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1)} ({counts[f]})
            </button>
          ))}
        </div>
        <button type="button" class="btn btn-secondary btn-sm" onClick={load}>
          Refresh
        </button>
      </div>

      {loading && !orders && (
        <div>
          <div class="skeleton" style={{ height: 72, marginBottom: '0.5rem' }} />
          <div class="skeleton" style={{ height: 72, marginBottom: '0.5rem' }} />
          <div class="skeleton" style={{ height: 72 }} />
        </div>
      )}

      {error && (
        <div class="banner banner-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button type="button" class="btn btn-secondary btn-sm" onClick={load}>
            Retry
          </button>
        </div>
      )}

      {orders && orders.length === 0 && (
        <div class="empty-state card">
          <h3>No requests yet. Share your link to get your first one.</h3>
          <UnpublishedNotice shop={shop} />
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <code>{shopUrl}</code>
            <button type="button" class="btn btn-secondary btn-sm" onClick={copyLink}>
              {copied ? 'Copied.' : 'Copy link'}
            </button>
          </div>
          <p class="hint" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
            Not sure what customers will see? <a href="/s/example" target="_blank" rel="noreferrer">View the example shop</a>.
          </p>
        </div>
      )}

      {orders && orders.length > 0 && visible.length === 0 && <p class="hint">No orders with this status.</p>}

      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {visible.map((order) => (
          <li key={order.id}>
            <button
              type="button"
              class="card"
              style={{ width: '100%', textAlign: 'left', padding: '0.9rem 1.1rem', display: 'flex', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}
              onClick={() => setSelectedId(order.id)}
            >
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-h)' }}>{order.customer_name}</div>
                <div class="hint">
                  {order.material}
                  {order.color ? ` · ${order.color}` : ''} · Qty {order.quantity}
                </div>
                <div class="hint" title={formatLocalDateTime(order.created_at)}>
                  {formatRelativeTime(order.created_at)} · {formatLocalDateTime(order.created_at)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 700 }}>
                  {order.quoted_price != null ? (
                    <span title="Your quoted price">{formatMoney(order.quoted_price, shop.currency)}</span>
                  ) : order.est_price_low != null && order.est_price_high != null ? (
                    <span title="Estimate">{formatMoneyRange(order.est_price_low, order.est_price_high, shop.currency)}</span>
                  ) : (
                    '—'
                  )}
                </div>
                <StatusPill status={order.status} />
              </div>
            </button>
          </li>
        ))}
      </ul>

      {selected && (
        <OrderDetail
          shop={shop}
          order={selected}
          onClose={() => setSelectedId(null)}
          onUpdated={(updated) => {
            setOrders((prev) => (prev ? prev.map((o) => (o.id === updated.id ? updated : o)) : prev))
          }}
          onDeleted={(id) => {
            setOrders((prev) => (prev ? prev.filter((o) => o.id !== id) : prev))
            setSelectedId(null)
          }}
        />
      )}
    </div>
  )
}
