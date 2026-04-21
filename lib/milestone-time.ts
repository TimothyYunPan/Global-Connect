/** `YYYY-MM` milestone window (month inputs, DB). */
const MONTH_RE = /^\d{4}-\d{2}$/

/**
 * Sort key: months offset from a virtual epoch (y * 12 + monthIndex).
 * Legacy `year` text may be `YYYY`, `YYYY-MM`, or free text containing a year.
 */
export function milestoneTimelineSortKey(raw: string | undefined): number {
  if (!raw?.trim()) return Number.MAX_SAFE_INTEGER
  const t = raw.trim()
  if (MONTH_RE.test(t)) {
    const [y, mo] = t.split("-").map(Number)
    return y * 12 + (mo - 1)
  }
  const yOnly = t.match(/^(\d{4})$/)
  if (yOnly) return parseInt(yOnly[1], 10) * 12
  const four = t.match(/\d{4}/)
  if (four) return parseInt(four[0], 10) * 12
  return Number.MAX_SAFE_INTEGER - 1
}

export function milestoneEndSortKey(startRaw: string | undefined, endRaw: string | undefined): number {
  if (endRaw?.trim() && MONTH_RE.test(endRaw.trim())) {
    const [y, mo] = endRaw.trim().split("-").map(Number)
    return y * 12 + (mo - 1)
  }
  return milestoneTimelineSortKey(startRaw)
}

export function isValidMonthField(s: string): boolean {
  return MONTH_RE.test(s.trim())
}

export function monthRangeValid(start: string, end: string): boolean {
  if (!end.trim()) return true
  if (!isValidMonthField(start) || !isValidMonthField(end)) return false
  return milestoneTimelineSortKey(start) <= milestoneTimelineSortKey(end)
}

/** Normalize legacy DB `year` text to `YYYY-MM` for month inputs. */
export function legacyYearToStartMonth(y: string | undefined): string {
  if (!y?.trim()) return ""
  const t = y.trim()
  if (MONTH_RE.test(t)) return t
  const four = t.match(/\d{4}/)
  return four ? `${four[0]}-01` : ""
}

/** Compact label e.g. `2024.06` or `2024.06–2025.03`. */
export function formatMonthRangeShort(start?: string, end?: string): string | null {
  const s = start?.trim()
  if (!s || !MONTH_RE.test(s)) return null
  const pretty = (m: string) => m.replace(/^(\d{4})-(\d{2})$/, "$1.$2")
  const e = end?.trim()
  if (!e || !MONTH_RE.test(e)) return pretty(s)
  return `${pretty(s)}–${pretty(e)}`
}
