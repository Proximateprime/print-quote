import { useEffect, useState } from 'preact/hooks'
import QRCode from 'qrcode'
import type { Shop } from '../../lib/types'
import { UnpublishedNotice } from './UnpublishedNotice'

export function ShareTab({ shop }: { shop: Shop }) {
  const url = `${location.origin}/s/${shop.slug}`
  const [svg, setSvg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    QRCode.toString(url, { type: 'svg', margin: 1, width: 220, color: { dark: '#10131a', light: '#ffffff' } })
      .then((s) => {
        if (!cancelled) setSvg(s)
      })
      .catch(() => {
        if (!cancelled) setSvg(null)
      })
    return () => {
      cancelled = true
    }
  }, [url])

  function copyLink() {
    // Clipboard access can be blocked (older browsers, http); select the text so it can be copied by hand.
    const fallback = () => window.prompt('Copy your quote link:', url)
    if (!navigator.clipboard) return fallback()
    navigator.clipboard.writeText(url).then(
      () => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      },
      fallback,
    )
  }

  return (
    <div class="card card-pad" style={{ textAlign: 'center' }}>
      <h3 style={{ marginTop: 0 }}>Your quote link</h3>
      <p class="hint">Put this in your Instagram, TikTok or Etsy bio.</p>
      <UnpublishedNotice shop={shop} />

      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        <code style={{ fontSize: '1rem' }}>{url}</code>
        <button type="button" class="btn btn-secondary btn-sm" onClick={copyLink}>
          {copied ? 'Copied.' : 'Copy link'}
        </button>
        <a class="btn btn-secondary btn-sm" href={`/s/${shop.slug}`} target="_blank" rel="noreferrer">
          Open my page
        </a>
      </div>

      {svg && (
        <div
          style={{ display: 'inline-block', padding: '1rem', background: '#fff', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
      {svg && (
        <div style={{ marginTop: '0.75rem' }}>
          <a
            class="btn btn-secondary btn-sm"
            href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
            download={`${shop.slug}-quote-qr.svg`}
          >
            Download QR code
          </a>
          <p class="hint" style={{ marginTop: '0.4rem' }}>A sharp SVG file that prints cleanly at any size.</p>
        </div>
      )}

      <div style={{ textAlign: 'left', maxWidth: 480, margin: '1.5rem auto 0' }}>
        <h4>Tips for sharing</h4>
        <ul style={{ color: 'var(--text-dim)' }}>
          <li>Add the link to your Instagram bio or TikTok profile link.</li>
          <li>Pin a post or story highlight that explains how quotes work.</li>
          <li>When a customer DMs you for a price, just send them the link.</li>
          <li>Print the QR code on a business card or table sign at markets/craft fairs.</li>
        </ul>
      </div>
    </div>
  )
}
