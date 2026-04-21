/**
 * PostgREST / Supabase row keys are usually snake_case; guard camelCase for robustness.
 */
export function rowCancellationReason(row: unknown): string | null {
  if (!row || typeof row !== "object") return null
  const o = row as Record<string, unknown>
  const snake = o.cancellation_reason
  const camel = o.cancellationReason
  if (typeof snake === "string" && snake.trim()) return snake.trim()
  if (typeof camel === "string" && camel.trim()) return camel.trim()
  return null
}

export function rowCancelledByRaw(row: unknown): string | null {
  if (!row || typeof row !== "object") return null
  const o = row as Record<string, unknown>
  const snake = o.cancelled_by
  const camel = o.cancelledBy
  if (typeof snake === "string") return snake.trim().toLowerCase()
  if (typeof camel === "string") return camel.trim().toLowerCase()
  return null
}
