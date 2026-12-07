import type { InputHTMLAttributes } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'

/** "1,5" and "1.5" both read as 1.5; an empty or unreadable field reads as NaN so validation can flag it. */
export function parseNumberText(text: string): number {
  const t = text.trim().replace(',', '.')
  if (t === '' || t === '-' || t === '.') return Number.NaN
  const n = Number(t)
  return Number.isFinite(n) ? n : Number.NaN
}

function formatNumber(n: number): string {
  return Number.isFinite(n) ? String(n) : ''
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onInput' | 'type'>

/**
 * A number box that keeps what the seller is typing. A plain controlled <input type="number">
 * wiped "1." back to 0 mid-keystroke and turned a cleared box into 0; this keeps the text as
 * typed, sends a number up as soon as it reads as one, and sends NaN while it's empty.
 */
export function NumberField({
  value,
  onValue,
  integer = false,
  ...rest
}: InputProps & { value: number; onValue: (n: number) => void; integer?: boolean }) {
  const [text, setText] = useState(() => formatNumber(value))
  const focused = useRef(false)

  // Follow outside changes (a preset, a reset after save) unless the seller is mid-edit here.
  useEffect(() => {
    if (!focused.current) setText(formatNumber(value))
  }, [value])

  return (
    <input
      {...rest}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      value={text}
      onFocus={(e) => {
        focused.current = true
        rest.onFocus?.(e)
      }}
      onBlur={(e) => {
        focused.current = false
        setText(formatNumber(value))
        rest.onBlur?.(e)
      }}
      onInput={(e) => {
        const t = (e.target as HTMLInputElement).value
        setText(t)
        onValue(parseNumberText(t))
      }}
    />
  )
}
