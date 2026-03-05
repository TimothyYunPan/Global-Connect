import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import type { Appointment } from "@/lib/data"

export async function GET() {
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
    return NextResponse.json({
      appointments: [],
      metrics: { pending: 0, confirmed: 0, completed: 0, cancelled: 0 },
    })
  }

  const { data, error } = await supabase
    .from("appointments")
    .select("id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message")
    .eq("mentee_journey_id", menteeProfile.id)
    .order("date", { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const appointments = ((data ?? []) as Array<{
    id: string
    mentor_profile_id: string
    mentor_display_name: string
    mentor_display_name_zh: string | null
    date: string
    time_slot: string
    status: Appointment["status"]
    type: Appointment["type"]
    message: string | null
  }>).map((row) => ({
    id: row.id,
    mentorId: row.mentor_profile_id,
    mentorName: row.mentor_display_name,
    mentorNameZh: row.mentor_display_name_zh ?? row.mentor_display_name,
    date: row.date,
    timeSlot: row.time_slot,
    status: row.status,
    type: row.type,
    message: row.message ?? "",
  }))

  const countByStatus = async (status: Appointment["status"]) => {
    const { count } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("mentee_journey_id", menteeProfile.id)
      .eq("status", status)
    return count ?? 0
  }

  const [pending, confirmed, completed, cancelled] = await Promise.all([
    countByStatus("pending"),
    countByStatus("confirmed"),
    countByStatus("completed"),
    countByStatus("cancelled"),
  ])

  return NextResponse.json({
    appointments,
    metrics: { pending, confirmed, completed, cancelled },
  })
}
