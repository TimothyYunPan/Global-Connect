import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { isSupabaseMissingColumn } from "@/lib/supabase-schema-error"
import { isInSessionWindowMessagePeriod } from "@/lib/appointment-time"

type AppointmentStatus = "pending" | "confirmed" | "finished" | "completed" | "cancelled"

function isMissingCancelMetadataColumn(error: { message?: string } | null | undefined): boolean {
  return (
    isSupabaseMissingColumn(error, "cancellation_reason") ||
    isSupabaseMissingColumn(error, "cancelled_by")
  )
}

/**
 * Keep `mentor_profiles.sessions_count` consistent across a mentor's study+career listings.
 * Count only completed sessions (`finished`/`completed`) and exclude no-show closures.
 */
async function syncMentorSessionsCountForProfile(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  mentorProfileId: string,
): Promise<void> {
  const { data: baseRow, error: baseErr } = await supabase
    .from("mentor_profiles")
    .select("id,profile_id")
    .eq("id", mentorProfileId)
    .maybeSingle()
  if (baseErr || !baseRow?.profile_id) return

  const { data: listingRows, error: listingErr } = await supabase
    .from("mentor_profiles")
    .select("id")
    .eq("profile_id", baseRow.profile_id as string)
  if (listingErr || !listingRows?.length) return

  const allMentorProfileIds = listingRows.map((r) => r.id as string)

  let counter = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .in("mentor_profile_id", allMentorProfileIds)
    .in("status", ["finished", "completed"])
    .or("completed_by.is.null,completed_by.eq.mentor,completed_by.eq.mentee,completed_by.eq.both")

  if (counter.error && isSupabaseMissingColumn(counter.error, "completed_by")) {
    counter = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .in("mentor_profile_id", allMentorProfileIds)
      .in("status", ["finished", "completed"])
  }

  const totalCompleted = counter.count
  if (counter.error || totalCompleted === null) return

  await supabase
    .from("mentor_profiles")
    .update({ sessions_count: totalCompleted })
    .in("id", allMentorProfileIds)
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
    action?: "complete" | "no_show" | "session_window_message"
    thankYouNote?: string
    noShowNote?: string
    message?: string
    meetingLink?: string | null
  }

  // ---- One-shot session-window message (mentor or mentee) ----
  if (body.action === "session_window_message") {
    const messageRaw = typeof body.message === "string" ? body.message.trim() : ""
    const meetingLinkOpt =
      typeof body.meetingLink === "string" && body.meetingLink.trim() !== ""
        ? body.meetingLink.trim()
        : ""

    if (!messageRaw) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 })
    }
    if (messageRaw.length > 2000) {
      return NextResponse.json(
        { error: "Message too long (max 2000 characters)." },
        { status: 400 },
      )
    }

    const { data: aptRow, error: aptErr } = await supabase
      .from("appointments")
      .select(
        "id,mentee_journey_id,mentor_profile_id,status,date,time_slot,pre_session_note_mentor,pre_session_note_mentee,meeting_link",
      )
      .eq("id", id)
      .maybeSingle()

    if (aptErr) {
      if (isSupabaseMissingColumn(aptErr, "pre_session_note_mentor")) {
        return NextResponse.json(
          {
            error:
              "Session window messages are not available until the database migration is applied.",
          },
          { status: 503 },
        )
      }
      return NextResponse.json({ error: aptErr.message }, { status: 500 })
    }
    if (!aptRow) {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404 })
    }

    const { data: mpTz, error: mpTzErr } = await supabase
      .from("mentor_profiles")
      .select("timezone")
      .eq("id", aptRow.mentor_profile_id as string)
      .maybeSingle()
    if (mpTzErr) {
      return NextResponse.json({ error: mpTzErr.message }, { status: 500 })
    }
    const mentorTz =
      typeof mpTz?.timezone === "string" && mpTz.timezone.trim() !== ""
        ? mpTz.timezone.trim()
        : "UTC"

    if (aptRow.status !== "confirmed") {
      return NextResponse.json(
        { error: "Only confirmed sessions accept a session window message." },
        { status: 400 },
      )
    }

    if (
      !isInSessionWindowMessagePeriod(
        new Date(),
        aptRow.date as string,
        aptRow.time_slot as string,
        mentorTz,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "You can only send this message from 30 minutes before until 30 minutes after the scheduled start.",
        },
        { status: 400 },
      )
    }

    const { data: menteeProf } = await supabase
      .from("mentee_profiles")
      .select("id")
      .eq("profile_id", user.id)
      .maybeSingle()
    const { data: mentorRows } = await supabase
      .from("mentor_profiles")
      .select("id")
      .eq("profile_id", user.id)

    const isMentee = menteeProf?.id === aptRow.mentee_journey_id
    const isMentor = (mentorRows ?? []).some((r) => r.id === aptRow.mentor_profile_id)
    if (!isMentee && !isMentor) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 })
    }

    const isZoomLink = (link: string) =>
      /^https?:\/\/([a-z0-9-]+\.)?zoom\.us\/.+/i.test(link)
    const isMeetLink = (link: string) => /^https?:\/\/meet\.google\.com\/.+/i.test(link)

    if (isMentor) {
      if (aptRow.pre_session_note_mentor) {
        return NextResponse.json(
          { error: "You have already sent your session window message." },
          { status: 409 },
        )
      }
      const patch: Record<string, unknown> = {
        pre_session_note_mentor: messageRaw,
        pre_session_note_mentor_at: new Date().toISOString(),
      }
      if (meetingLinkOpt) {
        if (!isZoomLink(meetingLinkOpt) && !isMeetLink(meetingLinkOpt)) {
          return NextResponse.json(
            { error: "Please provide a valid Google Meet or Zoom link." },
            { status: 400 },
          )
        }
        patch.meeting_link = meetingLinkOpt
      }
      const upd = await supabase
        .from("appointments")
        .update(patch)
        .eq("id", id)
        .eq("mentor_profile_id", aptRow.mentor_profile_id as string)
        .select("id")
        .maybeSingle()
      if (upd.error && isSupabaseMissingColumn(upd.error, "pre_session_note_mentor")) {
        return NextResponse.json(
          {
            error:
              "Session window messages are not available until the database migration is applied.",
          },
          { status: 503 },
        )
      }
      if (upd.error) {
        return NextResponse.json({ error: upd.error.message }, { status: 500 })
      }
      return NextResponse.json({ ok: true })
    }

    if (aptRow.pre_session_note_mentee) {
      return NextResponse.json(
        { error: "You have already sent your session window message." },
        { status: 409 },
      )
    }
    const patchMentee: Record<string, unknown> = {
      pre_session_note_mentee: messageRaw,
      pre_session_note_mentee_at: new Date().toISOString(),
    }
    if (meetingLinkOpt) {
      if (!isZoomLink(meetingLinkOpt) && !isMeetLink(meetingLinkOpt)) {
        return NextResponse.json(
          { error: "Please provide a valid Google Meet or Zoom link." },
          { status: 400 },
        )
      }
      patchMentee.meeting_link = meetingLinkOpt
    }
    const updM = await supabase
      .from("appointments")
      .update(patchMentee)
      .eq("id", id)
      .eq("mentee_journey_id", menteeProf!.id)
      .select("id")
      .maybeSingle()
    if (updM.error && isSupabaseMissingColumn(updM.error, "pre_session_note_mentee")) {
      return NextResponse.json(
        {
          error:
            "Session window messages are not available until the database migration is applied.",
        },
        { status: 503 },
      )
    }
    if (updM.error) {
      return NextResponse.json({ error: updM.error.message }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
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

    const existingConfirmedBy = (apt2 as { completed_by?: string | null }).completed_by ?? null

    // Mentee: thank-you note + record acknowledgment so dashboard refresh clears "needs confirm".
    if (isMentee && menteeP?.id === apt2.mentee_journey_id) {
      const noteRaw = typeof body.thankYouNote === "string" ? body.thankYouNote.trim() : ""
      const aptStatus = apt2.status as string

      const patch: Record<string, unknown> = {}

      if (noteRaw) {
        patch.thank_you_note = noteRaw
      }

      // Mentor closed first → mentee acknowledgment merges to `both` (even with empty thank-you).
      if (existingConfirmedBy === "mentor") {
        patch.completed_by = "both"
      } else if (
        aptStatus === "confirmed" &&
        (existingConfirmedBy === null || existingConfirmedBy === undefined)
      ) {
        // Mentee confirms session happened before mentor closes listing outcome.
        patch.status = "finished"
        patch.completed_by = "mentee"
      }

      if (Object.keys(patch).length === 0) {
        return NextResponse.json({ success: true })
      }

      let resMentee = await supabase
        .from("appointments")
        .update(patch)
        .eq("id", id)
        .eq("mentee_journey_id", menteeP.id)
        .select("id")
        .maybeSingle()

      if (
        resMentee.error &&
        patch.thank_you_note &&
        isSupabaseMissingColumn(resMentee.error, "thank_you_note")
      ) {
        const { thank_you_note: _omit, ...rest } = patch
        if (Object.keys(rest).length === 0) {
          return NextResponse.json({ success: true })
        }
        resMentee = await supabase
          .from("appointments")
          .update(rest)
          .eq("id", id)
          .eq("mentee_journey_id", menteeP.id)
          .select("id")
          .maybeSingle()
      }

      if (resMentee.error) return NextResponse.json({ error: resMentee.error.message }, { status: 500 })
      return NextResponse.json({ success: true })
    }

    if (!isMentor) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 })
    }

    // Mentor-only: affirm session happened
    if (existingConfirmedBy === "mentor" || existingConfirmedBy === "both") {
      return NextResponse.json({ success: true })
    }
    if (existingConfirmedBy === "no_show") {
      return NextResponse.json({ success: true })
    }

    const patchFull: Record<string, unknown> = {
      status: "finished",
      completed_by: "mentor",
    }

    let res = await supabase.from("appointments").update(patchFull).eq("id", id).select("id,status").maybeSingle()
    if (res.error && isSupabaseMissingColumn(res.error, "completed_by")) {
      res = await supabase.from("appointments").update({ status: "finished" as const }).eq("id", id).select("id,status").maybeSingle()
    }
    if (res.error) return NextResponse.json({ error: res.error.message }, { status: 500 })

    await syncMentorSessionsCountForProfile(supabase, apt2.mentor_profile_id as string)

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
    if (existingCBNS === "no_show") {
      return NextResponse.json({ success: true })
    }

    // Mentee: persist same closure as mentor no-show so dashboard / Finished tab update (badge + CTA).
    if (isMenteeNS && menteePNS) {
      const noteNS = typeof body.noShowNote === "string" ? body.noShowNote.trim() : null
      const patchNS: Record<string, unknown> = { status: "finished", completed_by: "no_show" }
      if (noteNS) patchNS.cancellation_reason = noteNS

      let resMenteeNs = await supabase
        .from("appointments")
        .update(patchNS)
        .eq("id", id)
        .eq("mentee_journey_id", menteePNS.id)
        .select("id,status")
        .maybeSingle()
      if (resMenteeNs.error && isSupabaseMissingColumn(resMenteeNs.error, "completed_by")) {
        resMenteeNs = await supabase
          .from("appointments")
          .update({ status: "finished" as const })
          .eq("id", id)
          .eq("mentee_journey_id", menteePNS.id)
          .select("id,status")
          .maybeSingle()
      }
      if (resMenteeNs.error) return NextResponse.json({ error: resMenteeNs.error.message }, { status: 500 })
      await syncMentorSessionsCountForProfile(supabase, apt3.mentor_profile_id as string)
      return NextResponse.json({ success: true })
    }

    if (existingCBNS === "both") {
      return NextResponse.json({ success: true })
    }

    const noteNS = typeof body.noShowNote === "string" ? body.noShowNote.trim() : null
    const patchNS: Record<string, unknown> = { status: "finished", completed_by: "no_show" }
    if (noteNS) patchNS.cancellation_reason = noteNS

    let resNS = await supabase.from("appointments").update(patchNS).eq("id", id).select("id,status").maybeSingle()
    if (resNS.error && isSupabaseMissingColumn(resNS.error, "completed_by")) {
      resNS = await supabase.from("appointments").update({ status: "finished" as const }).eq("id", id).select("id,status").maybeSingle()
    }
    if (resNS.error) return NextResponse.json({ error: resNS.error.message }, { status: 500 })
    await syncMentorSessionsCountForProfile(supabase, apt3.mentor_profile_id as string)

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
    if (apt.status === "cancelled" || apt.status === "finished" || apt.status === "completed") {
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
