import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"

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

  if (menteeError) {
    return NextResponse.json({ error: menteeError.message }, { status: 500 })
  }
  if (!menteeProfile?.id) {
    return NextResponse.json({ error: "Mentee profile not found." }, { status: 404 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    status?: "pending" | "confirmed" | "completed" | "cancelled"
  }
  if (!body.status) {
    return NextResponse.json({ error: "Missing status." }, { status: 400 })
  }

  const { data, error } = await supabase
    .from("appointments")
    .update({ status: body.status })
    .eq("id", id)
    .eq("mentee_journey_id", menteeProfile.id)
    .select("id,status")
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (!data) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 })
  }

  return NextResponse.json({ success: true, appointment: data })
}
