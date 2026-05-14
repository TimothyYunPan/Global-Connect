import { addDays, isAfter } from "date-fns"
import { enUS } from "date-fns/locale"
import { formatInTimeZone, fromZonedTime } from "date-fns-tz"

/** Aligns with `AvailabilityGrid` columns and 24 slot labels. */
export const GRID_DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const
export const GRID_TIME_SLOTS = [
  "00:00", "01:00", "02:00", "03:00", "04:00", "05:00",
  "06:00", "07:00", "08:00", "09:00", "10:00", "11:00",
  "12:00", "13:00", "14:00", "15:00", "16:00", "17:00",
  "18:00", "19:00", "20:00", "21:00", "22:00", "23:00",
] as const

/** Hour (24h) start for each slot index — must match GRID_TIME_SLOTS labels. */
export const SLOT_START_HOURS_24 = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
  12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
] as const

export type GridDayName = (typeof GRID_DAY_NAMES)[number]

export type BookedSlotOccupancy = { date: string; time_slot: string }

/** One column in the 14-day rolling schedule. */
export type ScheduleColumn = {
  /** ISO date yyyy-MM-dd in mentor timezone */
  dateIso: string
  weekdayKey: GridDayName
}

const LONG_EN_TO_GRID: Record<string, GridDayName> = {
  Sunday: "Sun",
  Monday: "Mon",
  Tuesday: "Tue",
  Wednesday: "Wed",
  Thursday: "Thu",
  Friday: "Fri",
  Saturday: "Sat",
}

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

/**
 * Interprets Y-M-D + clock as wall time in `timeZone` and returns the UTC instant.
 * Do not use `new Date(y, m, d, h)` here — that uses the **runtime** (browser/Node) local zone
 * and breaks mentee UIs in a different IANA zone than the mentor listing.
 */
export function mentorWallClockToUtc(
  dateIso: string,
  hour24: number,
  minute: number,
  timeZone: string,
): Date {
  const [y, mo, d] = dateIso.split("-").map(Number)
  const wallLocalIso = `${y}-${pad2(mo)}-${pad2(d)}T${pad2(hour24)}:${pad2(minute)}:00`
  return fromZonedTime(wallLocalIso, timeZone)
}

function noonWallClockInTz(dateIso: string, timeZone: string): Date {
  return mentorWallClockToUtc(dateIso, 12, 0, timeZone)
}

/** Weekday Mon…Sun for a calendar date in the given timezone (availability pattern key). */
export function dateIsoToGridDayName(dateIso: string, timeZone: string): GridDayName {
  const zUtc = noonWallClockInTz(dateIso, timeZone)
  const longEn = formatInTimeZone(zUtc, timeZone, "EEEE", { locale: enUS })
  return LONG_EN_TO_GRID[longEn] ?? "Mon"
}

/** Next calendar date (YYYY-MM-DD) for the given weekday label (legacy booking helper). */
export function nextCalendarDateForWeekday(dayName: string): string {
  const jsDow: Record<GridDayName, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  }
  const key = dayName as GridDayName
  if (!(key in jsDow)) {
    throw new Error("Invalid day.")
  }
  const target = jsDow[key]
  const today = new Date()
  let add = (target - today.getDay() + 7) % 7
  const d = new Date(today)
  d.setDate(today.getDate() + add)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

/** YYYY-MM-DD strings for the next 14 days (rolling from “today” in `timeZone`). */
export function nextFourteenDateStringsInTimezone(timeZone: string, now: Date = new Date()): string[] {
  const dates: string[] = []
  const todayIso = formatInTimeZone(now, timeZone, "yyyy-MM-dd")
  /** Step calendar days in `timeZone` (noon anchor avoids DST midnight quirks). */
  const anchorUtc = noonWallClockInTz(todayIso, timeZone)
  for (let i = 0; i < 14; i += 1) {
    dates.push(formatInTimeZone(addDays(anchorUtc, i), timeZone, "yyyy-MM-dd"))
  }
  return dates
}

/** Calendar + weekday columns for the schedule UI. */
export function nextFourteenScheduleColumns(timeZone: string, now: Date = new Date()): ScheduleColumn[] {
  return nextFourteenDateStringsInTimezone(timeZone, now).map((dateIso) => ({
    dateIso,
    weekdayKey: dateIsoToGridDayName(dateIso, timeZone),
  }))
}

/**
 * Mentor slot indices (0–23) whose start instant falls in `viewerLocalHour` (0–23) in `viewerTz`.
 * Used to paint availability on a viewer-local 00:00–23:00 row grid.
 */
export function mentorSlotIndicesForViewerLocalHour(
  dateIso: string,
  viewerLocalHour: number,
  mentorTz: string,
  viewerTz: string,
): number[] {
  const out: number[] = []
  for (let s = 0; s < 24; s += 1) {
    const start = slotStartInstantUtc(dateIso, s, mentorTz)
    const h = Number.parseInt(formatInTimeZone(start, viewerTz, "H", { locale: enUS }), 10)
    if (h === viewerLocalHour) out.push(s)
  }
  return out
}

/** UTC instant when the slot starts in `timeZone`. */
export function slotStartInstantUtc(dateIso: string, slotIndex: number, timeZone: string): Date {
  const hour = SLOT_START_HOURS_24[slotIndex]
  if (hour === undefined) {
    throw new Error("Invalid slot index.")
  }
  return mentorWallClockToUtc(dateIso, hour, 0, timeZone)
}

/**
 * Maps a calendar hour cell from one IANA zone’s wall clock to another, preserving the UTC instant.
 * Used when mentees view the grid in device time while availability is stored in the listing timezone.
 */
export function translateWallClockSlotToTimezone(
  dateIso: string,
  slotIndex: number,
  fromTz: string,
  toTz: string,
): { dateIso: string; slotIndex: number } {
  const utc = slotStartInstantUtc(dateIso, slotIndex, fromTz)
  return {
    dateIso: formatInTimeZone(utc, toTz, "yyyy-MM-dd", { locale: enUS }),
    slotIndex: Number.parseInt(formatInTimeZone(utc, toTz, "H", { locale: enUS }), 10),
  }
}

/** True if the slot start is strictly after `now` (mentee may book). */
export function isSlotStartInFuture(
  dateIso: string,
  slotIndex: number,
  timeZone: string,
  now: Date = new Date(),
): boolean {
  const start = slotStartInstantUtc(dateIso, slotIndex, timeZone)
  return isAfter(start, now)
}

/** Booked cell match using explicit calendar date (YYYY-MM-DD). */
export function isSlotOccupiedByDate(
  dateIso: string,
  slotIndex: number,
  occupied: BookedSlotOccupancy[],
): boolean {
  if (!occupied.length) return false
  const label = GRID_TIME_SLOTS[slotIndex]
  if (!label) return false
  return occupied.some((o) => o.date === dateIso && o.time_slot === label)
}

/** @deprecated Prefer `isSlotOccupiedByDate` with explicit date column. */
export function isSlotOccupied(
  day: string,
  slotIndex: number,
  occupied: BookedSlotOccupancy[],
): boolean {
  if (!occupied.length) return false
  const dateStr = nextCalendarDateForWeekday(day)
  const label = GRID_TIME_SLOTS[slotIndex]
  if (!label) return false
  return occupied.some((o) => o.date === dateStr && o.time_slot === label)
}
