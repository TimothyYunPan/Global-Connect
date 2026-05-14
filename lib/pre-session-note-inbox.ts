import type { Appointment } from "@/lib/data"

export const MENTEE_PRE_SESSION_INBOX_SUFFIX = "-mentee-pre-session-note"
export const MENTOR_PRE_SESSION_INBOX_SUFFIX = "-mentor-pre-session-note"

export function isMenteePreSessionInboxId(id: string): boolean {
  return id.endsWith(MENTEE_PRE_SESSION_INBOX_SUFFIX)
}

export function isMentorPreSessionInboxId(id: string): boolean {
  return id.endsWith(MENTOR_PRE_SESSION_INBOX_SUFFIX)
}

/** Mentor inbox: synthetic row when mentee sent a one-time session-window note. */
export function withMenteePreSessionNoteInbox(appointments: Appointment[]): Appointment[] {
  const extras: Appointment[] = []
  for (const a of appointments) {
    if (isMenteePreSessionInboxId(a.id)) continue
    const note = a.preSessionNoteMentee?.trim()
    if (!note) continue
    extras.push({
      ...a,
      id: `${a.id}${MENTEE_PRE_SESSION_INBOX_SUFFIX}`,
      type: "received",
      inboxKind: "mentee_pre_session_note",
      message: note,
      cancellationReason: null,
    })
  }
  return [...appointments, ...extras]
}

/** Mentee inbox: synthetic row when mentor sent a one-time session-window note. */
export function withMentorPreSessionNoteInbox(appointments: Appointment[]): Appointment[] {
  const extras: Appointment[] = []
  for (const a of appointments) {
    if (isMentorPreSessionInboxId(a.id)) continue
    const note = a.preSessionNoteMentor?.trim()
    if (!note) continue
    extras.push({
      ...a,
      id: `${a.id}${MENTOR_PRE_SESSION_INBOX_SUFFIX}`,
      type: "sent",
      inboxKind: "mentor_pre_session_note",
      message: note,
      cancellationReason: null,
    })
  }
  return [...appointments, ...extras]
}
