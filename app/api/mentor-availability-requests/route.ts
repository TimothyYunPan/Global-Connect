import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import {
  isSlotStartInFuture,
  nextFourteenDateStringsInTimezone,
} from "@/lib/mentor-availability-slot"
import {
  mergeAvailabilityRowsForRollingWindow,
  type MentorAvailabilitySlotRow,
} from "@/lib/mentor-availability-grid"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    mentorProfileId?: string
    message?: string
  }

  const mentorProfileId =
    typeof body.mentorProfileId === "string" ? body.mentorProfileId.trim() : ""
  const message =
    typeof body.message === "string" && body.message.trim()
      ? body.message.trim()
      : "A mentee kindly hopes you might open some available times next week."

  if (!mentorProfileId) {
    return NextResponse.json({ error: "Missing mentor profile id." }, { status: 400 })
  }

  const { data: menteeRow, error: menteeErr } = await supabase
    .from("mentee_profiles")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle()

  if (menteeErr) {
    return NextResponse.json({ error: menteeErr.message }, { status: 500 })
  }
  if (!menteeRow?.id) {
    return NextResponse.json({ error: "Mentee profile not found." }, { status: 404 })
  }

  const { data: mentorRow, error: mentorErr } = await supabase
    .from("mentor_profiles")
    .select("id,profile_id,timezone")
    .eq("id", mentorProfileId)
    .maybeSingle()

  if (mentorErr) {
    return NextResponse.json({ error: mentorErr.message }, { status: 500 })
  }
  if (!mentorRow) {
    return NextResponse.json({ error: "Mentor not found." }, { status: 404 })
  }
  if (mentorRow.profile_id === user.id) {
    return NextResponse.json({ error: "You cannot send this to yourself." }, { status: 403 })
  }

  const mentorTimezone =
    typeof mentorRow.timezone === "string" && mentorRow.timezone.trim()
      ? mentorRow.timezone.trim()
      : "UTC"
  const nextDates = new Set(nextFourteenDateStringsInTimezone(mentorTimezone))

  const { data: availRows, error: availErr } = await supabase
    .from("mentor_availability_slots")
    .select("day,calendar_date,slot_index,is_available")
    .eq("mentor_profile_id", mentorProfileId)

  if (availErr) {
    return NextResponse.json({ error: availErr.message }, { status: 500 })
  }

  const availability = mergeAvailabilityRowsForRollingWindow(
    (availRows ?? []) as MentorAvailabilitySlotRow[],
    mentorTimezone,
  )
  const now = new Date()
  let hasBookableSlot = false
  for (const [dateIso, row] of Object.entries(availability)) {
    if (!nextDates.has(dateIso)) continue
    for (let slot = 0; slot < row.length; slot += 1) {
      if (!row[slot]) continue
      if (isSlotStartInFuture(dateIso, slot, mentorTimezone, now)) {
        hasBookableSlot = true
        break
      }
    }
    if (hasBookableSlot) break
  }

  if (hasBookableSlot) {
    return NextResponse.json(
      { error: "Mentor already has open slots. No reminder needed." },
      { status: 409 },
    )
  }

  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const { count: recentCount, error: recentErr } = await supabase
    .from("mentor_availability_requests")
    .select("id", { count: "exact", head: true })
    .eq("mentor_profile_id", mentorProfileId)
    .eq("mentee_profile_id", user.id)
    .gte("created_at", oneWeekAgo)

  if (recentErr) {
    return NextResponse.json({ error: recentErr.message }, { status: 500 })
  }
  if ((recentCount ?? 0) > 0) {
    return NextResponse.json(
      { error: "You have already sent a reminder recently." },
      { status: 429 },
    )
  }

  const { error: insertErr } = await supabase.from("mentor_availability_requests").insert({
    mentor_profile_id: mentorProfileId,
    mentee_profile_id: user.id,
    message,
  })

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
