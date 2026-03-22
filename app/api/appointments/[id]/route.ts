import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { updateAppointmentRequestSchema, updateAppointmentResponseSchema } from "@/lib/server/dto/appointments-dto"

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

  const { data: menteeProfile, error: menteeError } = await supabase
    .from("mentee_profiles")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle()

  const { data: mentorProfile, error: mentorError } = await supabase
    .from("mentor_profiles")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle()

  if (menteeError || mentorError) {
    return NextResponse.json({ error: menteeError?.message ?? mentorError?.message ?? "Failed to load profile." }, { status: 500 })
  }

  const rawBody = (await request.json().catch(() => ({}))) as unknown
  const parsedBody = updateAppointmentRequestSchema.safeParse(rawBody)
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Missing status." }, { status: 400 })
  }
  const body = parsedBody.data

  const updates = []

  // Mentee can cancel their own appointment.
  if (menteeProfile?.id && body.status === "cancelled") {
    updates.push(
      supabase
        .from("appointments")
        .update({ status: body.status })
        .eq("id", id)
        .eq("mentee_journey_id", menteeProfile.id)
        .select("id,status")
        .maybeSingle()
    )
  }

  // Mentor can confirm/cancel incoming requests for their profile.
  if (mentorProfile?.id && (body.status === "confirmed" || body.status === "cancelled")) {
    updates.push(
      supabase
        .from("appointments")
        .update({ status: body.status })
        .eq("id", id)
        .eq("mentor_profile_id", mentorProfile.id)
        .select("id,status")
        .maybeSingle()
    )
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: "Not allowed for this user or status." }, { status: 403 })
  }

  const results = await Promise.all(updates)
  const successResult = results.find((r) => r.data?.id)

  if (!successResult && results.some((r) => r.error?.message)) {
    return NextResponse.json({ error: results.find((r) => r.error)?.error?.message ?? "Update failed." }, { status: 500 })
  }
  if (!successResult?.data) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 })
  }

  const parsedResponse = updateAppointmentResponseSchema.safeParse({
    success: true,
    appointment: successResult.data,
  })
  if (!parsedResponse.success) {
    return NextResponse.json({ error: "Invalid appointment response." }, { status: 500 })
  }

  return NextResponse.json(parsedResponse.data)
}
