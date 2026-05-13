import type { Appointment } from "@/lib/data"
import { isAppointmentExpired } from "@/lib/appointment-time"

/** Keep bell items bounded — older upcoming sessions stay on the dashboard only. */
const RECENT_MENTOR_BOOKING_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Mentor-side bell / inbox: a mentee booked an upcoming confirmed slot (creation within recent window).
 */
export function isMentorNewBookingInboxItem(
  a: Appointment,
  nowMs: number = Date.now(),
): boolean {
  if (a.type !== "received" || a.status !== "confirmed" || a.inboxKind) return false
  if (isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)) return false
  if (!a.createdAt) return true
  const created = Date.parse(a.createdAt)
  if (Number.isNaN(created)) return true
  return nowMs - created < RECENT_MENTOR_BOOKING_MS
}
