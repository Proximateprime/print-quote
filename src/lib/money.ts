/** Money formatting and rounding helpers shared by pricing, UI and tests. */

/** Round to 2 decimal places using standard half-up rounding on cents. */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Format a number as currency using Intl.NumberFormat for the given ISO currency code. */
export function formatMoney(value: number, currency: string, locale = 'en-US'): string {
  const safeValue = Number.isFinite(value) ? value : 0
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(safeValue)
  } catch {
    // Unknown/invalid currency code — fall back to a plain 2-decimal number with the code prefixed.
    return `${currency} ${safeValue.toFixed(2)}`
  }
}

/** Format a range like "$12.00–$15.00", collapsing to a single value when low === high. */
export function formatMoneyRange(low: number, high: number, currency: string, locale = 'en-US'): string {
  const lowStr = formatMoney(low, currency, locale)
  if (roundMoney(low) === roundMoney(high)) return lowStr
  const highStr = formatMoney(high, currency, locale)
  return `${lowStr}–${highStr}`
}
