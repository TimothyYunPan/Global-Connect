import {
  appointments as fallbackAppointments,
  mentors as fallbackMentors,
  type Appointment,
  type Mentor,
  type MentorFocus,
} from "@/lib/data"
import { legacyYearToStartMonth } from "@/lib/milestone-time"
import { getSupabaseAdminClient } from "@/lib/supabase/admin"
import {
  isSupabaseMissingColumn,
  isSupabaseMissingMentorCredentialColumns,
  isSupabaseMissingMilestoneMonthColumns,
} from "@/lib/supabase-schema-error"
import { mergeAvailabilityRowsForRollingWindow } from "@/lib/mentor-availability-grid"

type MentorProfileRow = {
  id: string
  profile_id: string
  title: string
  title_zh: string | null
  company: string
  origin: string
  origin_flag: string
  destination: string
  destination_flag: string
  industry: string
  timezone: string
  rating: number | string
  sessions_count: number
  is_active: boolean
  is_verified: boolean
  mentor_focus?: string | null
  identity_status?: string | null
  credential_schools?: string | null
  credential_companies?: string | null
  preferred_meeting_platform?: string | null
  profiles: {
    full_name: string
    full_name_zh: string | null
    bio: string | null
    bio_zh: string | null
  } | null
}

type MentorMilestoneRow = {
  mentor_profile_id: string
  sort_order: number
  type: "origin" | "education" | "destination" | "career"
  label: string
  flag: string | null
  year: string | null
  /** Present after migration `20260417120000_mentor_milestones_start_end_month.sql`. */
  start_month?: string | null
  end_month?: string | null
}

type MentorLanguageRow = {
  mentor_profile_id: string
  language: string
}

type MentorTagRow = {
  mentor_profile_id: string
  tag: string
  tag_zh: string | null
}

type MentorAvailabilityRow = {
  mentor_profile_id: string
  day: string | null
  calendar_date?: string | null
  slot_index: number
  is_available: boolean
}

function buildMentorRecords({
  mentorProfiles,
  milestones,
  languages,
  tags,
  availability,
}: {
  mentorProfiles: MentorProfileRow[]
  milestones: MentorMilestoneRow[]
  languages: MentorLanguageRow[]
  tags: MentorTagRow[]
  availability: MentorAvailabilityRow[]
}): Mentor[] {
  return mentorProfiles.map((row) => {
    const profileName = row.profiles?.full_name ?? "Unknown Mentor"
    const profileNameZh = row.profiles?.full_name_zh ?? profileName
    const profileBio = row.profiles?.bio ?? ""
    const profileBioZh = row.profiles?.bio_zh ?? profileBio

    const slotRows = availability
      .filter((a) => a.mentor_profile_id === row.id)
      .map((a) => ({
        day: a.day,
        calendar_date: a.calendar_date ?? null,
        slot_index: a.slot_index,
        is_available: a.is_available,
      }))
    const mentorAvailability = mergeAvailabilityRowsForRollingWindow(
      slotRows,
      typeof row.timezone === "string" && row.timezone.trim() !== "" ? row.timezone.trim() : "UTC",
    )

    return {
      id: row.id,
      name: profileName,
      nameZh: profileNameZh,
      avatar: "",
      title: row.title,
      titleZh: row.title_zh ?? row.title,
      company: row.company,
      bio: profileBio,
      bioZh: profileBioZh,
      origin: row.origin,
      originFlag: row.origin_flag,
      destination: row.destination,
      destinationFlag: row.destination_flag,
      industry: row.industry,
      languages: languages
        .filter((l) => l.mentor_profile_id === row.id)
        .map((l) => l.language),
      tags: tags.filter((t) => t.mentor_profile_id === row.id).map((t) => t.tag),
      tagsZh: tags
        .filter((t) => t.mentor_profile_id === row.id)
        .map((t) => t.tag_zh ?? t.tag),
      milestones: milestones
        .filter((m) => m.mentor_profile_id === row.id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((m) => {
          const start =
            (m.start_month?.trim() || legacyYearToStartMonth(m.year ?? undefined) || "").trim() || undefined
          const end = m.end_month?.trim() || undefined
          return {
            type: m.type,
            label: m.label,
            flag: m.flag ?? undefined,
            year: m.year ?? undefined,
            startMonth: start,
            endMonth: end,
          }
        }),
      availability: mentorAvailability,
      timezone: row.timezone,
      rating: Number(row.rating),
      sessions: row.sessions_count,
      active: row.is_active,
      verified: row.is_verified,
      mentorFocus: row.mentor_focus === "career" ? "career" : "study",
      identityStatus: row.identity_status ?? null,
      credentialSchools: row.credential_schools ?? null,
      credentialCompanies: row.credential_companies ?? null,
      preferredMeetingPlatform:
        row.preferred_meeting_platform === "zoom" ? "zoom" : "google_meet",
    }
  })
}

export async function fetchMentorsFromDatabase(
  limit?: number,
  lane: MentorFocus | "all" = "all"
): Promise<Mentor[]> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) {
    let list = fallbackMentors
    if (lane === "study" || lane === "career") {
      list = list.filter((m) => m.mentorFocus === lane)
    }
    return typeof limit === "number" ? list.slice(0, limit) : list
  }

  const selectWithFocus =
    "id,profile_id,title,title_zh,company,origin,origin_flag,destination,destination_flag,industry,timezone,rating,sessions_count,is_active,is_verified,mentor_focus,identity_status,credential_schools,credential_companies,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"
  const selectLegacy =
    "id,profile_id,title,title_zh,company,origin,origin_flag,destination,destination_flag,industry,timezone,rating,sessions_count,is_active,is_verified,identity_status,credential_schools,credential_companies,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"

  let mentorsQuery = supabase.from("mentor_profiles").select(selectWithFocus).eq("is_active", true).order("sessions_count", {
    ascending: false,
  })

  if (lane === "study" || lane === "career") {
    mentorsQuery = mentorsQuery.eq("mentor_focus", lane)
  }

  if (typeof limit === "number") {
    mentorsQuery = mentorsQuery.limit(limit)
  }

  const primary = await mentorsQuery
  let mentorProfilesData: MentorProfileRow[] | null =
    (primary.data as MentorProfileRow[] | null) ?? null
  let mentorsError = primary.error

  if (mentorsError && isSupabaseMissingColumn(mentorsError, "mentor_focus")) {
    let legacyQuery = supabase.from("mentor_profiles").select(selectLegacy).eq("is_active", true).order("sessions_count", {
      ascending: false,
    })
    if (typeof limit === "number") {
      legacyQuery = legacyQuery.limit(limit)
    }
    const r = await legacyQuery
    mentorProfilesData = (r.data as MentorProfileRow[] | null) ?? null
    mentorsError = r.error

    // Without `mentor_focus`, rows default to study in buildMentorRecords; career lane cannot be distinguished — hide listings on career Discover until migration.
    if (!mentorsError && mentorProfilesData?.length && lane === "career") {
      mentorProfilesData = []
    }
  }

  if (mentorsError || !mentorProfilesData?.length) {
    return typeof limit === "number" ? fallbackMentors.slice(0, limit) : fallbackMentors
  }

  const mentorProfiles = mentorProfilesData
  const mentorIds = mentorProfiles.map((m: MentorProfileRow) => m.id)

  const milestoneSelectFull =
    "mentor_profile_id,sort_order,type,label,flag,year,start_month,end_month"
  const milestoneSelectLegacy = "mentor_profile_id,sort_order,type,label,flag,year"

  let milestonesFirst = await supabase.from("mentor_milestones").select(milestoneSelectFull).in("mentor_profile_id", mentorIds)
  let milestonesData = milestonesFirst.data
  let milestonesErr = milestonesFirst.error

  if (milestonesErr && isSupabaseMissingMilestoneMonthColumns(milestonesErr)) {
    const milestonesSecond = await supabase
      .from("mentor_milestones")
      .select(milestoneSelectLegacy)
      .in("mentor_profile_id", mentorIds)
    milestonesData = milestonesSecond.data as typeof milestonesData
    milestonesErr = milestonesSecond.error
  }

  if (milestonesErr) {
    return typeof limit === "number" ? fallbackMentors.slice(0, limit) : fallbackMentors
  }

  const [{ data: languages }, { data: tags }, { data: availability }] = await Promise.all([
    supabase
      .from("mentor_languages")
      .select("mentor_profile_id,language")
      .in("mentor_profile_id", mentorIds),
    supabase
      .from("mentor_tags")
      .select("mentor_profile_id,tag,tag_zh")
      .in("mentor_profile_id", mentorIds),
    supabase
      .from("mentor_availability_slots")
      .select("mentor_profile_id,day,calendar_date,slot_index,is_available")
      .in("mentor_profile_id", mentorIds),
  ])

  const milestones = milestonesData

  return buildMentorRecords({
    mentorProfiles,
    milestones: (milestones ?? []) as unknown as MentorMilestoneRow[],
    languages: (languages ?? []) as MentorLanguageRow[],
    tags: (tags ?? []) as MentorTagRow[],
    availability: (availability ?? []) as MentorAvailabilityRow[],
  })
}

/** Load one active mentor by primary key — avoids scanning the full table / relying on fallback demo IDs. */
export async function fetchMentorByIdFromDatabase(id: string): Promise<Mentor | null> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) {
    return fallbackMentors.find((m) => m.id === id) ?? null
  }
  const db = supabase

  const selectWithFocus =
    "id,profile_id,title,title_zh,company,origin,origin_flag,destination,destination_flag,industry,timezone,rating,sessions_count,is_active,is_verified,mentor_focus,identity_status,credential_schools,credential_companies,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"
  const selectLegacy =
    "id,profile_id,title,title_zh,company,origin,origin_flag,destination,destination_flag,industry,timezone,rating,sessions_count,is_active,is_verified,identity_status,credential_schools,credential_companies,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"
  const selectWithFocusNoCred =
    "id,profile_id,title,title_zh,company,origin,origin_flag,destination,destination_flag,industry,timezone,rating,sessions_count,is_active,is_verified,mentor_focus,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"
  const selectLegacyNoCred =
    "id,profile_id,title,title_zh,company,origin,origin_flag,destination,destination_flag,industry,timezone,rating,sessions_count,is_active,is_verified,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"

  async function queryRow(sel: string) {
    return db.from("mentor_profiles").select(sel).eq("id", id).eq("is_active", true).maybeSingle()
  }

  let attempt = await queryRow(selectWithFocus)

  if (attempt.error && isSupabaseMissingColumn(attempt.error, "mentor_focus")) {
    attempt = await queryRow(selectLegacy)
  }

  if (attempt.error && isSupabaseMissingMentorCredentialColumns(attempt.error)) {
    attempt = await queryRow(selectWithFocusNoCred)
    if (attempt.error && isSupabaseMissingColumn(attempt.error, "mentor_focus")) {
      attempt = await queryRow(selectLegacyNoCred)
    }
  }

  const mentorsError = attempt.error
  const mentorProfilesData = (attempt.data as MentorProfileRow | null) ?? null

  if (mentorsError || !mentorProfilesData) {
    return fallbackMentors.find((m) => m.id === id) ?? null
  }

  const mentorProfiles = [mentorProfilesData]
  const mentorIds = [mentorProfilesData.id]

  const milestoneSelectFull =
    "mentor_profile_id,sort_order,type,label,flag,year,start_month,end_month"
  const milestoneSelectLegacy = "mentor_profile_id,sort_order,type,label,flag,year"

  let milestonesFirst = await db.from("mentor_milestones").select(milestoneSelectFull).in("mentor_profile_id", mentorIds)
  let milestonesData = milestonesFirst.data
  let milestonesErr = milestonesFirst.error

  if (milestonesErr && isSupabaseMissingMilestoneMonthColumns(milestonesErr)) {
    const milestonesSecond = await db
      .from("mentor_milestones")
      .select(milestoneSelectLegacy)
      .in("mentor_profile_id", mentorIds)
    milestonesData = milestonesSecond.data as typeof milestonesData
    milestonesErr = milestonesSecond.error
  }

  if (milestonesErr) {
    return fallbackMentors.find((m) => m.id === id) ?? null
  }

  const [{ data: languages }, { data: tags }, { data: availability }] = await Promise.all([
    db
      .from("mentor_languages")
      .select("mentor_profile_id,language")
      .in("mentor_profile_id", mentorIds),
    db
      .from("mentor_tags")
      .select("mentor_profile_id,tag,tag_zh")
      .in("mentor_profile_id", mentorIds),
    db
      .from("mentor_availability_slots")
      .select("mentor_profile_id,day,calendar_date,slot_index,is_available")
      .in("mentor_profile_id", mentorIds),
  ])

  const built = buildMentorRecords({
    mentorProfiles,
    milestones: (milestonesData ?? []) as unknown as MentorMilestoneRow[],
    languages: (languages ?? []) as MentorLanguageRow[],
    tags: (tags ?? []) as MentorTagRow[],
    availability: (availability ?? []) as MentorAvailabilityRow[],
  })
  const primary = built[0] ?? null
  if (!primary) return null

  const merged = await attachPublicListingCredentialsFromProfile(db, mentorProfilesData.profile_id, primary)
  return merged
}

type ListingCredRow = {
  id: string
  mentor_focus?: string | null
  credential_schools?: string | null
  credential_companies?: string | null
}

/** Merge study/career credential text from all active listings for the same user (public profile). */
async function attachPublicListingCredentialsFromProfile(
  db: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
  profileId: string,
  base: Mentor
): Promise<Mentor> {
  const selectWithFocus =
    "id,mentor_focus,credential_schools,credential_companies"
  const selectLegacy = "id,credential_schools,credential_companies"

  const res = await db
    .from("mentor_profiles")
    .select(selectWithFocus)
    .eq("profile_id", profileId)
    .eq("is_active", true)

  const resToUse =
    res.error && isSupabaseMissingColumn(res.error, "mentor_focus")
      ? await db
          .from("mentor_profiles")
          .select(selectLegacy)
          .eq("profile_id", profileId)
          .eq("is_active", true)
      : res

  if (resToUse.error || !resToUse.data?.length) {
    return base
  }

  const rows = resToUse.data as ListingCredRow[]
  const focusAware = rows.some((r) => r.mentor_focus === "study" || r.mentor_focus === "career")

  if (!focusAware) {
    const r = rows[0]
    return {
      ...base,
      publicStudyCredentialSchools: r.credential_schools ?? null,
      publicCareerCredentialCompanies: r.credential_companies ?? null,
    }
  }

  let publicStudyCredentialSchools: string | null = null
  let publicCareerCredentialCompanies: string | null = null
  for (const r of rows) {
    const foc = r.mentor_focus === "career" ? "career" : "study"
    if (foc === "study") {
      publicStudyCredentialSchools = r.credential_schools ?? null
    } else {
      publicCareerCredentialCompanies = r.credential_companies ?? null
    }
  }

  return {
    ...base,
    publicStudyCredentialSchools,
    publicCareerCredentialCompanies,
  }
}

export async function fetchAppointmentsFromDatabase(): Promise<Appointment[]> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) {
    return fallbackAppointments
  }

  const { data: appointmentData, error } = await supabase
    .from("appointments")
    .select(
      `
      id,
      mentor_profile_id,
      mentor_display_name,
      mentor_display_name_zh,
      date,
      time_slot,
      status,
      type,
      message,
      booking_stage,
      mentor_profiles ( mentor_focus )
    `
    )
    .order("date", { ascending: true })

  if (error || !appointmentData?.length) {
    return fallbackAppointments
  }

  type Row = {
    id: string
    mentor_profile_id: string
    mentor_display_name: string
    mentor_display_name_zh: string | null
    date: string
    time_slot: string
    status: Appointment["status"]
    type: Appointment["type"]
    message: string | null
    booking_stage: string | null
    mentor_profiles: { mentor_focus: string | null } | { mentor_focus: string | null }[] | null
  }

  const rows = appointmentData as Row[]

  function parseFocus(
    nested: Row["mentor_profiles"],
    stage: string | null
  ): MentorFocus | null {
    const raw = Array.isArray(nested) ? nested[0]?.mentor_focus : nested?.mentor_focus
    if (raw === "career" || raw === "study") return raw
    if (stage === "job_search") return "career"
    return stage ? "study" : null
  }

  return rows.map((row) => ({
    id: row.id,
    mentorId: row.mentor_profile_id,
    mentorName: row.mentor_display_name,
    mentorNameZh: row.mentor_display_name_zh ?? row.mentor_display_name,
    date: row.date,
    timeSlot: row.time_slot,
    status: row.status,
    type: row.type,
    message: row.message ?? "",
    bookingStage: row.booking_stage ?? null,
    mentorFocus: parseFocus(row.mentor_profiles, row.booking_stage ?? null),
  })) as Appointment[]
}
