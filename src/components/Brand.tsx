/** A small drawn (not stock-art) cube mark used as the app's logo and as a shop placeholder logo. */
export function CubeMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M16 2 L29 9 V23 L16 30 L3 23 V9 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <path d="M16 2 V16 M16 16 L29 9 M16 16 L3 9 M16 16 V30" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
    </svg>
  )
}

export function Wordmark({ size = 20 }: { size?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-h)', fontWeight: 800, fontSize: size }}>
      <span style={{ color: 'var(--accent)' }}>
        <CubeMark size={size + 4} />
      </span>
      QuoteDrop
    </span>
  )
}
