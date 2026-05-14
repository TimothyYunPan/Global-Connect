import { mentorWallClockToUtc } from "@/lib/mentor-availability-slot"

/** Maps stored slot labels to their 24-hour start hour in the mentor's timezone. */
const SLOT_START_HOUR: Record<string, number> = {
  // Legacy AM/PM labels (kept for backward compatibility with existing appointments)
  "12AM": 0, "1AM": 1, "2AM": 2, "3AM": 3, "4AM": 4, "5AM": 5,
  "6AM": 6, "7AM": 7, "8AM": 8, "9AM": 9, "10AM": 10, "11AM": 11,
  "12PM": 12, "1PM": 13, "2PM": 14, "3PM": 15, "4PM": 16, "5PM": 17,
  "6PM": 18, "7PM": 19, "8PM": 20, "9PM": 21, "10PM": 22, "11PM": 23,
  // New 24h labels
  "00:00": 0, "01:00": 1, "02:00": 2, "03:00": 3, "04:00": 4, "05:00": 5,
  "06:00": 6, "07:00": 7, "08:00": 8, "09:00": 9, "10:00": 10, "11:00": 11,
  "12:00": 12, "13:00": 13, "14:00": 14, "15:00": 15, "16:00": 16, "17:00": 17,
  "18:00": 18, "19:00": 19, "20:00": 20, "21:00": 21, "22:00": 22, "23:00": 23,
}

function pad(n: number) { return String(n).padStart(2, "0") }

/**
 * Converts an appointment slot to the viewer's local timezone and returns a
 * 24-hour "HH:MM – HH:MM" string.
 *
 * Falls back to the raw label if the slot is unrecognised or timezone is invalid.
 */
export function formatAppointmentTime(
  date: string,
  timeSlot: string,
  mentorTimezone: string | null | undefined,
): string {
  // Dev slot: "DEV:<startISO>" — 1-minute duration, start time encoded in slot
  if (timeSlot.startsWith("DEV:")) {
    const startUtc = new Date(timeSlot.slice(4))
    const endUtc = new Date(startUtc.getTime() + 60_000)
    if (isNaN(startUtc.getTime())) return timeSlot
    const viewerTz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC"
    const fmt = (dt: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: viewerTz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(dt)
    return `${fmt(startUtc)} – ${fmt(endUtc)}`
  }

  const startHour = SLOT_START_HOUR[timeSlot]
  if (startHour === undefined) return timeSlot

  const mentorTz = mentorTimezone?.trim() || "UTC"
  const [y, m, d] = date.split("-").map(Number)

  try {
    const dateIso = `${y}-${pad(m)}-${pad(d)}`
    const startUtc = mentorWallClockToUtc(dateIso, startHour, 0, mentorTz)
    const endUtc = mentorWallClockToUtc(dateIso, startHour + 1, 0, mentorTz)

    // Format in the viewer's local timezone using the browser/runtime locale
    const viewerTz =
      typeof Intl !== "undefined"
        ? Intl.DateTimeFormat().resolvedOptions().timeZone
        : "UTC"

    const fmt = (dt: Date) =>
      new Intl.DateTimeFormat("en-GB", {
        timeZone: viewerTz,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(dt)

    return `${fmt(startUtc)} – ${fmt(endUtc)}`
  } catch {
    // Invalid timezone string — fall back to simple label conversion
    return `${pad(startHour)}:00 – ${pad(startHour + 1)}:00`
  }
}

/**
 * Converts an appointment slot start to the viewer's local calendar date.
 * Returns `YYYY-MM-DD` to match existing UI style.
 */
export function formatAppointmentLocalDate(
  date: string,
  timeSlot: string,
  mentorTimezone: string | null | undefined,
): string {
  const viewerTz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC"

  if (timeSlot.startsWith("DEV:")) {
    const startUtc = new Date(timeSlot.slice(4))
    if (isNaN(startUtc.getTime())) return date
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: viewerTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(startUtc)
  }

  const startHour = SLOT_START_HOUR[timeSlot]
  if (startHour === undefined) return date

  const mentorTz = mentorTimezone?.trim() || "UTC"
  const [y, m, d] = date.split("-").map(Number)

  try {
    const dateIso = `${y}-${pad(m)}-${pad(d)}`
    const startUtc = mentorWallClockToUtc(dateIso, startHour, 0, mentorTz)
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: viewerTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(startUtc)
  } catch {
    return date
  }
}

const SESSION_WINDOW_BEFORE_MS = 30 * 60 * 1000
const SESSION_WINDOW_AFTER_MS = 30 * 60 * 1000

/** Slot start in UTC, or null if label unknown. */
export function getAppointmentSlotStartUtc(
  date: string,
  timeSlot: string,
  mentorTimezone: string | null | undefined,
): Date | null {
  if (timeSlot.startsWith("DEV:")) {
    const start = new Date(timeSlot.slice(4))
    return isNaN(start.getTime()) ? null : start
  }
  const startHour = SLOT_START_HOUR[timeSlot]
  if (startHour === undefined) return null
  const mentorTz = mentorTimezone?.trim() || "UTC"
  const [y, m, d] = date.split("-").map(Number)
  try {
    const dateIso = `${y}-${pad(m)}-${pad(d)}`
    return mentorWallClockToUtc(dateIso, startHour, 0, mentorTz)
  } catch {
    return null
  }
}

/**
 * True during [slotStart − 30m, slotStart + 30m] in real time (mentor TZ wall slot).
 * DEV slots: [start − 1m, start + 2m] for faster local testing.
 */
export function isInSessionWindowMessagePeriod(
  now: Date,
  date: string,
  timeSlot: string,
  mentorTimezone: string | null | undefined,
): boolean {
  if (timeSlot.startsWith("DEV:")) {
    const start = new Date(timeSlot.slice(4))
    if (isNaN(start.getTime())) return false
    const windowStart = new Date(start.getTime() - 60_000)
    const windowEnd = new Date(start.getTime() + 120_000)
    return now >= windowStart && now <= windowEnd
  }
  const start = getAppointmentSlotStartUtc(date, timeSlot, mentorTimezone)
  if (!start) return false
  const windowStart = new Date(start.getTime() - SESSION_WINDOW_BEFORE_MS)
  const windowEnd = new Date(start.getTime() + SESSION_WINDOW_AFTER_MS)
  return now >= windowStart && now <= windowEnd
}

/**
 * Returns true once the appointment's end time (in the mentor's timezone) has passed
 * relative to the viewer's current clock.
 */
export function isAppointmentExpired(
  date: string,
  timeSlot: string,
  mentorTimezone: string | null | undefined,
  devExpiresAt?: string | null,
): boolean {
  if (devExpiresAt) return new Date(devExpiresAt) < new Date()
  // Dev slot expires 1 minute after the encoded start time
  if (timeSlot.startsWith("DEV:")) {
    const startUtc = new Date(timeSlot.slice(4))
    return new Date(startUtc.getTime() + 60_000) < new Date()
  }
  const startHour = SLOT_START_HOUR[timeSlot]
  if (startHour === undefined) return false

  const mentorTz = mentorTimezone?.trim() || "UTC"
  const [y, m, d] = date.split("-").map(Number)

  try {
    const dateIso = `${y}-${pad(m)}-${pad(d)}`
    const endUtc = mentorWallClockToUtc(dateIso, startHour + 1, 0, mentorTz)
    return endUtc < new Date()
  } catch {
    // Fallback: treat date as local
    const endTime = new Date(y, m - 1, d, startHour + 1, 0, 0)
    return endTime < new Date()
  }
}
