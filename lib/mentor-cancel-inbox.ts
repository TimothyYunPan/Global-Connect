import type { Appointment } from "@/lib/data"
import { isFinishedStatus } from "@/lib/appointment-status"

export const MENTOR_CANCEL_INBOX_ID_SUFFIX = "-mentor-cancel-notice"
export const MENTEE_CANCEL_INBOX_ID_SUFFIX = "-mentee-cancel-notice"

export function isMentorCancelInboxId(id: string): boolean {
  return id.endsWith(MENTOR_CANCEL_INBOX_ID_SUFFIX)
}

export function isMenteeCancelInboxId(id: string): boolean {
  return id.endsWith(MENTEE_CANCEL_INBOX_ID_SUFFIX)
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

/** Duplicate rows so mentee cancellations appear as a notification for mentors. */
export function withMenteeCancellationInbox(appointments: Appointment[]): Appointment[] {
  const extras: Appointment[] = []
  for (const a of appointments) {
    if (isMenteeCancelInboxId(a.id)) continue
    if (a.status !== "cancelled") continue
    if (a.cancelledBy !== "mentee") continue
    extras.push({
      ...a,
      id: `${a.id}${MENTEE_CANCEL_INBOX_ID_SUFFIX}`,
      inboxKind: "mentee_cancelled",
    })
  }
  return [...appointments, ...extras]
}

export const THANK_YOU_INBOX_ID_SUFFIX = "-thank-you-notice"

export function isThankYouInboxId(id: string): boolean {
  return id.endsWith(THANK_YOU_INBOX_ID_SUFFIX)
}

/** Duplicate completed rows so mentor sees a thank-you notification in their inbox.
 *  Only fires when the mentee actually submitted a non-empty note. */
export function withThankYouInbox(appointments: Appointment[]): Appointment[] {
  const extras: Appointment[] = []
  for (const a of appointments) {
    if (isThankYouInboxId(a.id)) continue
    if (!isFinishedStatus(a.status)) continue
    // Trigger when mentee confirmed (alone) OR both parties confirmed
    if (a.completedBy !== "mentee" && a.completedBy !== "both") continue
    // Only notify when the mentee actually wrote something
    if (!a.thankYouNote?.trim()) continue
    extras.push({
      ...a,
      id: `${a.id}${THANK_YOU_INBOX_ID_SUFFIX}`,
      inboxKind: "thank_you_received",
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
