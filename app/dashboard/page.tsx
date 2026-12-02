import { redirect } from "next/navigation"
import DashboardClient from "./dashboard-client"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { fetchDevMockMenteeJourneyId, isDevMockRequestUser, resolveRequestUser } from "@/lib/server/dev-auth"
import { getSupabaseAdminClient } from "@/lib/supabase/admin"
import type { Appointment, MentorFocus } from "@/lib/data"
import { withMentorCancellationInbox } from "@/lib/mentor-cancel-inbox"
import { withMentorPreSessionNoteInbox } from "@/lib/pre-session-note-inbox"
import { fetchMenteeAppointmentRawRows } from "@/lib/fetch-mentee-appointment-rows"
import { rowCancellationReason, rowCancelledByRaw } from "@/lib/appointment-row-fields"
import { inferBookingDomainFromStage } from "@/lib/booking-stage"

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient()
  const user = await resolveRequestUser(supabase)

  if (!user) {
    redirect("/login")
  }

  const devMockUser = isDevMockRequestUser(user)
  const dbClient = devMockUser ? getSupabaseAdminClient() ?? supabase : supabase

  const [{ data: profile }, { data: menteeProfile }, { data: mentorProfileRows }] = await Promise.all([
    dbClient
      .from("profiles")
      .select("full_name,preferred_language")
      .eq("id", user.id)
      .maybeSingle(),
    devMockUser
      ? dbClient
          .from("mentee_profiles")
          .select("id,bio,pathway_origin,pathway_destination")
          .eq("profile_id", user.id)
          .maybeSingle()
      : supabase
          .from("mentee_profiles")
          .select("id,bio,pathway_origin,pathway_destination")
          .eq("profile_id", user.id)
          .maybeSingle(),
    dbClient.from("mentor_profiles").select("id").eq("profile_id", user.id).limit(1),
  ])

  let menteeJourneyId = menteeProfile?.id ?? null
  if (devMockUser && !menteeJourneyId) {
    menteeJourneyId = await fetchDevMockMenteeJourneyId()
  }

  const mentorProfile = mentorProfileRows?.[0]

  let appointmentRows: unknown[] = []
  if (menteeJourneyId) {
    const { data, error } = await fetchMenteeAppointmentRawRows(dbClient, menteeJourneyId)
    if (error) {
      console.error("[dashboard/page] appointments query failed:", error.message)
    }
    appointmentRows = Array.isArray(data) ? data : []
  }

  const mappedRaw = (appointmentRows as Array<{
    id: string
    mentor_profile_id: string
    mentor_display_name: string
    mentor_display_name_zh: string | null
    date: string
    time_slot: string
    status: Appointment["status"]
    type: Appointment["type"]
    message: string | null
    booking_stage: string | null
    cancellation_reason?: string | null
    cancelled_by?: string | null
    completed_by?: string | null
    thank_you_note?: string | null
    created_at?: string | null
    meeting_link?: string | null
    pre_session_note_mentor?: string | null
    pre_session_note_mentor_at?: string | null
    pre_session_note_mentee?: string | null
    pre_session_note_mentee_at?: string | null
    mentor_profiles: { mentor_focus: string | null; timezone?: string | null } | { mentor_focus: string | null; timezone?: string | null }[] | null
  }>).map((row) => {
    const nested = row.mentor_profiles
    const raw = Array.isArray(nested) ? nested[0]?.mentor_focus : nested?.mentor_focus
    const tzRaw = Array.isArray(nested) ? nested[0]?.timezone : nested?.timezone
    const mentorTimezone = typeof tzRaw === "string" && tzRaw.trim() ? tzRaw.trim() : ""
    let mentorFocus: MentorFocus | null =
      raw === "career" || raw === "study" ? raw : null
    if (!mentorFocus && row.booking_stage) {
      mentorFocus = inferBookingDomainFromStage(row.booking_stage)
    }

    const cb = rowCancelledByRaw(row)
    const cancelledBy: Appointment["cancelledBy"] =
      cb === "mentor" ? "mentor" : cb === "mentee" ? "mentee" : null

    return {
      id: row.id,
      mentorId: row.mentor_profile_id,
      mentorName: row.mentor_display_name,
      mentorNameZh: row.mentor_display_name_zh ?? row.mentor_display_name,
      date: row.date,
      timeSlot: row.time_slot,
      mentorTimezone,
      status: row.status,
      /** Same as GET /api/appointments?scope=mentee — journey rows are outbound. */
      type: "sent" as const,
      message: row.message ?? "",
      bookingStage: row.booking_stage ?? null,
      mentorFocus,
      cancellationReason: rowCancellationReason(row),
      cancelledBy,
      completedBy: (row.completed_by === "mentee" ? "mentee" : row.completed_by === "mentor" ? "mentor" : row.completed_by === "both" ? "both" : row.completed_by === "no_show" ? "no_show" : null) as "mentee" | "mentor" | "both" | "no_show" | null,
      thankYouNote: row.thank_you_note ?? null,
      createdAt: row.created_at ?? null,
      meetingLink: row.meeting_link ?? null,
      preSessionNoteMentor: row.pre_session_note_mentor ?? null,
      preSessionNoteMentorAt: row.pre_session_note_mentor_at ?? null,
      preSessionNoteMentee: row.pre_session_note_mentee ?? null,
      preSessionNoteMenteeAt: row.pre_session_note_mentee_at ?? null,
    }
  })

  const appointments = withMentorPreSessionNoteInbox(
    withMentorCancellationInbox(mappedRaw),
  )

  const countByStatus = async (status: Appointment["status"]) => {
    if (!menteeJourneyId) return 0
    const { count } = await dbClient
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("mentee_journey_id", menteeJourneyId)
      .eq("status", status)
    return count ?? 0
  }

  /** Matches API metrics: closed as happened — excludes only `no_show` (legacy null/mentee/both included). */
  const countActuallyCompletedSessions = async () => {
    if (!menteeJourneyId) return 0
    const { count } = await dbClient
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("mentee_journey_id", menteeJourneyId)
      .in("status", ["finished", "completed"])
      .or("completed_by.is.null,completed_by.eq.mentor,completed_by.eq.mentee,completed_by.eq.both")
    return count ?? 0
  }

  const [pending, confirmed, completed, cancelled] = await Promise.all([
    countByStatus("pending"),
    countByStatus("confirmed"),
    countActuallyCompletedSessions(),
    countByStatus("cancelled"),
  ])

  return (
    <DashboardClient
      authenticated
      initialAppointments={appointments}
      initialMetrics={{ pending, confirmed, completed, cancelled }}
      initialScope="mentee"
      sidebarIdentity={{
        fullName: profile?.full_name || user.email || "User",
        roleType: mentorProfile?.id ? "mentor" : "mentee",
        bio: menteeProfile?.bio || "",
        preferredLanguage: (profile?.preferred_language as "en" | "zh" | null) ?? "en",
        pathwayOrigin: menteeProfile?.pathway_origin || "",
        pathwayDestination: menteeProfile?.pathway_destination || "",
      }}
    />
  )
}
