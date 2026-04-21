import type { Mentor, Milestone, MentorFocus } from "@/lib/data"
import { formatMonthRangeShort, legacyYearToStartMonth } from "@/lib/milestone-time"

/** Split textarea-style content into bullet lines (one item per non-empty line). */
export function multilineToListItems(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return []
  return raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * School / company “optional creds” are stored on each `mentor_profiles` row; only the block
 * that matches this listing’s `mentorFocus` should be shown (study → schools, career → companies).
 */
export function credentialLinesForListingFocus(
  focus: MentorFocus,
  credentialSchools: string | null | undefined,
  credentialCompanies: string | null | undefined
): { schoolLines: string[]; companyLines: string[] } {
  return {
    schoolLines: focus === "study" ? multilineToListItems(credentialSchools) : [],
    companyLines: focus === "career" ? multilineToListItems(credentialCompanies) : [],
  }
}

/** Public profile: show study-side creds merged from the study listing when the API sets `publicStudyCredentialSchools`. */
export function publicProfileSchoolLines(mentor: Mentor): string[] {
  if (mentor.publicStudyCredentialSchools !== undefined) {
    return multilineToListItems(mentor.publicStudyCredentialSchools)
  }
  return credentialLinesForListingFocus(
    mentor.mentorFocus,
    mentor.credentialSchools,
    mentor.credentialCompanies
  ).schoolLines
}

/** Public profile: show career-side creds merged from the career listing when the API sets `publicCareerCredentialCompanies`. */
export function publicProfileCompanyLines(mentor: Mentor): string[] {
  if (mentor.publicCareerCredentialCompanies !== undefined) {
    return multilineToListItems(mentor.publicCareerCredentialCompanies)
  }
  return credentialLinesForListingFocus(
    mentor.mentorFocus,
    mentor.credentialSchools,
    mentor.credentialCompanies
  ).companyLines
}

/** Month range + flag for milestone list rows. */
export function milestoneListMeta(m: Milestone): string {
  const start = (m.startMonth?.trim() || legacyYearToStartMonth(m.year) || "").trim()
  const range = formatMonthRangeShort(start, m.endMonth?.trim())
  const bits = [range, m.flag].filter(Boolean)
  return bits.join(" ")
}
