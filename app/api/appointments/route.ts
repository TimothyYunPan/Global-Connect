import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import type { Appointment } from "@/lib/data"
import {
  appointmentsListResponseSchema,
  createAppointmentRequestSchema,
  createAppointmentResponseSchema,
} from "@/lib/server/dto/appointments-dto"

const TIME_SLOTS = ["9AM", "10AM", "11AM", "12PM", "1PM", "2PM", "3PM", "4PM"]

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
    const parsedEmptyResponse = appointmentsListResponseSchema.safeParse({
      appointments: [],
      metrics: { pending: 0, confirmed: 0, completed: 0, cancelled: 0 },
    })
    if (!parsedEmptyResponse.success) {
      return NextResponse.json({ error: "Invalid appointments response." }, { status: 500 })
    }
    return NextResponse.json(parsedEmptyResponse.data)
  }

  const [{ data: menteeRows, error: menteeAppointmentsError }, { data: mentorProfile, error: mentorProfileError }] =
    await Promise.all([
      supabase
        .from("appointments")
        .select("id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message")
        .eq("mentee_journey_id", menteeProfile.id)
        .order("date", { ascending: true }),
      supabase
        .from("mentor_profiles")
        .select("id")
        .eq("profile_id", user.id)
        .maybeSingle(),
    ])

  if (menteeAppointmentsError || mentorProfileError) {
    return NextResponse.json(
      { error: menteeAppointmentsError?.message ?? mentorProfileError?.message ?? "Failed to load appointments." },
      { status: 500 }
    )
  }

  const { data: mentorRows, error: mentorAppointmentsError } = mentorProfile?.id
    ? await supabase
        .from("appointments")
        .select("id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message")
        .eq("mentor_profile_id", mentorProfile.id)
        .order("date", { ascending: true })
    : { data: [], error: null as { message: string } | null }

  if (mentorAppointmentsError) {
    return NextResponse.json({ error: mentorAppointmentsError.message }, { status: 500 })
  }

  const sentAppointments = ((menteeRows ?? []) as Array<{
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

  const receivedAppointments = ((mentorRows ?? []) as Array<{
    id: string
    mentor_profile_id: string
    mentor_display_name: string
    mentor_display_name_zh: string | null
    date: string
    time_slot: string
    status: Appointment["status"]
    type: Appointment["type"]
    message: string | null
  }>)
    .filter((row) => row.id && !sentAppointments.some((sent) => sent.id === row.id))
    .map((row) => ({
      id: row.id,
      mentorId: row.mentor_profile_id,
      mentorName: row.mentor_display_name,
      mentorNameZh: row.mentor_display_name_zh ?? row.mentor_display_name,
      date: row.date,
      timeSlot: row.time_slot,
      status: row.status,
      type: "received" as const,
      message: row.message ?? "",
    }))

  const appointments = [...sentAppointments, ...receivedAppointments].sort((a, b) =>
    `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`)
  )

  const countByStatus = async (status: Appointment["status"]) => {
    const { count: menteeCount } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("mentee_journey_id", menteeProfile.id)
      .eq("status", status)
    const { count: mentorCount } = mentorProfile?.id
      ? await supabase
          .from("appointments")
          .select("id", { count: "exact", head: true })
          .eq("mentor_profile_id", mentorProfile.id)
          .eq("status", status)
      : { count: 0 }

    return (menteeCount ?? 0) + (mentorCount ?? 0)
  }

  const [pending, confirmed, completed, cancelled] = await Promise.all([
    countByStatus("pending"),
    countByStatus("confirmed"),
    countByStatus("completed"),
    countByStatus("cancelled"),
  ])

  const parsedResponse = appointmentsListResponseSchema.safeParse({
    appointments,
    metrics: { pending, confirmed, completed, cancelled },
  })

  if (!parsedResponse.success) {
    return NextResponse.json({ error: "Invalid appointments response." }, { status: 500 })
  }

  return NextResponse.json(parsedResponse.data)
}

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const rawBody = (await request.json().catch(() => ({}))) as {
    mentorId?: string
    day?: string
    slotIndex?: number
    date?: string
    message?: string
  }

  if (!rawBody.mentorId || !rawBody.day || typeof rawBody.slotIndex !== "number" || !rawBody.date || !rawBody.message?.trim()) {
    return NextResponse.json({ error: "Missing required booking fields." }, { status: 400 })
  }

  if (rawBody.slotIndex < 0 || rawBody.slotIndex > TIME_SLOTS.length - 1) {
    return NextResponse.json({ error: "Invalid slot index." }, { status: 400 })
  }

  const parsedBody = createAppointmentRequestSchema.safeParse({
    mentorId: rawBody.mentorId,
    day: rawBody.day,
    slotIndex: rawBody.slotIndex,
    date: rawBody.date,
    message: rawBody.message.trim(),
  })
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Invalid booking payload." }, { status: 400 })
  }

  const body = parsedBody.data
  const timeSlot = TIME_SLOTS[body.slotIndex]

  const [{ data: menteeProfile, error: menteeError }, { data: mentorProfile, error: mentorError }] = await Promise.all([
    supabase
      .from("mentee_profiles")
      .select("id")
      .eq("profile_id", user.id)
      .maybeSingle(),
    supabase
      .from("mentor_profiles")
      .select("id,profiles!inner(full_name,full_name_zh)")
      .eq("id", body.mentorId)
      .eq("is_active", true)
      .maybeSingle(),
  ])

  if (menteeError || !menteeProfile?.id) {
    return NextResponse.json({ error: menteeError?.message ?? "Mentee profile not found." }, { status: 404 })
  }
  if (mentorError || !mentorProfile?.id) {
    return NextResponse.json({ error: mentorError?.message ?? "Mentor not found." }, { status: 404 })
  }

  const { data: slotRow, error: slotError } = await supabase
    .from("mentor_availability_slots")
    .select("is_available")
    .eq("mentor_profile_id", body.mentorId)
    .eq("day", body.day)
    .eq("slot_index", body.slotIndex)
    .maybeSingle()

  if (slotError) {
    return NextResponse.json({ error: slotError.message }, { status: 500 })
  }
  if (!slotRow?.is_available) {
    return NextResponse.json({ error: "Selected time slot is no longer available." }, { status: 409 })
  }

  const { data: existingConflict, error: conflictError } = await supabase
    .from("appointments")
    .select("id")
    .eq("mentor_profile_id", body.mentorId)
    .eq("date", body.date)
    .eq("time_slot", timeSlot)
    .in("status", ["pending", "confirmed"])
    .maybeSingle()

  if (conflictError) {
    return NextResponse.json({ error: conflictError.message }, { status: 500 })
  }
  if (existingConflict?.id) {
    return NextResponse.json({ error: "This slot has already been booked." }, { status: 409 })
  }

  const mentorDisplayName =
    (mentorProfile as { profiles?: { full_name?: string } | null })?.profiles?.full_name ?? "Mentor"
  const mentorDisplayNameZh =
    (mentorProfile as { profiles?: { full_name_zh?: string | null } | null })?.profiles?.full_name_zh ??
    mentorDisplayName

  const insertPayload: Record<string, string> = {
    mentor_profile_id: body.mentorId,
    mentee_journey_id: menteeProfile.id,
    mentee_profile_id: user.id,
    mentor_display_name: mentorDisplayName,
    mentor_display_name_zh: mentorDisplayNameZh,
    date: body.date,
    time_slot: timeSlot,
    status: "pending",
    type: "sent",
    message: body.message.trim(),
  }

  const { data: inserted, error: insertError } = await supabase
    .from("appointments")
    .insert(insertPayload)
    .select("id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message")
    .single()

  if (insertError || !inserted) {
    return NextResponse.json({ error: insertError?.message ?? "Failed to create appointment." }, { status: 500 })
  }

  const parsedCreateResponse = createAppointmentResponseSchema.safeParse({
    success: true,
    appointment: {
      id: inserted.id,
      mentorId: inserted.mentor_profile_id,
      mentorName: inserted.mentor_display_name,
      mentorNameZh: inserted.mentor_display_name_zh ?? inserted.mentor_display_name,
      date: inserted.date,
      timeSlot: inserted.time_slot,
      status: inserted.status,
      type: inserted.type,
      message: inserted.message ?? "",
    },
  })

  if (!parsedCreateResponse.success) {
    return NextResponse.json({ error: "Invalid appointment response." }, { status: 500 })
  }

  return NextResponse.json(parsedCreateResponse.data, { status: 201 })
}
