import { dateIsoToGridDayName, nextFourteenDateStringsInTimezone } from "@/lib/mentor-availability-slot"

/** Legacy: `mentor_availability_slots.day` and 7-column UI. */
export const AVAILABILITY_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const
export const AVAILABILITY_SLOT_COUNT = 8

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
    out[d] = Array.from({ length: AVAILABILITY_SLOT_COUNT }, () => false)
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
    if (!Array.isArray(row) || row.length !== AVAILABILITY_SLOT_COUNT) return false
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
      ? [...pattern]
      : Array.from({ length: AVAILABILITY_SLOT_COUNT }, () => false)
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
    grid[d] = Array.from({ length: AVAILABILITY_SLOT_COUNT }, () => false)
  }

  const weekly = rows.filter((r) => r.calendar_date == null && r.day)
  const dated = rows.filter((r) => r.calendar_date != null)

  for (const r of weekly) {
    const dayKey = r.day as string
    for (const dateIso of dates) {
      if (dateIsoToGridDayName(dateIso, tz) === dayKey) {
        if (r.slot_index >= 0 && r.slot_index < AVAILABILITY_SLOT_COUNT) {
          grid[dateIso][r.slot_index] = Boolean(r.is_available)
        }
      }
    }
  }

  for (const r of dated) {
    const ds =
      typeof r.calendar_date === "string" ? r.calendar_date.trim().slice(0, 10) : ""
    if (!ISO_DATE.test(ds) || !grid[ds]) continue
    if (r.slot_index >= 0 && r.slot_index < AVAILABILITY_SLOT_COUNT) {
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
  const empty = createEmptyRollingDateAvailability(timeZone, now)
  if (!raw || typeof raw !== "object") return empty
  const keys = Object.keys(raw)
  if (keys.length === 0) return empty

  const allIso = keys.every((k) => ISO_DATE.test(k))
  if (allIso) {
    for (const d of Object.keys(empty)) {
      const row = raw[d]
      if (Array.isArray(row) && row.length === AVAILABILITY_SLOT_COUNT) {
        empty[d] = [...row]
      }
    }
    return empty
  }

  return expandWeeklyAvailabilityToRollingDates(raw as Record<string, boolean[]>, timeZone, now)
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
