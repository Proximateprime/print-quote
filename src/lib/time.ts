const RTF = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

/** "3 hours ago" style relative time for a given ISO timestamp (relative to referenceMs). */
export function formatRelativeTime(iso: string, referenceMs?: number): string {
  const then = new Date(iso).getTime()
  const now = referenceMs ?? Date.now()
  const diffSeconds = (then - now) / 1000
  for (const [unit, secondsInUnit] of UNITS) {
    if (Math.abs(diffSeconds) >= secondsInUnit) {
      return RTF.format(Math.round(diffSeconds / secondsInUnit), unit)
    }
  }
  return RTF.format(Math.round(diffSeconds / 1), 'second')
}

export function formatLocalDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

/** A YYYY-MM-DD date (no time zone) as "Dec 24, 2026"; anything else is returned as is. */
export function formatPlainDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return ymd
  // Build it as a local date so it never shifts a day in time zones west of UTC.
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.toLocaleDateString(undefined, { dateStyle: 'medium' })
}
