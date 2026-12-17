/**
 * Number and date formatting that follows the app language.
 * Arabic uses the Moroccan locale so digits stay Western (0-9), as on receipts and in shops.
 */
function locale(): string {
  const lang = document.documentElement.lang || 'ar'
  if (lang === 'ar') return 'ar-MA'
  if (lang === 'fr') return 'fr-MA'
  return 'en-GB'
}

export function fmtNum(n: number, maxDecimals = 0): string {
  return new Intl.NumberFormat(locale(), {
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: 0,
    numberingSystem: 'latn',
  }).format(n)
}

export function fmtMeters(n: number): string {
  return new Intl.NumberFormat(locale(), {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
    numberingSystem: 'latn',
  }).format(n)
}

/** "12 Dec" — short day and month */
export function fmtDay(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00Z` : dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC', numberingSystem: 'latn' }).format(d)
}

export function fmtFullDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00Z` : dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
    numberingSystem: 'latn',
  }).format(d)
}

/** Today as YYYY-MM-DD in the viewer's own time zone. */
export function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Parses a typed number; accepts a comma as the decimal mark (fr / ar keyboards). */
export function parseNum(value: string): number {
  const n = Number(value.replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
