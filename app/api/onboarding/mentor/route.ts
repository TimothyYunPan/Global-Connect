import { NextResponse } from "next/server"
import type { PostgrestError } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { DESTINATIONS, ORIGINS, type Milestone } from "@/lib/data"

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
}

function isValidPayload(payload: Partial<MentorOnboardingPayload>): payload is MentorOnboardingPayload {
  if (!payload.name || !payload.role || !payload.company || !payload.origin || !payload.destination || !payload.timezone) {
    return false
  }
  if (!Array.isArray(payload.milestones)) {
    return false
  }
  if (!payload.availability || typeof payload.availability !== "object") {
    return false
  }
  return true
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

    const origin = ORIGINS.find((o) => o.label === payload.origin)
    const destination = DESTINATIONS.find((d) => d.label === payload.destination)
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

    const { data: mentorData, error: mentorError } = await supabase
      .from("mentor_profiles")
      .upsert(
        {
          profile_id: user.id,
          title: payload.role,
          title_zh: payload.role,
          company: payload.company,
          origin: payload.origin,
          origin_flag: origin.flag,
          destination: payload.destination,
          destination_flag: destination.flag,
          industry: "Tech",
          timezone: payload.timezone,
          is_active: true,
        },
        { onConflict: "profile_id" }
      )
      .select("id")
      .single()

    if (mentorError || !mentorData) {
      if (mentorError) {
        logSupabaseError("mentor_profiles.upsert", mentorError, { userId: user.id, requestId })
      }
      return NextResponse.json({ error: mentorError?.message ?? "Failed to create mentor profile." }, { status: 500 })
    }

    const mentorId = mentorData.id as string

    const { error: deleteMilestonesError } = await supabase
      .from("mentor_milestones")
      .delete()
      .eq("mentor_profile_id", mentorId)
    if (deleteMilestonesError) {
      logSupabaseError("mentor_milestones.delete", deleteMilestonesError, { userId: user.id, requestId })
      return NextResponse.json({ error: deleteMilestonesError.message }, { status: 500 })
    }

    if (payload.milestones.length > 0) {
      const { error: milestonesError } = await supabase.from("mentor_milestones").insert(
        payload.milestones.map((m, i) => ({
          mentor_profile_id: mentorId,
          sort_order: i,
          type: m.type,
          label: m.label,
          flag: m.flag ?? null,
          year: m.year ?? null,
        }))
      )
      if (milestonesError) {
        logSupabaseError("mentor_milestones.insert", milestonesError, { userId: user.id, requestId })
        return NextResponse.json({ error: milestonesError.message }, { status: 500 })
      }
    }

    const { error: deleteAvailabilityError } = await supabase
      .from("mentor_availability_slots")
      .delete()
      .eq("mentor_profile_id", mentorId)
    if (deleteAvailabilityError) {
      logSupabaseError("mentor_availability_slots.delete", deleteAvailabilityError, { userId: user.id, requestId })
      return NextResponse.json({ error: deleteAvailabilityError.message }, { status: 500 })
    }

    const availabilityRows = Object.entries(payload.availability).flatMap(([day, slots]) =>
      slots.map((isAvailable, slotIndex) => ({
        mentor_profile_id: mentorId,
        day,
        slot_index: slotIndex,
        is_available: Boolean(isAvailable),
      }))
    )

    if (availabilityRows.length > 0) {
      const { error: availabilityError } = await supabase
        .from("mentor_availability_slots")
        .insert(availabilityRows)
      if (availabilityError) {
        logSupabaseError("mentor_availability_slots.insert", availabilityError, { userId: user.id, requestId })
        return NextResponse.json({ error: availabilityError.message }, { status: 500 })
      }
    }

    return NextResponse.json({ success: true, mentorId, profileId: user.id }, { status: 201 })
  } catch (error) {
    console.error("[onboarding][unexpected]", {
      requestId,
      message: error instanceof Error ? error.message : "unknown",
    })
    const message = error instanceof Error ? error.message : "Failed to create mentor profile."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
