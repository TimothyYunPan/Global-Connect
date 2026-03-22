import { redirect } from "next/navigation"
import DashboardClient from "./dashboard-client"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import type { Appointment } from "@/lib/data"
import { normalizeLocale } from "@/lib/locale"

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const [{ data: profile }, { data: menteeProfile }, { data: mentorProfile }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name,preferred_language")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("mentee_profiles")
      .select("id,bio,pathway_origin,pathway_destination")
      .eq("profile_id", user.id)
      .maybeSingle(),
    supabase
      .from("mentor_profiles")
      .select("id")
      .eq("profile_id", user.id)
      .maybeSingle(),
  ])

  const { data: appointmentRows } = menteeProfile?.id
    ? await supabase
        .from("appointments")
        .select("id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message")
        .eq("mentee_journey_id", menteeProfile.id)
        .order("date", { ascending: true })
    : { data: [] }

  const appointments = ((appointmentRows ?? []) as Array<{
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
    if (!menteeProfile?.id) return 0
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

  return (
    <DashboardClient
      authenticated
      initialAppointments={appointments}
      initialMetrics={{ pending, confirmed, completed, cancelled }}
      sidebarIdentity={{
        fullName: profile?.full_name || user.email || "User",
        roleType: mentorProfile?.id ? "mentor" : "mentee",
        bio: menteeProfile?.bio || "",
        preferredLanguage: normalizeLocale(profile?.preferred_language),
        pathwayOrigin: menteeProfile?.pathway_origin || "",
        pathwayDestination: menteeProfile?.pathway_destination || "",
      }}
    />
  )
}
