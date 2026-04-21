import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { isSupabaseMissingColumn } from "@/lib/supabase-schema-error"

type AppointmentStatus = "pending" | "confirmed" | "completed" | "cancelled"

function isMissingCancelMetadataColumn(error: { message?: string } | null | undefined): boolean {
  return (
    isSupabaseMissingColumn(error, "cancellation_reason") ||
    isSupabaseMissingColumn(error, "cancelled_by")
  )
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createServerSupabaseClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    status?: AppointmentStatus
    cancellationReason?: string
  }
  if (!body.status) {
    return NextResponse.json({ error: "Missing status." }, { status: 400 })
  }

  const { data: apt, error: aptError } = await supabase
    .from("appointments")
    .select("id,mentee_journey_id,mentor_profile_id,status")
    .eq("id", id)
    .maybeSingle()

  if (aptError) {
    return NextResponse.json({ error: aptError.message }, { status: 500 })
  }
  if (!apt) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 })
  }

  const reasonRaw = typeof body.cancellationReason === "string" ? body.cancellationReason.trim() : ""

  const { data: menteeProfile, error: menteeError } = await supabase
    .from("mentee_profiles")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle()

  if (menteeError) {
    return NextResponse.json({ error: menteeError.message }, { status: 500 })
  }

  if (menteeProfile?.id && menteeProfile.id === apt.mentee_journey_id) {
    const patch: {
      status: AppointmentStatus
      cancellation_reason?: string | null
      cancelled_by?: string | null
    } = {
      status: body.status,
    }
    if (body.status === "cancelled") {
      patch.cancelled_by = "mentee"
      if (reasonRaw) {
        patch.cancellation_reason = reasonRaw
      }
    }

    const result = await supabase
      .from("appointments")
      .update(patch)
      .eq("id", id)
      .eq("mentee_journey_id", menteeProfile.id)
      .select("id,status,cancellation_reason,cancelled_by")
      .maybeSingle()

    if (result.error && isMissingCancelMetadataColumn(result.error)) {
      return NextResponse.json(
        {
          error:
            "Missing database columns for cancellation metadata. Run migrations for appointments.cancellation_reason and appointments.cancelled_by.",
        },
        { status: 500 },
      )
    }

    if (result.error) {
      return NextResponse.json({ error: result.error.message }, { status: 500 })
    }
    if (!result.data) {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404 })
    }

    return NextResponse.json({ success: true, appointment: result.data })
  }

  const { data: mentorRows, error: mentorErr } = await supabase
    .from("mentor_profiles")
    .select("id")
    .eq("profile_id", user.id)

  if (mentorErr) {
    return NextResponse.json({ error: mentorErr.message }, { status: 500 })
  }

  const ownsListing = (mentorRows ?? []).some((r) => r.id === apt.mentor_profile_id)
  if (ownsListing) {
    if (body.status !== "cancelled") {
      return NextResponse.json({ error: "Mentors may only cancel a booking from here." }, { status: 400 })
    }
    if (apt.status === "cancelled" || apt.status === "completed") {
      return NextResponse.json({ error: "This session can no longer be cancelled." }, { status: 409 })
    }
    if (!reasonRaw) {
      return NextResponse.json({ error: "Cancellation reason is required." }, { status: 400 })
    }

    const mentorPatch = {
      status: "cancelled",
      cancellation_reason: reasonRaw,
      cancelled_by: "mentor",
    }
    const mentorResult = await supabase
      .from("appointments")
      .update(mentorPatch)
      .eq("id", id)
      .eq("mentor_profile_id", apt.mentor_profile_id)
      .select("id,status,cancellation_reason,cancelled_by")
      .maybeSingle()

    if (mentorResult.error && isMissingCancelMetadataColumn(mentorResult.error)) {
      return NextResponse.json(
        {
          error:
            "Missing database columns for cancellation metadata. Run migrations for appointments.cancellation_reason and appointments.cancelled_by.",
        },
        { status: 500 },
      )
    }

    if (mentorResult.error) {
      return NextResponse.json({ error: mentorResult.error.message }, { status: 500 })
    }
    if (!mentorResult.data) {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404 })
    }

    return NextResponse.json({ success: true, appointment: mentorResult.data })
  }

  return NextResponse.json({ error: "Forbidden." }, { status: 403 })
}
