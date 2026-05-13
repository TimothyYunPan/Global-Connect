import type { Appointment } from "@/lib/data"

/** Session is closed (time passed / confirmed outcome), including no-shows. DB uses `finished`; `completed` is legacy. */
export function isFinishedStatus(status: string): boolean {
  return status === "finished" || status === "completed"
}

/**
 * Stats / badges: session closed as "took place" — not a no-show.
 * Includes legacy rows where `completed_by` is null, `mentee`, or `both` (older DB / bilateral flow),
 * not only `mentor`. New write path still sets `completed_by` from mentor actions only.
 */
export function isActuallyCompletedSession(
  a: Pick<Appointment, "status" | "completedBy">,
): boolean {
  if (!isFinishedStatus(a.status)) return false
  return a.completedBy !== "no_show"
}
