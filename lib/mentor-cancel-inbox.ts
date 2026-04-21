import type { Appointment } from "@/lib/data"

export const MENTOR_CANCEL_INBOX_ID_SUFFIX = "-mentor-cancel-notice"

export function isMentorCancelInboxId(id: string): boolean {
  return id.endsWith(MENTOR_CANCEL_INBOX_ID_SUFFIX)
}

/** Duplicate rows so mentor cancellations appear under type `received` for mentees. */
export function withMentorCancellationInbox(appointments: Appointment[]): Appointment[] {
  const extras: Appointment[] = []
  for (const a of appointments) {
    if (!shouldShowMentorCancelInbox(a)) continue
    extras.push({
      ...a,
      id: `${a.id}${MENTOR_CANCEL_INBOX_ID_SUFFIX}`,
      type: "received",
      inboxKind: "mentor_cancelled",
    })
  }
  return [...appointments, ...extras]
}

function shouldShowMentorCancelInbox(a: Appointment): boolean {
  if (isMentorCancelInboxId(a.id)) return false
  if (a.status !== "cancelled") return false
  /** Only exclude when we know the mentee initiated cancel; otherwise show (mentor cancel or unknown attribution). */
  return a.cancelledBy !== "mentee"
}
