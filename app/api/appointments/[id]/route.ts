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
    action?: "complete" | "no_show"
    thankYouNote?: string
    noShowNote?: string
  }

  // ---- Complete action ----
  if (body.action === "complete") {
    const { data: apt2, error: apt2Err } = await supabase
      .from("appointments")
      .select("id,mentee_journey_id,mentor_profile_id,status,completed_by")
      .eq("id", id)
      .maybeSingle()
    if (apt2Err) return NextResponse.json({ error: apt2Err.message }, { status: 500 })
    if (!apt2) return NextResponse.json({ error: "Appointment not found." }, { status: 404 })

    const { data: menteeP } = await supabase
      .from("mentee_profiles").select("id").eq("profile_id", user.id).maybeSingle()
    const { data: mentorRows2 } = await supabase
      .from("mentor_profiles").select("id").eq("profile_id", user.id)
    const isMentee = !!(menteeP?.id && menteeP.id === apt2.mentee_journey_id)
    const isMentor = (mentorRows2 ?? []).some((r) => r.id === apt2.mentor_profile_id)
    if (!isMentee && !isMentor) return NextResponse.json({ error: "Forbidden." }, { status: 403 })

    const myRole = isMentee ? "mentee" : "mentor"
    const otherRole = isMentee ? "mentor" : "mentee"
    const existingConfirmedBy = (apt2 as { completed_by?: string | null }).completed_by ?? null

    // Already confirmed by this party, or session was marked as no-show — idempotent
    if (existingConfirmedBy === myRole || existingConfirmedBy === "both" || existingConfirmedBy === "no_show") {
      return NextResponse.json({ success: true })
    }

    const noteRaw = typeof body.thankYouNote === "string" ? body.thankYouNote.trim() : null
    const otherAlreadyConfirmed = existingConfirmedBy === otherRole
    const newCompletedBy = otherAlreadyConfirmed ? "both" : myRole

    const patchFull: Record<string, unknown> = {
      status: "completed",
      completed_by: newCompletedBy,
    }
    if (noteRaw) patchFull.thank_you_note = noteRaw

    let res = await supabase.from("appointments").update(patchFull).eq("id", id).select("id,status").maybeSingle()
    if (res.error && (isSupabaseMissingColumn(res.error, "completed_by") || isSupabaseMissingColumn(res.error, "thank_you_note"))) {
      res = await supabase.from("appointments").update({ status: "completed" as const }).eq("id", id).select("id,status").maybeSingle()
    }
    if (res.error) return NextResponse.json({ error: res.error.message }, { status: 500 })

    // Sync sessions_count when first confirmation sets status=completed
    if (!otherAlreadyConfirmed) {
      const { count: completedCount } = await supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("mentor_profile_id", apt2.mentor_profile_id)
        .eq("status", "completed")
      if (completedCount !== null) {
        await supabase
          .from("mentor_profiles")
          .update({ sessions_count: completedCount })
          .eq("id", apt2.mentor_profile_id)
      }
    }

    return NextResponse.json({ success: true })
  }

  // ---- No-show action ----
  if (body.action === "no_show") {
    const { data: apt3, error: apt3Err } = await supabase
      .from("appointments")
      .select("id,mentee_journey_id,mentor_profile_id,status,completed_by")
      .eq("id", id)
      .maybeSingle()
    if (apt3Err) return NextResponse.json({ error: apt3Err.message }, { status: 500 })
    if (!apt3) return NextResponse.json({ error: "Appointment not found." }, { status: 404 })

    const { data: menteePNS } = await supabase.from("mentee_profiles").select("id").eq("profile_id", user.id).maybeSingle()
    const { data: mentorRowsNS } = await supabase.from("mentor_profiles").select("id").eq("profile_id", user.id)
    const isMenteeNS = !!(menteePNS?.id && menteePNS.id === apt3.mentee_journey_id)
    const isMentorNS = (mentorRowsNS ?? []).some((r) => r.id === apt3.mentor_profile_id)
    if (!isMenteeNS && !isMentorNS) return NextResponse.json({ error: "Forbidden." }, { status: 403 })

    const existingCBNS = (apt3 as { completed_by?: string | null }).completed_by ?? null
    if (existingCBNS === "no_show" || existingCBNS === "both") {
      return NextResponse.json({ success: true })
    }

    const noteNS = typeof body.noShowNote === "string" ? body.noShowNote.trim() : null
    const patchNS: Record<string, unknown> = { status: "completed", completed_by: "no_show" }
    if (noteNS) patchNS.cancellation_reason = noteNS

    let resNS = await supabase.from("appointments").update(patchNS).eq("id", id).select("id,status").maybeSingle()
    if (resNS.error && isSupabaseMissingColumn(resNS.error, "completed_by")) {
      resNS = await supabase.from("appointments").update({ status: "completed" as const }).eq("id", id).select("id,status").maybeSingle()
    }
    if (resNS.error) return NextResponse.json({ error: resNS.error.message }, { status: 500 })

    return NextResponse.json({ success: true })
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
    if (body.status === "cancelled") {
      if (!reasonRaw) {
        return NextResponse.json({ error: "Cancellation reason is required." }, { status: 400 })
      }

      const { count: cancelCount, error: countErr } = await supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("mentee_journey_id", menteeProfile.id)
        .eq("status", "cancelled")
        .eq("cancelled_by", "mentee")

      if (countErr) {
        return NextResponse.json({ error: countErr.message }, { status: 500 })
      }

      if ((cancelCount ?? 0) >= 3) {
        return NextResponse.json(
          { error: "You have reached the maximum of 3 cancellations." },
          { status: 403 },
        )
      }
    }

    const patch: {
      status: AppointmentStatus
      cancellation_reason?: string | null
      cancelled_by?: string | null
    } = {
      status: body.status,
    }
    if (body.status === "cancelled") {
      patch.cancelled_by = "mentee"
      patch.cancellation_reason = reasonRaw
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
