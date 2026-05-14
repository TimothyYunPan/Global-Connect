import { formatInTimeZone } from "date-fns-tz"
import { enUS } from "date-fns/locale"
import {
  GRID_TIME_SLOTS,
  dateIsoToGridDayName,
  nextFourteenDateStringsInTimezone,
  slotStartInstantUtc,
} from "@/lib/mentor-availability-slot"

/** Legacy: `mentor_availability_slots.day` and 7-column UI. */
export const AVAILABILITY_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const
/** Weekly onboarding template: 8 blocks per weekday (legacy; expanded to hourly grid on save). */
export const AVAILABILITY_SLOT_COUNT = 8

/** Rolling 14-day grid: hourly slots, aligned with `GRID_TIME_SLOTS` / DB `slot_index` 0–23. */
export const ROLLING_GRID_SLOT_COUNT = GRID_TIME_SLOTS.length

/** Map legacy 8-slot day pattern → 24 hourly booleans (each legacy slot covers 3 consecutive hours). */
export function expandWeeklyEightSlotsToHourlyGrid(pattern: boolean[]): boolean[] {
  const out = Array.from({ length: ROLLING_GRID_SLOT_COUNT }, () => false)
  for (let i = 0; i < AVAILABILITY_SLOT_COUNT; i++) {
    const v = Boolean(pattern[i])
    for (let h = 0; h < 3; h++) {
      const idx = i * 3 + h
      if (idx < ROLLING_GRID_SLOT_COUNT) out[idx] = v
    }
  }
  return out
}

/** Normalize a stored day row to exactly `ROLLING_GRID_SLOT_COUNT` entries for the UI / PATCH. */
export function normalizeRollingDayRow(row: boolean[] | undefined): boolean[] {
  return Array.from({ length: ROLLING_GRID_SLOT_COUNT }, (_, i) =>
    typeof row?.[i] === "boolean" ? row[i] : false,
  )
}

/** True if every date row matches (union of keys; missing row = all false). */
export function availabilityGridsEqual(
  a: Record<string, boolean[]>,
  b: Record<string, boolean[]>,
): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of keys) {
    const ra = normalizeRollingDayRow(a[k])
    const rb = normalizeRollingDayRow(b[k])
    for (let i = 0; i < ROLLING_GRID_SLOT_COUNT; i++) {
      if (ra[i] !== rb[i]) return false
    }
  }
  return true
}

export function createEmptyAvailability(): Record<string, boolean[]> {
  const a: Record<string, boolean[]> = {}
  for (const day of AVAILABILITY_DAYS) {
    a[day] = Array.from({ length: AVAILABILITY_SLOT_COUNT }, () => false)
  }
  return a
}

/** Keys: `yyyy-MM-dd` for the next 14 local days in `timeZone` (mentor wall clock). */
export function createEmptyRollingDateAvailability(
  timeZone: string,
  now: Date = new Date(),
): Record<string, boolean[]> {
  const out: Record<string, boolean[]> = {}
  for (const d of nextFourteenDateStringsInTimezone(timeZone, now)) {
    out[d] = Array.from({ length: ROLLING_GRID_SLOT_COUNT }, () => false)
  }
  return out
}

export function isWeeklyAvailabilityPayload(
  availability: Record<string, boolean[]>,
): availability is Record<string, boolean[]> {
  if (!availability || typeof availability !== "object") return false
  const keys = new Set(Object.keys(availability))
  if (keys.size !== AVAILABILITY_DAYS.length) return false
  for (const day of AVAILABILITY_DAYS) {
    if (!keys.has(day)) return false
    const row = availability[day]
    if (!Array.isArray(row) || row.length !== AVAILABILITY_SLOT_COUNT) return false
    if (!row.every((x) => typeof x === "boolean")) return false
  }
  return true
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isDateKeyedAvailabilityPayload(
  availability: Record<string, boolean[]>,
): availability is Record<string, boolean[]> {
  if (!availability || typeof availability !== "object") return false
  const keys = Object.keys(availability)
  if (keys.length === 0) return false
  for (const k of keys) {
    if (!ISO_DATE.test(k)) return false
    const row = availability[k]
    if (
      !Array.isArray(row) ||
      (row.length !== ROLLING_GRID_SLOT_COUNT && row.length !== AVAILABILITY_SLOT_COUNT)
    ) {
      return false
    }
    if (!row.every((x) => typeof x === "boolean")) return false
  }
  return true
}

/** Onboarding accepts weekly pattern; dashboard PATCH sends calendar dates only. */
export function isValidAvailabilityPayload(
  availability: Record<string, boolean[]>,
): availability is Record<string, boolean[]> {
  return isWeeklyAvailabilityPayload(availability) || isDateKeyedAvailabilityPayload(availability)
}

/** Expand Mon–Sun template into the next 14 calendar dates (mentor timezone). */
export function expandWeeklyAvailabilityToRollingDates(
  weekly: Record<string, boolean[]>,
  timeZone: string,
  now: Date = new Date(),
): Record<string, boolean[]> {
  const dates = nextFourteenDateStringsInTimezone(timeZone, now)
  const out: Record<string, boolean[]> = {}
  for (const dateIso of dates) {
    const wd = dateIsoToGridDayName(dateIso, timeZone)
    const pattern = weekly[wd]
    out[dateIso] = pattern
      ? expandWeeklyEightSlotsToHourlyGrid(pattern)
      : Array.from({ length: ROLLING_GRID_SLOT_COUNT }, () => false)
  }
  return out
}

export type MentorAvailabilitySlotRow = {
  day?: string | null
  calendar_date?: string | null
  slot_index: number
  is_available: boolean
}

/**
 * Merge DB rows into a 14-day rolling grid for the mentor UI.
 * Legacy weekday rows apply to every matching weekday column; dated rows override.
 */
export function mergeAvailabilityRowsForRollingWindow(
  rows: MentorAvailabilitySlotRow[],
  mentorTimezone: string,
  now: Date = new Date(),
): Record<string, boolean[]> {
  const tz = mentorTimezone.trim() || "UTC"
  const dates = nextFourteenDateStringsInTimezone(tz, now)
  const grid: Record<string, boolean[]> = {}
  for (const d of dates) {
    grid[d] = Array.from({ length: ROLLING_GRID_SLOT_COUNT }, () => false)
  }

  const weekly = rows.filter((r) => r.calendar_date == null && r.day)
  const dated = rows.filter((r) => r.calendar_date != null)

  /** Dated hourly rows from the dashboard replace legacy weekly templates — do not merge both or TZ remaps ghost “previous calendar day” opens. */
  if (dated.length === 0) {
    for (const r of weekly) {
      const dayKey = r.day as string
      for (const dateIso of dates) {
        if (dateIsoToGridDayName(dateIso, tz) !== dayKey) continue
        if (r.slot_index < 0 || r.slot_index >= AVAILABILITY_SLOT_COUNT) continue
        const idx = r.slot_index
        /** Legacy weekly slots are 8 blocks/day; expand each to 3 consecutive hours on the hourly grid. */
        for (let h = 0; h < 3; h++) {
          const hourIdx = idx * 3 + h
          if (hourIdx < ROLLING_GRID_SLOT_COUNT) {
            grid[dateIso][hourIdx] = Boolean(r.is_available)
          }
        }
      }
    }
  }

  for (const r of dated) {
    const ds =
      typeof r.calendar_date === "string" ? r.calendar_date.trim().slice(0, 10) : ""
    if (!ISO_DATE.test(ds) || !grid[ds]) continue
    if (r.slot_index >= 0 && r.slot_index < ROLLING_GRID_SLOT_COUNT) {
      grid[ds][r.slot_index] = Boolean(r.is_available)
    }
  }

  return grid
}

/** Normalize GET payloads: dated keys, or legacy weekday keys → rolling date grid. */
export function normalizeAvailabilityFromApi(
  raw: Record<string, boolean[]> | undefined,
  timeZone: string,
  now: Date = new Date(),
): Record<string, boolean[]> {
  if (!raw || typeof raw !== "object") {
    return createEmptyRollingDateAvailability(timeZone, now)
  }
  const keys = Object.keys(raw)
  if (keys.length === 0) {
    return createEmptyRollingDateAvailability(timeZone, now)
  }

  const allIso = keys.every((k) => ISO_DATE.test(k))
  if (allIso) {
    const rollingDates = nextFourteenDateStringsInTimezone(timeZone, now)
    const dateKeys = new Set([...rollingDates, ...keys.filter((k) => ISO_DATE.test(k))])
    const sortedDates = [...dateKeys].sort()
    const out: Record<string, boolean[]> = {}
    for (const d of sortedDates) {
      out[d] = Array.from({ length: ROLLING_GRID_SLOT_COUNT }, () => false)
    }
    for (const d of sortedDates) {
      const row = raw[d]
      if (!Array.isArray(row)) continue
      if (row.length === ROLLING_GRID_SLOT_COUNT) {
        out[d] = [...row]
      } else if (row.length === AVAILABILITY_SLOT_COUNT) {
        out[d] = expandWeeklyEightSlotsToHourlyGrid(row as boolean[])
      }
    }
    return out
  }

  return expandWeeklyAvailabilityToRollingDates(raw as Record<string, boolean[]>, timeZone, now)
}

/**
 * Re-express open hourly slots from `fromTz` wall dates/hours to `toTz`, preserving each slot's UTC start instant.
 * Used when the mentor changes listing timezone so "8am Taipei" becomes the correct local hour in New York, etc.
 */
export function remapOpenHourlyAvailabilityToTimezone(
  sourceGrid: Record<string, boolean[]>,
  fromTz: string,
  toTz: string,
  now: Date = new Date(),
): Record<string, boolean[]> {
  const from = fromTz.trim() !== "" ? fromTz.trim() : "UTC"
  const to = toTz.trim() !== "" ? toTz.trim() : "UTC"
  const out = createEmptyRollingDateAvailability(to, now)
  if (from === to) {
    const allowed = new Set(Object.keys(out))
    for (const [d, row] of Object.entries(sourceGrid)) {
      if (!allowed.has(d)) continue
      const n = normalizeRollingDayRow(row)
      for (let i = 0; i < ROLLING_GRID_SLOT_COUNT; i += 1) {
        if (n[i]) out[d][i] = true
      }
    }
    return out
  }
  const allowedTo = new Set(nextFourteenDateStringsInTimezone(to, now))
  const allowedFrom = new Set(nextFourteenDateStringsInTimezone(from, now))
  for (const [dateIso, row] of Object.entries(sourceGrid)) {
    if (!allowedFrom.has(dateIso)) continue
    const slots = normalizeRollingDayRow(row)
    for (let slotIndex = 0; slotIndex < ROLLING_GRID_SLOT_COUNT; slotIndex += 1) {
      if (!slots[slotIndex]) continue
      const utc = slotStartInstantUtc(dateIso, slotIndex, from)
      const dateNew = formatInTimeZone(utc, to, "yyyy-MM-dd", { locale: enUS })
      const hourNew = Number.parseInt(formatInTimeZone(utc, to, "H", { locale: enUS }), 10)
      if (!Number.isFinite(hourNew) || hourNew < 0 || hourNew >= ROLLING_GRID_SLOT_COUNT) continue
      if (!allowedTo.has(dateNew)) continue
      if (!out[dateNew]) {
        out[dateNew] = Array.from({ length: ROLLING_GRID_SLOT_COUNT }, () => false)
      }
      out[dateNew][hourNew] = true
    }
  }
  return out
}

/** @deprecated Prefer `mergeAvailabilityRowsForRollingWindow`. */
export function mergeSlotsIntoAvailability(
  slots: Array<{ day: string; slot_index: number; is_available: boolean }>,
): Record<string, boolean[]> {
  const grid = createEmptyAvailability()
  for (const s of slots) {
    if (
      grid[s.day] &&
      typeof s.slot_index === "number" &&
      s.slot_index >= 0 &&
      s.slot_index < AVAILABILITY_SLOT_COUNT
    ) {
      grid[s.day][s.slot_index] = Boolean(s.is_available)
    }
  }
  return grid
}
