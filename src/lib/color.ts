/** Hex color helpers used to adapt the UI to each seller's brand color. */

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const int = parseInt(m[1], 16)
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255]
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (c: number) => Math.max(0, Math.min(255, Math.round(c)))
  return `#${[r, g, b].map((c) => clamp(c).toString(16).padStart(2, '0')).join('')}`
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG contrast ratio (1 to 21) between two hex colors. Invalid hex inputs are treated as mid-gray. */
export function contrastRatio(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA) ?? [128, 128, 128]
  const b = hexToRgb(hexB) ?? [128, 128, 128]
  const la = relativeLuminance(a) + 0.05
  const lb = relativeLuminance(b) + 0.05
  return la > lb ? la / lb : lb / la
}

/** Picks whichever of darkText/lightText has the better contrast against backgroundHex. */
export function contrastTextColor(backgroundHex: string, darkText = '#14213D', lightText = '#ffffff'): string {
  const whiteRatio = contrastRatio(backgroundHex, lightText)
  const darkRatio = contrastRatio(backgroundHex, darkText)
  return whiteRatio >= darkRatio ? lightText : darkText
}

/** Darkens a hex color toward black by the given fraction (0..1), for hover states. */
export function darken(hex: string, amount = 0.15): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  const [r, g, b] = rgb
  return rgbToHex(r * (1 - amount), g * (1 - amount), b * (1 - amount))
}

/** Mixes a hex color toward white by the given fraction (0..1), for light background tints. */
export function tint(hex: string, amount = 0.88): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  const [r, g, b] = rgb
  return rgbToHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount)
}
