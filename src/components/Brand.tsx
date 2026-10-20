/**
 * The QuoteDrop mark: a droplet built from five stacked horizontal bars, each one wider than the
 * last — like the layer lines of a 3D print, reading bottom-up as a drop taking shape.
 */
export function DropletMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="14" y="3.5" width="4" height="3.2" rx="1.6" fill="currentColor" />
      <rect x="10.5" y="8.2" width="11" height="3.2" rx="1.6" fill="currentColor" />
      <rect x="7.5" y="12.9" width="17" height="3.2" rx="1.6" fill="currentColor" />
      <rect x="5.5" y="17.6" width="21" height="3.4" rx="1.7" fill="currentColor" />
      <rect x="4.5" y="22.5" width="23" height="6" rx="3" fill="currentColor" />
    </svg>
  )
}

export function Wordmark({ size = 20 }: { size?: number }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.45rem',
        fontFamily: 'var(--heading)',
        fontWeight: 700,
        fontSize: size,
        letterSpacing: '-0.02em',
      }}
    >
      <span style={{ color: 'var(--accent)', display: 'inline-flex' }}>
        <DropletMark size={size + 6} />
      </span>
      <span>
        <span style={{ color: 'var(--text-h)' }}>Quote</span>
        <span style={{ color: 'var(--accent)' }}>Drop</span>
      </span>
    </span>
  )
}
