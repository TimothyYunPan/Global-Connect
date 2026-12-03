import { NextResponse } from "next/server"
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { pathwayRegionByLabel, type Milestone } from "@/lib/data"
import { legacyYearToStartMonth } from "@/lib/milestone-time"
import {
  AVAILABILITY_SLOT_COUNT,
  createEmptyRollingDateAvailability,
  expandWeeklyAvailabilityToRollingDates,
  expandWeeklyEightSlotsToHourlyGrid,
  isDateKeyedAvailabilityPayload,
  isValidAvailabilityPayload,
  isWeeklyAvailabilityPayload,
  mergeAvailabilityRowsForRollingWindow,
  normalizeAvailabilityFromApi,
  remapOpenHourlyAvailabilityToTimezone,
  ROLLING_GRID_SLOT_COUNT,
  type MentorAvailabilitySlotRow,
} from "@/lib/mentor-availability-grid"
import { nextFourteenDateStringsInTimezone } from "@/lib/mentor-availability-slot"
import {
  isSupabaseMissingColumn,
  isSupabaseMissingMentorCredentialColumns,
  isSupabaseMissingMilestoneMonthColumns,
} from "@/lib/supabase-schema-error"
import { normalizeLinkedInProfileUrl } from "@/lib/linkedin-url"
import { isValidIanaTimezone } from "@/lib/timezone-display"

interface MentorOnboardingPayload {
  name: string
  role: string
  company: string
  education?: string
  origin: string
  destination: string
  timezone: string
  milestones: Milestone[]
  availability: Record<string, boolean[]>
  /** Optional: visa / work authorization note for mentees */
  identityStatus?: string
  credentialSchools?: string
  credentialCompanies?: string
  /** Which Discover listing this row is (`study` | `career`). */
  mentorFocus?: "study" | "career"
  /**
   * Which services the mentor offers on Discover — at least one of `study` or `career` on save.
   * Omitted: defaults via `mentorFocus` (legacy single focus).
   */
  mentorFoci?: ("study" | "career")[]
  /** Dashboard rich editor only: public bio on `profiles`. */
  bio?: string
  bioZh?: string
  /** Dashboard rich editor: headline shown on Discover / public profile (`mentor_profiles.title`). */
  headlineEn?: string
  headlineZh?: string
  /** Dashboard rich editor: expertise tags for all of the user’s mentor listings. */
  mentorTags?: Array<{ tag: string; tagZh?: string | null }>
  /** Overrides default industry ("Tech") on each mentor listing row when set. */
  industry?: string
  /** Applied to every mentor_profiles row for this user (Discover languages). */
  mentorLanguages?: string[]
  preferredMeetingPlatform?: "google_meet" | "zoom" | "both"
  /** Session fee in USD cents. Null clears it. */
  sessionPriceCents?: number | null
  /**
   * Saved to `profiles.linkedin_url`. Required on first mentor application (no `mentor_profiles` yet);
   * optional when the user already has a mentor listing — server keeps the stored URL if omitted.
   */
  linkedinUrl?: string
}

function normalizeMentorFoci(payload: Partial<MentorOnboardingPayload>): ("study" | "career")[] {
  if (Array.isArray(payload.mentorFoci)) {
    const set = new Set(
      payload.mentorFoci.filter((x): x is "study" | "career" => x === "study" || x === "career")
    )
    const order: ("study" | "career")[] = ["study", "career"]
    return order.filter((x) => set.has(x))
  }
  const single = payload.mentorFocus === "career" ? "career" : "study"
  return [single]
}

function parseSessionPriceCents(value: unknown): number | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === "") return null
  const n = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return undefined
  return Math.round(n)
}

function isValidPayload(payload: Partial<MentorOnboardingPayload>): payload is MentorOnboardingPayload {
  if (!payload.name || !payload.origin || !payload.destination || !payload.timezone) {
    return false
  }
  // Role / company optional (e.g. students with no internship yet); stored as empty string.
  if (!Array.isArray(payload.milestones)) {
    return false
  }
  if (!payload.availability || typeof payload.availability !== "object") {
    return false
  }
  if (!isValidAvailabilityPayload(payload.availability as Record<string, boolean[]>)) {
    return false
  }
  return true
}

/** Row shape for `mentor_profiles` focus + optional pause column (GET / POST verify). */
type MentorProfileFocusListingRow = {
  mentor_focus?: string | null
  services_offered?: boolean | null
}

function logSupabaseError(
  stage: string,
  error: PostgrestError,
  context?: { userId?: string; requestId?: string }
) {
  console.error("[onboarding][supabase]", {
    stage,
    userId: context?.userId ?? null,
    requestId: context?.requestId ?? null,
    message: error.message,
    code: error.code ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null,
  })
}

async function replaceMentorAvailability(
  supabase: SupabaseClient,
  mentorId: string,
  availability: Record<string, boolean[]>,
  context: { userId: string; requestId: string },
  mentorTimezone: string,
  /** Single instant for rolling 14-day keys + validation (avoid remap vs replace midnight skew). */
  rollingWindowNow?: Date,
) {
  const tz = mentorTimezone.trim() !== "" ? mentorTimezone.trim() : "UTC"
  const now = rollingWindowNow ?? new Date()

  let datedGrid: Record<string, boolean[]>
  if (isWeeklyAvailabilityPayload(availability)) {
    datedGrid = expandWeeklyAvailabilityToRollingDates(availability, tz, now)
  } else if (isDateKeyedAvailabilityPayload(availability)) {
    const base = createEmptyRollingDateAvailability(tz, now)
    for (const k of Object.keys(availability)) {
      const row = availability[k]
      if (!Array.isArray(row)) continue
      const n = (row as boolean[]).length
      if (n === ROLLING_GRID_SLOT_COUNT) {
        base[k] = [...(row as boolean[])]
      } else if (n === AVAILABILITY_SLOT_COUNT) {
        base[k] = expandWeeklyEightSlotsToHourlyGrid(row as boolean[])
      }
    }
    datedGrid = base
  } else {
    return { error: "Invalid availability shape." }
  }

  const allowed = new Set(nextFourteenDateStringsInTimezone(tz))
  for (const k of Object.keys(datedGrid)) {
    if (!allowed.has(k)) {
      return { error: "Availability must only include dates within the next two weeks." }
    }
  }

  const { error: deleteAvailabilityError } = await supabase
    .from("mentor_availability_slots")
    .delete()
    .eq("mentor_profile_id", mentorId)
  if (deleteAvailabilityError) {
    logSupabaseError("mentor_availability_slots.delete", deleteAvailabilityError, context)
    return { error: deleteAvailabilityError.message }
  }

  const availabilityRows = Object.entries(datedGrid).flatMap(([dateIso, slots]) =>
    slots.flatMap((isAvailable, slotIndex) =>
      isAvailable
        ? [
            {
              mentor_profile_id: mentorId,
              day: null,
              calendar_date: dateIso,
              slot_index: slotIndex,
              is_available: true,
            },
          ]
        : [],
    ),
  )

  if (availabilityRows.length > 0) {
    const { error: availabilityError } = await supabase.from("mentor_availability_slots").insert(availabilityRows)
    if (availabilityError) {
      logSupabaseError("mentor_availability_slots.insert", availabilityError, context)
      return { error: availabilityError.message }
    }
  }

  return { error: null as string | null }
}

async function replaceMentorTagsForProfile(
  supabase: SupabaseClient,
  mentorProfileId: string,
  tags: Array<{ tag: string; tagZh?: string | null }>,
  context: { userId: string; requestId: string }
): Promise<{ error: string | null }> {
  const { error: deleteError } = await supabase
    .from("mentor_tags")
    .delete()
    .eq("mentor_profile_id", mentorProfileId)
  if (deleteError) {
    logSupabaseError("mentor_tags.delete", deleteError, context)
    return { error: deleteError.message }
  }

  const rows = tags
    .map((t) => ({
      mentor_profile_id: mentorProfileId,
      tag: typeof t.tag === "string" ? t.tag.trim() : "",
      tag_zh: typeof t.tagZh === "string" && t.tagZh.trim() ? t.tagZh.trim() : null,
    }))
    .filter((r) => r.tag.length > 0)

  if (rows.length === 0) {
    return { error: null }
  }

  const { error: insertError } = await supabase.from("mentor_tags").insert(rows)
  if (insertError) {
    logSupabaseError("mentor_tags.insert", insertError, context)
    return { error: insertError.message }
  }
  return { error: null }
}

async function replaceAvailabilityForAllMentorsOfUser(
  supabase: SupabaseClient,
  profileId: string,
  availability: Record<string, boolean[]>,
  context: { userId: string; requestId: string },
  mentorTimezone: string,
  rollingWindowNow?: Date,
) {
  const { data: rows, error } = await supabase.from("mentor_profiles").select("id").eq("profile_id", profileId)
  if (error) {
    logSupabaseError("mentor_profiles.select.ids", error, context)
    return { error: error.message }
  }
  for (const r of rows ?? []) {
    const res = await replaceMentorAvailability(
      supabase,
      r.id as string,
      availability,
      context,
      mentorTimezone,
      rollingWindowNow,
    )
    if (res.error) return res
  }
  const { error: upErr } = await supabase
    .from("mentor_profiles")
    .update({ updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
  if (upErr) {
    logSupabaseError("mentor_profiles.touch_all", upErr, context)
    return { error: upErr.message }
  }
  return { error: null as string | null }
}

function hasExplicitHeadlinePayload(payload: MentorOnboardingPayload): boolean {
  return (
    (typeof payload.headlineEn === "string" && payload.headlineEn.trim().length > 0) ||
    (typeof payload.headlineZh === "string" && payload.headlineZh.trim().length > 0)
  )
}

/**
 * When the client omits `headlineEn` / `headlineZh` (e.g. pathway save), do not overwrite
 * `mentor_profiles.title` with `role` — keep the existing public headline (e.g. set via Edit profile PATCH).
 * First-time create: no row or empty title → use role + company from the payload.
 */
async function resolveMentorListingTitles(
  supabase: SupabaseClient,
  profileId: string,
  mentorFocus: "study" | "career",
  payload: MentorOnboardingPayload,
  context: { userId: string; requestId: string }
): Promise<{ title: string; title_zh: string; company: string }> {
  const fallbackTitle =
    typeof payload.headlineEn === "string" && payload.headlineEn.trim()
      ? payload.headlineEn.trim()
      : payload.role
  const fallbackZh =
    typeof payload.headlineZh === "string" && payload.headlineZh.trim()
      ? payload.headlineZh.trim()
      : fallbackTitle
  const fallbackCompany = payload.company ?? ""

  if (hasExplicitHeadlinePayload(payload)) {
    return {
      title: fallbackTitle,
      title_zh: fallbackZh,
      company: fallbackCompany,
    }
  }

  let existing = await supabase
    .from("mentor_profiles")
    .select("title,title_zh,company")
    .eq("profile_id", profileId)
    .eq("mentor_focus", mentorFocus)
    .maybeSingle()

  if (existing.error && isSupabaseMissingColumn(existing.error, "mentor_focus")) {
    existing = await supabase
      .from("mentor_profiles")
      .select("title,title_zh,company")
      .eq("profile_id", profileId)
      .maybeSingle()
  }

  if (existing.error) {
    logSupabaseError("mentor_profiles.select.listing_titles", existing.error, context)
    return { title: fallbackTitle, title_zh: fallbackZh, company: fallbackCompany }
  }

  const row = existing.data as {
    title?: string | null
    title_zh?: string | null
    company?: string | null
  } | null

  if (row?.title?.trim()) {
    const t = row.title.trim()
    const tzh =
      typeof row.title_zh === "string" && row.title_zh.trim().length > 0 ? row.title_zh.trim() : t
    return {
      title: t,
      title_zh: tzh,
      company: typeof row.company === "string" ? row.company.trim() : "",
    }
  }

  return {
    title: fallbackTitle,
    title_zh: fallbackZh,
    company: fallbackCompany,
  }
}

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const mentorProfileIdParam = searchParams.get("mentorProfileId")?.trim()
    const focusParam = searchParams.get("focus")
    const focus = focusParam === "career" ? "career" : "study"

    const selectDual =
      "id,title,title_zh,company,origin,destination,timezone,industry,mentor_focus,identity_status,credential_schools,credential_companies,preferred_meeting_platform,session_price_cents,profiles!inner(full_name,full_name_zh,bio,bio_zh)"
    const selectDualNoPrice =
      "id,title,title_zh,company,origin,destination,timezone,industry,mentor_focus,identity_status,credential_schools,credential_companies,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"
    const selectLegacy =
      "id,title,title_zh,company,origin,destination,timezone,industry,identity_status,credential_schools,credential_companies,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"
    const selectDualNoCred =
      "id,title,title_zh,company,origin,destination,timezone,industry,mentor_focus,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"
    const selectLegacyNoCred =
      "id,title,title_zh,company,origin,destination,timezone,industry,preferred_meeting_platform,profiles!inner(full_name,full_name_zh,bio,bio_zh)"

    let mp: Record<string, unknown> | null = null
    let mpError: PostgrestError | null = null

    if (mentorProfileIdParam) {
      let byId = await supabase
        .from("mentor_profiles")
        .select(selectDual)
        .eq("id", mentorProfileIdParam)
        .eq("profile_id", user.id)
        .maybeSingle()

      if (byId.error && isSupabaseMissingColumn(byId.error, "session_price_cents")) {
        byId = await supabase
          .from("mentor_profiles")
          .select(selectDualNoPrice)
          .eq("id", mentorProfileIdParam)
          .eq("profile_id", user.id)
          .maybeSingle()
      }

      if (byId.error && isSupabaseMissingColumn(byId.error, "mentor_focus")) {
        byId = await supabase
          .from("mentor_profiles")
          .select(selectLegacy)
          .eq("id", mentorProfileIdParam)
          .eq("profile_id", user.id)
          .maybeSingle()
      }

      if (byId.error && isSupabaseMissingMentorCredentialColumns(byId.error)) {
        byId = await supabase
          .from("mentor_profiles")
          .select(selectDualNoCred)
          .eq("id", mentorProfileIdParam)
          .eq("profile_id", user.id)
          .maybeSingle()
        if (byId.error && isSupabaseMissingColumn(byId.error, "mentor_focus")) {
          byId = await supabase
            .from("mentor_profiles")
            .select(selectLegacyNoCred)
            .eq("id", mentorProfileIdParam)
            .eq("profile_id", user.id)
            .maybeSingle()
        }
      }

      mp = (byId.data as Record<string, unknown> | null) ?? null
      mpError = byId.error

      if (mpError) {
        return NextResponse.json({ error: mpError.message }, { status: 500 })
      }
      if (!mp) {
        return NextResponse.json({ error: "Mentor listing not found." }, { status: 404 })
      }
    } else {
      let byFocus = await supabase
        .from("mentor_profiles")
        .select(selectDual)
        .eq("profile_id", user.id)
        .eq("mentor_focus", focus)
        .maybeSingle()

      if (byFocus.error && isSupabaseMissingColumn(byFocus.error, "session_price_cents")) {
        byFocus = await supabase
          .from("mentor_profiles")
          .select(selectDualNoPrice)
          .eq("profile_id", user.id)
          .eq("mentor_focus", focus)
          .maybeSingle()
      }

      if (byFocus.error && isSupabaseMissingColumn(byFocus.error, "mentor_focus")) {
        const retry = await supabase
          .from("mentor_profiles")
          .select(selectLegacy)
          .eq("profile_id", user.id)
          .maybeSingle()
        mp = (retry.data as Record<string, unknown> | null) ?? null
        mpError = retry.error
      } else {
        mp = (byFocus.data as Record<string, unknown> | null) ?? null
        mpError = byFocus.error
      }

      if (mpError && isSupabaseMissingMentorCredentialColumns(mpError)) {
        let retry = await supabase
          .from("mentor_profiles")
          .select(selectDualNoCred)
          .eq("profile_id", user.id)
          .eq("mentor_focus", focus)
          .maybeSingle()
        if (retry.error && isSupabaseMissingColumn(retry.error, "mentor_focus")) {
          retry = await supabase
            .from("mentor_profiles")
            .select(selectLegacyNoCred)
            .eq("profile_id", user.id)
            .maybeSingle()
        }
        mp = (retry.data as Record<string, unknown> | null) ?? null
        mpError = retry.error
      }

      if (mpError) {
        return NextResponse.json({ error: mpError.message }, { status: 500 })
      }
    }

    if (!mp) {
      let { data: studyMp, error: studyMpErr } = await supabase
        .from("mentor_profiles")
        .select("id,origin,destination,timezone,title,title_zh,company")
        .eq("profile_id", user.id)
        .eq("mentor_focus", "study")
        .maybeSingle()

      if (studyMpErr && isSupabaseMissingColumn(studyMpErr, "mentor_focus")) {
        const r = await supabase
          .from("mentor_profiles")
          .select("id,origin,destination,timezone,title,title_zh,company")
          .eq("profile_id", user.id)
          .maybeSingle()
        studyMp = r.data
        studyMpErr = r.error
      }
      if (studyMpErr) {
        return NextResponse.json({ error: studyMpErr.message }, { status: 500 })
      }

      const { data: profRow } = await supabase
        .from("profiles")
        .select("full_name,full_name_zh,bio,bio_zh")
        .eq("id", user.id)
        .maybeSingle()

      const tzStudy = (studyMp as { timezone?: string } | null)?.timezone?.trim() || "UTC"
      let availability = createEmptyRollingDateAvailability(tzStudy)
      if (studyMp?.id) {
        const { data: slotRows } = await supabase
          .from("mentor_availability_slots")
          .select("day,calendar_date,slot_index,is_available")
          .eq("mentor_profile_id", studyMp.id as string)
        availability = mergeAvailabilityRowsForRollingWindow(
          (slotRows ?? []) as MentorAvailabilitySlotRow[],
          tzStudy,
        )
      }

      const st = studyMp as {
        origin?: string
        destination?: string
        timezone?: string
        title?: string
        title_zh?: string | null
        company?: string
      } | null

      return NextResponse.json({
        mentorId: null,
        mentorFocus: focus,
        name: profRow?.full_name ?? "",
        role: st?.title ?? "",
        company: st?.company ?? "",
        education: "",
        origin: st?.origin ?? "",
        destination: st?.destination ?? "",
        timezone: st?.timezone ?? "UTC",
        industry: "Tech",
        identityStatus: "",
        credentialSchools: "",
        credentialCompanies: "",
        milestones: [],
        availability,
        bio: typeof profRow?.bio === "string" ? profRow.bio : "",
        bioZh: typeof profRow?.bio_zh === "string" ? profRow.bio_zh : typeof profRow?.bio === "string" ? profRow.bio : "",
        headlineEn: st?.title ?? "",
        headlineZh: (typeof st?.title_zh === "string" && st.title_zh.trim() ? st.title_zh : st?.title) ?? "",
        preferredMeetingPlatform: "google_meet",
        mentorTags: [] as Array<{ tag: string; tagZh: string | null }>,
      })
    }

    const mentorId = mp.id as string
    const rawProf = mp.profiles as unknown
    const profiles = (
      Array.isArray(rawProf) ? rawProf[0] : rawProf
    ) as {
      full_name: string
      full_name_zh: string | null
      bio: string | null
      bio_zh: string | null
    } | null

    const msSelectFull = "sort_order,type,label,flag,year,start_month,end_month"
    const msSelectLegacy = "sort_order,type,label,flag,year"

    const [{ data: slotRows, error: sErr }, msFirst] = await Promise.all([
      supabase
        .from("mentor_availability_slots")
        .select("day,calendar_date,slot_index,is_available")
        .eq("mentor_profile_id", mentorId),
      supabase
        .from("mentor_milestones")
        .select(msSelectFull)
        .eq("mentor_profile_id", mentorId)
        .order("sort_order", { ascending: true }),
    ])

    let milestoneRows = msFirst.data
    let mErr = msFirst.error

    if (mErr && isSupabaseMissingMilestoneMonthColumns(mErr)) {
      const msSecond = await supabase
        .from("mentor_milestones")
        .select(msSelectLegacy)
        .eq("mentor_profile_id", mentorId)
        .order("sort_order", { ascending: true })
      milestoneRows = msSecond.data as typeof milestoneRows
      mErr = msSecond.error
    }

    if (mErr) {
      return NextResponse.json({ error: mErr.message }, { status: 500 })
    }
    if (sErr) {
      return NextResponse.json({ error: sErr.message }, { status: 500 })
    }

    const milestones: Milestone[] = (milestoneRows ?? []).map((row) => {
      const startRaw = row.start_month ?? legacyYearToStartMonth(row.year ?? undefined)
      const start = startRaw.trim() || undefined
      const end = row.end_month?.trim() || undefined
      return {
        type: row.type as Milestone["type"],
        label: row.label,
        flag: row.flag ?? undefined,
        year: row.year ?? undefined,
        startMonth: start,
        endMonth: end,
      }
    })

    const educationLabel = (milestoneRows ?? [])
      .filter((r) => r.type === "education")
      .map((r) => r.label)
      .join("\n")

    const tzRaw = mp["timezone"]
    const tzAvail =
      typeof tzRaw === "string" && tzRaw.trim() !== "" ? tzRaw.trim() : "UTC"

    const availability = mergeAvailabilityRowsForRollingWindow(
      (slotRows ?? []) as MentorAvailabilitySlotRow[],
      tzAvail,
    )

    const { data: tagData, error: tagErr } = await supabase
      .from("mentor_tags")
      .select("tag,tag_zh")
      .eq("mentor_profile_id", mentorId)

    if (tagErr) {
      logSupabaseError("mentor_tags.select", tagErr, { userId: user.id })
    }

    const mentorTags =
      tagErr || !tagData
        ? ([] as Array<{ tag: string; tagZh: string | null }>)
        : tagData.map((r: { tag: string; tag_zh: string | null | undefined }) => ({
            tag: r.tag,
            tagZh: r.tag_zh ?? null,
          }))

    const row = mp as {
      identity_status?: string | null
      credential_schools?: string | null
      credential_companies?: string | null
    }

    const titleZhRaw = mp.title_zh as string | null | undefined
    const titleRaw = mp.title as string

    const currentListingFocus = mp.mentor_focus === "career" ? "career" : "study"

    const listingRes = await supabase
      .from("mentor_profiles")
      .select("mentor_focus, services_offered")
      .eq("profile_id", user.id)

    let listingRows: MentorProfileFocusListingRow[] | null =
      (listingRes.data ?? null) as MentorProfileFocusListingRow[] | null
    let listingRowsErr = listingRes.error

    if (listingRowsErr && isSupabaseMissingColumn(listingRowsErr, "services_offered")) {
      const retry = await supabase.from("mentor_profiles").select("mentor_focus").eq("profile_id", user.id)
      listingRows = (retry.data ?? null) as MentorProfileFocusListingRow[] | null
      listingRowsErr = retry.error
    }

    let offersStudy = false
    let offersCareer = false
    if (listingRowsErr && isSupabaseMissingColumn(listingRowsErr, "mentor_focus")) {
      offersStudy = currentListingFocus !== "career"
      offersCareer = currentListingFocus === "career"
    } else if (!listingRowsErr && listingRows?.length) {
      for (const r of listingRows) {
        const offered = r.services_offered !== false
        if (!offered) continue
        const mf = r.mentor_focus as string | null | undefined
        if (mf === "career") {
          offersCareer = true
        } else {
          // `study`, null, or legacy rows — counts as admissions listing
          offersStudy = true
        }
      }
    }

    return NextResponse.json({
        mentorId,
        mentorFocus: currentListingFocus,
        /** Which listing types this user already has (for edit UI checkboxes). */
        offersStudy,
        offersCareer,
        name: profiles?.full_name ?? "",
        role: titleRaw,
        company: mp.company as string,
        education: educationLabel,
        origin: mp.origin as string,
        destination: mp.destination as string,
        timezone: mp.timezone as string,
        industry: mp.industry as string,
        // Optional columns — add back to .select() after migration `20260421121500_ensure_mentor_profiles_identity_credentials.sql`
        identityStatus: row.identity_status ?? "",
        credentialSchools: row.credential_schools ?? "",
        credentialCompanies: row.credential_companies ?? "",
        milestones,
        availability,
        bio: profiles?.bio ?? "",
        bioZh: profiles?.bio_zh ?? profiles?.bio ?? "",
        headlineEn: titleRaw ?? "",
        headlineZh: (typeof titleZhRaw === "string" && titleZhRaw.trim() ? titleZhRaw : titleRaw) ?? "",
        preferredMeetingPlatform:
          mp.preferred_meeting_platform === "zoom"
            ? "zoom"
            : mp.preferred_meeting_platform === "both"
              ? "both"
              : "google_meet",
        sessionPriceCents:
          typeof mp.session_price_cents === "number" && Number.isFinite(mp.session_price_cents)
            ? Math.max(0, Math.round(mp.session_price_cents))
            : null,
        mentorTags,
      })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load mentor profile."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const requestId = crypto.randomUUID()

  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      availability?: Record<string, boolean[]>
      timezone?: string
    }

    const hasAvailability =
      !!body.availability && isDateKeyedAvailabilityPayload(body.availability)
    const timezonePayload =
      typeof body.timezone === "string" && body.timezone.trim() !== "" ? body.timezone.trim() : null

    if (!hasAvailability && !timezonePayload) {
      return NextResponse.json(
        { error: "Provide availability and/or timezone." },
        { status: 400 },
      )
    }

    if (!hasAvailability) {
      if (!timezonePayload) {
        return NextResponse.json(
          { error: "Provide availability and/or timezone." },
          { status: 400 },
        )
      }
      if (!isValidIanaTimezone(timezonePayload)) {
        return NextResponse.json({ error: "Invalid timezone." }, { status: 400 })
      }
      const newTz = timezonePayload

      const { data: mpList, error: mpListErr } = await supabase
        .from("mentor_profiles")
        .select("id, timezone")
        .eq("profile_id", user.id)

      if (mpListErr) {
        return NextResponse.json({ error: mpListErr.message }, { status: 500 })
      }
      if (!mpList?.length) {
        return NextResponse.json({ error: "No mentor profile." }, { status: 404 })
      }

      const mentorId = mpList[0].id as string
      const oldTzRaw = mpList[0].timezone
      const oldTz =
        typeof oldTzRaw === "string" && oldTzRaw.trim() !== "" ? oldTzRaw.trim() : "UTC"

      const { data: slotRows, error: sErr } = await supabase
        .from("mentor_availability_slots")
        .select("day,calendar_date,slot_index,is_available")
        .eq("mentor_profile_id", mentorId)

      if (sErr) {
        return NextResponse.json({ error: sErr.message }, { status: 500 })
      }

      const anchorNow = new Date()
      const oldGrid = mergeAvailabilityRowsForRollingWindow(
        (slotRows ?? []) as MentorAvailabilitySlotRow[],
        oldTz,
        anchorNow,
      )
      const transformed =
        oldTz === newTz
          ? oldGrid
          : remapOpenHourlyAvailabilityToTimezone(oldGrid, oldTz, newTz, anchorNow)

      const { error: tzUpdateErr } = await supabase
        .from("mentor_profiles")
        .update({ timezone: newTz })
        .eq("profile_id", user.id)
      if (tzUpdateErr) {
        return NextResponse.json({ error: tzUpdateErr.message }, { status: 500 })
      }

      if (oldTz !== newTz) {
        const replaceRes = await replaceAvailabilityForAllMentorsOfUser(
          supabase,
          user.id,
          transformed,
          {
            userId: user.id,
            requestId,
          },
          newTz,
          anchorNow,
        )
        if (replaceRes.error) {
          return NextResponse.json({ error: replaceRes.error }, { status: 500 })
        }
      }

      return NextResponse.json({
        success: true,
        timezone: newTz,
        availability: normalizeAvailabilityFromApi(transformed, newTz, anchorNow),
        /** Client may align rolling-window normalization to the same instant as the server remap. */
        availabilityAnchorMs: anchorNow.getTime(),
      })
    }

    if (timezonePayload) {
      if (!isValidIanaTimezone(timezonePayload)) {
        return NextResponse.json({ error: "Invalid timezone." }, { status: 400 })
      }
      const { error: tzUpdateErr } = await supabase
        .from("mentor_profiles")
        .update({ timezone: timezonePayload })
        .eq("profile_id", user.id)
      if (tzUpdateErr) {
        return NextResponse.json({ error: tzUpdateErr.message }, { status: 500 })
      }
    }

    const availabilityPayload = body.availability as Record<string, boolean[]>

    let mentorTz: string
    if (timezonePayload) {
      mentorTz = timezonePayload
    } else {
      const { data: tzRow, error: tzErr } = await supabase
        .from("mentor_profiles")
        .select("timezone")
        .eq("profile_id", user.id)
        .limit(1)
        .maybeSingle()

      if (tzErr) {
        return NextResponse.json({ error: tzErr.message }, { status: 500 })
      }

      const mentorTzRaw = tzRow?.timezone
      mentorTz =
        typeof mentorTzRaw === "string" && mentorTzRaw.trim() !== "" ? mentorTzRaw.trim() : "UTC"
    }

    const allowed = new Set(nextFourteenDateStringsInTimezone(mentorTz))
    for (const k of Object.keys(availabilityPayload)) {
      if (!allowed.has(k)) {
        return NextResponse.json(
          { error: "Availability dates must fall within the next two weeks." },
          { status: 400 },
        )
      }
    }

    const { data: mpRows, error: mpError } = await supabase
      .from("mentor_profiles")
      .select("id")
      .eq("profile_id", user.id)

    if (mpError) {
      return NextResponse.json({ error: mpError.message }, { status: 500 })
    }
    if (!mpRows?.length) {
      return NextResponse.json({ error: "No mentor profile." }, { status: 404 })
    }

    const result = await replaceAvailabilityForAllMentorsOfUser(
      supabase,
      user.id,
      availabilityPayload,
      {
        userId: user.id,
        requestId,
      },
      mentorTz,
    )

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[onboarding][patch]", {
      requestId,
      message: error instanceof Error ? error.message : "unknown",
    })
    const message = error instanceof Error ? error.message : "Failed to update availability."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID()

  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      if (authError) {
        console.error("[onboarding][auth]", {
          requestId,
          message: authError.message,
          status: authError.status ?? null,
        })
      }
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const payload = (await request.json()) as Partial<MentorOnboardingPayload>
    if (!isValidPayload(payload)) {
      return NextResponse.json({ error: "Invalid mentor onboarding payload." }, { status: 400 })
    }

    const linkedinFromPayload = normalizeLinkedInProfileUrl(
      typeof payload.linkedinUrl === "string" ? payload.linkedinUrl : "",
    )

    const { data: existingMpRows, error: mpLookupErr } = await supabase
      .from("mentor_profiles")
      .select("id")
      .eq("profile_id", user.id)
      .limit(1)

    if (mpLookupErr) {
      logSupabaseError("mentor_profiles.lookup_for_linkedin", mpLookupErr, { userId: user.id, requestId })
      return NextResponse.json({ error: mpLookupErr.message }, { status: 500 })
    }

    const hasExistingMentorProfile = (existingMpRows?.length ?? 0) > 0

    let linkedinForUpsert: string | null = linkedinFromPayload
    if (!linkedinForUpsert) {
      if (!hasExistingMentorProfile) {
        return NextResponse.json(
          { error: "A valid LinkedIn profile URL is required for mentor verification." },
          { status: 400 },
        )
      }
      const { data: profRow, error: profFetchErr } = await supabase
        .from("profiles")
        .select("linkedin_url")
        .eq("id", user.id)
        .maybeSingle()
      if (profFetchErr) {
        logSupabaseError("profiles.linkedin_fetch", profFetchErr, { userId: user.id, requestId })
        return NextResponse.json({ error: profFetchErr.message }, { status: 500 })
      }
      linkedinForUpsert =
        normalizeLinkedInProfileUrl(
          typeof profRow?.linkedin_url === "string" ? profRow.linkedin_url : "",
        ) || null
    }

    const foci = normalizeMentorFoci(payload)
    if (foci.length === 0) {
      return NextResponse.json({ error: "Select at least one mentor listing type." }, { status: 400 })
    }

    const origin = pathwayRegionByLabel(payload.origin)
    const destination = pathwayRegionByLabel(payload.destination)
    if (!origin || !destination) {
      return NextResponse.json({ error: "Invalid origin or destination." }, { status: 400 })
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          email: user.email ?? null,
          full_name: payload.name,
          avatar_url:
            user.user_metadata?.avatar_url ??
            user.user_metadata?.picture ??
            user.user_metadata?.photo ??
            null,
          linkedin_url: linkedinForUpsert,
          role_type: "mentor",
          preferred_language: "en",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      )

    if (profileError) {
      logSupabaseError("profiles.upsert", profileError, { userId: user.id, requestId })
      return NextResponse.json({ error: profileError.message }, { status: 500 })
    }

    if (typeof payload.bio === "string" || typeof payload.bioZh === "string") {
      const patch: { bio?: string; bio_zh?: string; updated_at: string } = {
        updated_at: new Date().toISOString(),
      }
      if (typeof payload.bio === "string") {
        patch.bio = payload.bio
      }
      if (typeof payload.bioZh === "string") {
        patch.bio_zh = payload.bioZh
      }
      const { error: bioPatchError } = await supabase.from("profiles").update(patch).eq("id", user.id)
      if (bioPatchError) {
        logSupabaseError("profiles.bio_update", bioPatchError, { userId: user.id, requestId })
        return NextResponse.json({ error: bioPatchError.message }, { status: 500 })
      }
    }

    const { error: menteeProfileError } = await supabase
      .from("mentee_profiles")
      .upsert(
        {
          profile_id: user.id,
          pathway_origin: payload.origin,
          pathway_destination: payload.destination,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "profile_id" }
      )

    if (menteeProfileError) {
      logSupabaseError("mentee_profiles.upsert", menteeProfileError, { userId: user.id, requestId })
      return NextResponse.json({ error: menteeProfileError.message }, { status: 500 })
    }

    const identityStatus =
      typeof payload.identityStatus === "string" && payload.identityStatus.trim()
        ? payload.identityStatus.trim()
        : null
    const credentialSchools =
      typeof payload.credentialSchools === "string" && payload.credentialSchools.trim()
        ? payload.credentialSchools.trim()
        : null
    const credentialCompanies =
      typeof payload.credentialCompanies === "string" && payload.credentialCompanies.trim()
        ? payload.credentialCompanies.trim()
        : null
    const preferredMeetingPlatform =
      payload.preferredMeetingPlatform === "zoom"
        ? "zoom"
        : payload.preferredMeetingPlatform === "both"
          ? "both"
          : "google_meet"

    /** Once any listing has been approved (`is_active`), later onboarding saves stay live without re-review. */
    const { data: activeApprovalRows, error: activeApprovalErr } = await supabase
      .from("mentor_profiles")
      .select("id")
      .eq("profile_id", user.id)
      .eq("is_active", true)
      .limit(1)

    if (activeApprovalErr) {
      logSupabaseError("mentor_profiles.lookup_active", activeApprovalErr, { userId: user.id, requestId })
      return NextResponse.json({ error: activeApprovalErr.message }, { status: 500 })
    }

    const listingAlreadyApproved = (activeApprovalRows?.length ?? 0) > 0

    let primaryMentorId: string | null = null

    const applyMilestonesForMentor = async (mentorId: string) => {
    const { error: deleteMilestonesError } = await supabase
      .from("mentor_milestones")
      .delete()
      .eq("mentor_profile_id", mentorId)
    if (deleteMilestonesError) {
      logSupabaseError("mentor_milestones.delete", deleteMilestonesError, { userId: user.id, requestId })
        return deleteMilestonesError.message
    }

    if (payload.milestones.length > 0) {
        const rowsFull = payload.milestones.map((m, i) => ({
          mentor_profile_id: mentorId,
          sort_order: i,
          type: m.type,
          label: m.label,
          flag: m.flag ?? null,
          year: m.startMonth ?? m.year ?? null,
          start_month: m.startMonth ?? null,
          end_month: m.endMonth ?? null,
        }))
        let { error: milestonesError } = await supabase.from("mentor_milestones").insert(rowsFull)

        if (milestonesError && isSupabaseMissingMilestoneMonthColumns(milestonesError)) {
          const rowsLegacy = payload.milestones.map((m, i) => ({
            mentor_profile_id: mentorId,
            sort_order: i,
            type: m.type,
            label: m.label,
            flag: m.flag ?? null,
            year: (m.startMonth ?? m.year ?? null) as string | null,
          }))
          ;({ error: milestonesError } = await supabase.from("mentor_milestones").insert(rowsLegacy))
        }

      if (milestonesError) {
        logSupabaseError("mentor_milestones.insert", milestonesError, { userId: user.id, requestId })
          return milestonesError.message
        }
      }
      return null as string | null
    }

    /** Dual `(profile_id, mentor_focus)` schema only — legacy single-row upsert cannot remove a focus. */
    let usedLegacySingleRowMentorProfile = false
    const savedMentorIds: string[] = []
    const sessionPriceCents = parseSessionPriceCents(payload.sessionPriceCents)

    for (const mentorFocus of foci) {
      const titles = await resolveMentorListingTitles(supabase, user.id, mentorFocus, payload, {
        userId: user.id,
        requestId,
      })

      const listingIndustry =
        typeof payload.industry === "string" && payload.industry.trim()
          ? payload.industry.trim()
          : "Tech"

      const mentorProfileBase = {
        profile_id: user.id,
        title: titles.title,
        title_zh: titles.title_zh,
        company: titles.company,
        origin: payload.origin,
        origin_flag: origin.flag,
        destination: payload.destination,
        destination_flag: destination.flag,
        industry: listingIndustry,
        timezone: payload.timezone,
        is_active: listingAlreadyApproved,
        identity_status: identityStatus,
        credential_schools: credentialSchools,
        credential_companies: credentialCompanies,
        preferred_meeting_platform: preferredMeetingPlatform,
      }
      const mentorProfileShared = { ...mentorProfileBase, services_offered: true }

      const {
        identity_status: _omitIdentity,
        credential_schools: _omitSchools,
        credential_companies: _omitCompanies,
        ...mentorProfileSharedNoCred
      } = mentorProfileShared

      let { data: mentorData, error: mentorError } = await supabase
        .from("mentor_profiles")
        .upsert(
          { ...mentorProfileShared, mentor_focus: mentorFocus },
          { onConflict: "profile_id,mentor_focus" }
        )
        .select("id")
        .single()

      if (mentorError && isSupabaseMissingColumn(mentorError, "services_offered")) {
        ;({ data: mentorData, error: mentorError } = await supabase
          .from("mentor_profiles")
          .upsert(
            { ...mentorProfileBase, mentor_focus: mentorFocus },
            { onConflict: "profile_id,mentor_focus" }
          )
          .select("id")
          .single())
      }

      if (mentorError && isSupabaseMissingMentorCredentialColumns(mentorError)) {
        ;({ data: mentorData, error: mentorError } = await supabase
          .from("mentor_profiles")
          .upsert(
            { ...mentorProfileSharedNoCred, mentor_focus: mentorFocus },
            { onConflict: "profile_id,mentor_focus" }
          )
          .select("id")
          .single())
      }

      if (mentorError && isSupabaseMissingColumn(mentorError, "services_offered")) {
        const {
          identity_status: _i,
          credential_schools: _s,
          credential_companies: _c,
          ...mentorProfileBaseNoCred
        } = mentorProfileBase
        ;({ data: mentorData, error: mentorError } = await supabase
          .from("mentor_profiles")
          .upsert(
            { ...mentorProfileBaseNoCred, mentor_focus: mentorFocus },
            { onConflict: "profile_id,mentor_focus" }
          )
          .select("id")
          .single())
      }

      if (mentorError && isSupabaseMissingColumn(mentorError, "mentor_focus")) {
        usedLegacySingleRowMentorProfile = true
        let { data: legacyRow, error: legacyErr } = await supabase
          .from("mentor_profiles")
          .upsert(mentorProfileShared, { onConflict: "profile_id" })
          .select("id")
          .single()

        if (legacyErr && isSupabaseMissingColumn(legacyErr, "services_offered")) {
          ;({ data: legacyRow, error: legacyErr } = await supabase
            .from("mentor_profiles")
            .upsert(mentorProfileBase, { onConflict: "profile_id" })
            .select("id")
            .single())
        }

        if (legacyErr && isSupabaseMissingMentorCredentialColumns(legacyErr)) {
          ;({ data: legacyRow, error: legacyErr } = await supabase
            .from("mentor_profiles")
            .upsert(mentorProfileSharedNoCred, { onConflict: "profile_id" })
            .select("id")
            .single())
        }

        if (legacyErr && isSupabaseMissingColumn(legacyErr, "services_offered")) {
          const {
            identity_status: _i2,
            credential_schools: _s2,
            credential_companies: _c2,
            ...mentorProfileBaseNoCredLegacy
          } = mentorProfileBase
          ;({ data: legacyRow, error: legacyErr } = await supabase
            .from("mentor_profiles")
            .upsert(mentorProfileBaseNoCredLegacy, { onConflict: "profile_id" })
            .select("id")
            .single())
        }

        if (legacyErr || !legacyRow) {
          if (legacyErr) {
            logSupabaseError("mentor_profiles.upsert.legacy", legacyErr, { userId: user.id, requestId })
          }
          return NextResponse.json(
            { error: legacyErr?.message ?? "Failed to create mentor profile." },
            { status: 500 }
          )
        }

        primaryMentorId = legacyRow.id as string
        savedMentorIds.push(primaryMentorId)
        const milestoneErr = await applyMilestonesForMentor(primaryMentorId)
        if (milestoneErr) {
          return NextResponse.json({ error: milestoneErr }, { status: 500 })
        }
        if (foci.length > 1) {
          console.warn("[onboarding][mentor_profiles] legacy_schema_multi_foci_partial", {
            requestId,
            userId: user.id,
            requestedFoci: foci,
          })
        }
        break
      }

      if (mentorError || !mentorData) {
        if (mentorError) {
          logSupabaseError("mentor_profiles.upsert", mentorError, { userId: user.id, requestId })
        }
        return NextResponse.json(
          { error: mentorError?.message ?? "Failed to create mentor profile." },
          { status: 500 }
        )
      }

      const mentorId = mentorData.id as string
      savedMentorIds.push(mentorId)
      if (mentorFocus === "study" || !primaryMentorId) {
        primaryMentorId = mentorId
      }

      const milestoneErr = await applyMilestonesForMentor(mentorId)
      if (milestoneErr) {
        return NextResponse.json({ error: milestoneErr }, { status: 500 })
      }
    }

    if (!usedLegacySingleRowMentorProfile) {
      for (const focus of ["study", "career"] as const) {
        if (foci.includes(focus)) continue
        const { error: pauseErr } = await supabase
          .from("mentor_profiles")
          .update({ services_offered: false })
          .eq("profile_id", user.id)
          .eq("mentor_focus", focus)
        if (pauseErr) {
          if (isSupabaseMissingColumn(pauseErr, "services_offered")) {
            return NextResponse.json(
              {
                error:
                  "Cannot pause Study/Career listing yet because DB column `mentor_profiles.services_offered` is missing. Please run migration `20260510120000_mentor_profiles_services_offered.sql`.",
              },
              { status: 409 }
            )
          }
          if (isSupabaseMissingColumn(pauseErr, "mentor_focus")) {
            break
          }
          logSupabaseError("mentor_profiles.pause_deselected_focus", pauseErr, {
            userId: user.id,
            requestId,
          })
          return NextResponse.json({ error: pauseErr.message }, { status: 500 })
        }
      }
    }

    if (sessionPriceCents !== undefined && savedMentorIds.length > 0) {
      const { error: priceErr } = await supabase
        .from("mentor_profiles")
        .update({ session_price_cents: sessionPriceCents })
        .in("id", savedMentorIds)
      if (priceErr && !isSupabaseMissingColumn(priceErr, "session_price_cents")) {
        logSupabaseError("mentor_profiles.session_price", priceErr, { userId: user.id, requestId })
        return NextResponse.json({ error: priceErr.message }, { status: 500 })
      }
    }

    if (payload.mentorTags !== undefined || payload.mentorLanguages !== undefined) {
      const { data: mpAll, error: mpAllErr } = await supabase
        .from("mentor_profiles")
        .select("id")
        .eq("profile_id", user.id)

      if (mpAllErr) {
        logSupabaseError("mentor_profiles.select.all_ids", mpAllErr, { userId: user.id, requestId })
        return NextResponse.json({ error: mpAllErr.message }, { status: 500 })
      }

      if (payload.mentorTags !== undefined) {
        const tagPayload = Array.isArray(payload.mentorTags) ? payload.mentorTags : []

        for (const row of mpAll ?? []) {
          const tagRes = await replaceMentorTagsForProfile(
            supabase,
            row.id as string,
            tagPayload,
            { userId: user.id, requestId }
          )
          if (tagRes.error) {
            return NextResponse.json({ error: tagRes.error }, { status: 500 })
          }
        }
      }

      if (payload.mentorLanguages !== undefined && Array.isArray(payload.mentorLanguages)) {
        const langs = payload.mentorLanguages
          .filter((x): x is string => typeof x === "string")
          .map((x) => x.trim())
          .filter((x) => x.length > 0)

        for (const row of mpAll ?? []) {
          const mid = row.id as string
          const { error: delLangErr } = await supabase.from("mentor_languages").delete().eq("mentor_profile_id", mid)
          if (delLangErr) {
            return NextResponse.json({ error: delLangErr.message }, { status: 500 })
          }
          if (langs.length > 0) {
            const langRows = langs.map((language) => ({
              mentor_profile_id: mid,
              language,
            }))
            const { error: insLangErr } = await supabase.from("mentor_languages").insert(langRows)
            if (insLangErr) {
              return NextResponse.json({ error: insLangErr.message }, { status: 500 })
            }
          }
        }
      }
    }

    const persistedRes = await supabase
      .from("mentor_profiles")
      .select("mentor_focus, services_offered")
      .eq("profile_id", user.id)

    let persistedRows: MentorProfileFocusListingRow[] | null =
      (persistedRes.data ?? null) as MentorProfileFocusListingRow[] | null
    let persistedErr = persistedRes.error

    if (persistedErr && isSupabaseMissingColumn(persistedErr, "services_offered")) {
      const pr = await supabase.from("mentor_profiles").select("mentor_focus").eq("profile_id", user.id)
      persistedRows = (pr.data ?? null) as MentorProfileFocusListingRow[] | null
      persistedErr = pr.error
    }

    if (persistedErr) {
      logSupabaseError("mentor_profiles.verify_after_post", persistedErr, { userId: user.id, requestId })
    }

    const persistedMentorFoci = Array.from(
      new Set(
        (persistedRows ?? [])
          .filter((r) => r.services_offered !== false)
          .map((r) => r.mentor_focus as string | null | undefined)
          .filter((x): x is "study" | "career" => x === "study" || x === "career")
      )
    )
    const missingRequestedFoci = foci.filter((f) => !persistedMentorFoci.includes(f))
    const persistWarnings =
      missingRequestedFoci.length > 0
        ? [
            `After save, these requested listing type(s) are missing on your account: ${missingRequestedFoci.join(", ")}. Typical causes: database not migrated for mentor_focus / unique (profile_id, mentor_focus), or legacy single-row mode saved only the first type.`,
          ]
        : ([] as string[])

    const availTz = payload.timezone.trim() !== "" ? payload.timezone.trim() : "UTC"
    const availResult = await replaceAvailabilityForAllMentorsOfUser(
      supabase,
      user.id,
      payload.availability,
      {
        userId: user.id,
        requestId,
      },
      availTz,
    )
    if (availResult.error) {
      return NextResponse.json({ error: availResult.error }, { status: 500 })
    }

    return NextResponse.json(
      {
        success: true,
        mentorId: primaryMentorId,
        mentorFoci: foci,
        persistedMentorFoci,
        missingRequestedFoci,
        warnings: persistWarnings,
        profileId: user.id,
        pendingListingReview: !listingAlreadyApproved,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("[onboarding][unexpected]", {
      requestId,
      message: error instanceof Error ? error.message : "unknown",
    })
    const message = error instanceof Error ? error.message : "Failed to create mentor profile."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
