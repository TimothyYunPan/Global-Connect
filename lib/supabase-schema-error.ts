/** PostgREST schema cache vs Postgres direct error when a column is missing from the DB. */
export function isSupabaseMissingColumn(
  error: { message?: string } | null | undefined,
  column: string
): boolean {
  const m = error?.message ?? ""
  if (!column || !m.includes(column)) return false

  return (
    m.includes("schema cache") ||
    m.includes("Could not find") ||
    /\bdoes not exist\b/i.test(m)
  )
}

/** `mentor_milestones.start_month` / `end_month` — migration `20260417120000_mentor_milestones_start_end_month.sql`. */
export function isSupabaseMissingMilestoneMonthColumns(error: { message?: string } | null | undefined): boolean {
  return isSupabaseMissingColumn(error, "end_month") || isSupabaseMissingColumn(error, "start_month")
}

/** `mentor_profiles` optional identity / credential text columns — migrations `20260419120000_*` / `20260421121500_*`. */
export function isSupabaseMissingMentorCredentialColumns(
  error: { message?: string } | null | undefined
): boolean {
  return (
    isSupabaseMissingColumn(error, "identity_status") ||
    isSupabaseMissingColumn(error, "credential_schools") ||
    isSupabaseMissingColumn(error, "credential_companies")
  )
}
