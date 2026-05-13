import { NextResponse } from "next/server"
import { fetchMentorByIdFromDatabase } from "@/lib/server/database"
import { getSupabaseAdminClient } from "@/lib/supabase/admin"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: mpRow, error: mpErr } = await supabase
      .from("mentor_profiles")
      .select("id,profile_id")
      .eq("id", id)
      .maybeSingle()

    if (mpErr || !mpRow || mpRow.profile_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      bio?: unknown
      headline?: unknown
      company?: unknown
      tags?: unknown
      industry?: unknown
      languages?: unknown
    }

    if (typeof body.bio === "string") {
      const bio = body.bio
      const { error } = await supabase
        .from("profiles")
        .update({
          bio,
          bio_zh: bio,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id)

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }
    }

    if (typeof body.headline === "string") {
      const headline = body.headline.trim()
      const { error } = await supabase
        .from("mentor_profiles")
        .update({
          title: headline,
          title_zh: headline,
          company: "",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }
    }

    if (typeof body.industry === "string") {
      const industry = body.industry.trim()
      const { error } = await supabase
        .from("mentor_profiles")
        .update({
          industry,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }
    }

    if (Array.isArray(body.languages)) {
      const langs = body.languages
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim())
        .filter((x) => x.length > 0)

      const { error: delLangErr } = await supabase.from("mentor_languages").delete().eq("mentor_profile_id", id)
      if (delLangErr) {
        return NextResponse.json({ error: delLangErr.message }, { status: 500 })
      }

      if (langs.length > 0) {
        const langRows = langs.map((language) => ({
          mentor_profile_id: id,
          language,
        }))
        const { error: insLangErr } = await supabase.from("mentor_languages").insert(langRows)
        if (insLangErr) {
          return NextResponse.json({ error: insLangErr.message }, { status: 500 })
        }
      }
    }

    if (typeof body.company === "string") {
      const company = body.company.trim()
      const { error } = await supabase
        .from("mentor_profiles")
        .update({
          company,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }
    }

    if (Array.isArray(body.tags)) {
      const tags = body.tags
        .filter((t): t is string => typeof t === "string")
        .map((t) => t.trim())
        .filter((t) => t.length > 0)

      const { error: deleteError } = await supabase.from("mentor_tags").delete().eq("mentor_profile_id", id)

      if (deleteError) {
        return NextResponse.json({ error: deleteError.message }, { status: 500 })
      }

      if (tags.length > 0) {
        const rows = tags.map((tag) => ({
          mentor_profile_id: id,
          tag,
          tag_zh: null as string | null,
        }))
        const { error: insertError } = await supabase.from("mentor_tags").insert(rows)
        if (insertError) {
          return NextResponse.json({ error: insertError.message }, { status: 500 })
        }
      }
    }

    const mentor = await fetchMentorByIdFromDatabase(id, { includeInactive: true })
    if (!mentor) {
      return NextResponse.json({ error: "Mentor not found" }, { status: 404 })
    }

    return NextResponse.json({ mentor, success: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to update mentor profile."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

async function resolveViewerOwnsProfile(mentorListingId: string): Promise<boolean> {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return false
    const { data: row } = await supabase
      .from("mentor_profiles")
      .select("profile_id")
      .eq("id", mentorListingId)
      .maybeSingle()
    return row?.profile_id === user.id
  } catch {
    return false
  }
}

async function fetchConfirmedBookedSlotsForMentor(
  mentorListingId: string,
): Promise<{ date: string; time_slot: string }[]> {
  const admin = getSupabaseAdminClient()
  if (!admin) return []
  const { data: occ } = await admin
    .from("appointments")
    .select("date, time_slot")
    .eq("mentor_profile_id", mentorListingId)
    .eq("status", "confirmed")
  return (occ ?? []).filter(
    (r): r is { date: string; time_slot: string } =>
      typeof r?.date === "string" && typeof r?.time_slot === "string",
  )
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  let mentor = await fetchMentorByIdFromDatabase(id)
  const viewerOwnsProfile = await resolveViewerOwnsProfile(id)
  if (!mentor && viewerOwnsProfile) {
    mentor = await fetchMentorByIdFromDatabase(id, { includeInactive: true })
  }

  if (!mentor) {
    return NextResponse.json({ error: "Mentor not found" }, { status: 404 })
  }

  const bookedSlots = await fetchConfirmedBookedSlotsForMentor(id)

  return NextResponse.json({ mentor, viewerOwnsProfile, bookedSlots })
}
