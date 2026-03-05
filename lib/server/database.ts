import { DESTINATIONS, ORIGINS, appointments as fallbackAppointments, mentors as fallbackMentors, type Appointment, type Mentor, type Milestone } from "@/lib/data"
import { getSupabaseAdminClient } from "@/lib/supabase/admin"

type MentorProfileRow = {
  id: string
  title: string
  title_zh: string | null
  company: string
  origin: string
  origin_flag: string
  destination: string
  destination_flag: string
  industry: string
  timezone: string
  rating: number | string
  sessions_count: number
  is_active: boolean
  is_verified: boolean
  profiles: {
    full_name: string
    full_name_zh: string | null
    bio: string | null
    bio_zh: string | null
  } | null
}

type MentorMilestoneRow = {
  mentor_profile_id: string
  sort_order: number
  type: "origin" | "education" | "destination" | "career"
  label: string
  flag: string | null
  year: string | null
}

type MentorLanguageRow = {
  mentor_profile_id: string
  language: string
}

type MentorTagRow = {
  mentor_profile_id: string
  tag: string
  tag_zh: string | null
}

type MentorAvailabilityRow = {
  mentor_profile_id: string
  day: string
  slot_index: number
  is_available: boolean
}

interface CreateMentorOnboardingInput {
  name: string
  nameZh?: string
  role: string
  company: string
  education?: string
  origin: string
  destination: string
  timezone: string
  milestones: Milestone[]
  availability: Record<string, boolean[]>
}

function emptyAvailability() {
  return {
    Mon: Array.from({ length: 8 }, () => false),
    Tue: Array.from({ length: 8 }, () => false),
    Wed: Array.from({ length: 8 }, () => false),
    Thu: Array.from({ length: 8 }, () => false),
    Fri: Array.from({ length: 8 }, () => false),
    Sat: Array.from({ length: 8 }, () => false),
    Sun: Array.from({ length: 8 }, () => false),
  } as Record<string, boolean[]>
}

function buildMentorRecords({
  mentorProfiles,
  milestones,
  languages,
  tags,
  availability,
}: {
  mentorProfiles: MentorProfileRow[]
  milestones: MentorMilestoneRow[]
  languages: MentorLanguageRow[]
  tags: MentorTagRow[]
  availability: MentorAvailabilityRow[]
}): Mentor[] {
  return mentorProfiles.map((row) => {
    const profileName = row.profiles?.full_name ?? "Unknown Mentor"
    const profileNameZh = row.profiles?.full_name_zh ?? profileName
    const profileBio = row.profiles?.bio ?? ""
    const profileBioZh = row.profiles?.bio_zh ?? profileBio

    const mentorAvailability = emptyAvailability()
    availability
      .filter((a) => a.mentor_profile_id === row.id)
      .forEach((a) => {
        if (!mentorAvailability[a.day]) {
          mentorAvailability[a.day] = Array.from({ length: 8 }, () => false)
        }
        mentorAvailability[a.day][a.slot_index] = a.is_available
      })

    return {
      id: row.id,
      name: profileName,
      nameZh: profileNameZh,
      avatar: "",
      title: row.title,
      titleZh: row.title_zh ?? row.title,
      company: row.company,
      bio: profileBio,
      bioZh: profileBioZh,
      origin: row.origin,
      originFlag: row.origin_flag,
      destination: row.destination,
      destinationFlag: row.destination_flag,
      industry: row.industry,
      languages: languages
        .filter((l) => l.mentor_profile_id === row.id)
        .map((l) => l.language),
      tags: tags.filter((t) => t.mentor_profile_id === row.id).map((t) => t.tag),
      tagsZh: tags
        .filter((t) => t.mentor_profile_id === row.id)
        .map((t) => t.tag_zh ?? t.tag),
      milestones: milestones
        .filter((m) => m.mentor_profile_id === row.id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((m) => ({
          type: m.type,
          label: m.label,
          flag: m.flag ?? undefined,
          year: m.year ?? undefined,
        })),
      availability: mentorAvailability,
      timezone: row.timezone,
      rating: Number(row.rating),
      sessions: row.sessions_count,
      active: row.is_active,
      verified: row.is_verified,
    }
  })
}

export async function fetchMentorsFromDatabase(limit?: number): Promise<Mentor[]> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) {
    return typeof limit === "number" ? fallbackMentors.slice(0, limit) : fallbackMentors
  }

  let mentorsQuery = supabase
    .from("mentor_profiles")
    .select("id,title,title_zh,company,origin,origin_flag,destination,destination_flag,industry,timezone,rating,sessions_count,is_active,is_verified,profiles!inner(full_name,full_name_zh,bio,bio_zh)")
    .order("sessions_count", { ascending: false })

  if (typeof limit === "number") {
    mentorsQuery = mentorsQuery.limit(limit)
  }

  const { data: mentorProfilesData, error: mentorsError } = await mentorsQuery
  if (mentorsError || !mentorProfilesData?.length) {
    return typeof limit === "number" ? fallbackMentors.slice(0, limit) : fallbackMentors
  }

  const mentorProfiles = mentorProfilesData as unknown as MentorProfileRow[]
  const mentorIds = mentorProfiles.map((m: MentorProfileRow) => m.id)

  const [{ data: milestones }, { data: languages }, { data: tags }, { data: availability }] = await Promise.all([
    supabase
      .from("mentor_milestones")
      .select("mentor_profile_id,sort_order,type,label,flag,year")
      .in("mentor_profile_id", mentorIds),
    supabase
      .from("mentor_languages")
      .select("mentor_profile_id,language")
      .in("mentor_profile_id", mentorIds),
    supabase
      .from("mentor_tags")
      .select("mentor_profile_id,tag,tag_zh")
      .in("mentor_profile_id", mentorIds),
    supabase
      .from("mentor_availability_slots")
      .select("mentor_profile_id,day,slot_index,is_available")
      .in("mentor_profile_id", mentorIds),
  ])

  return buildMentorRecords({
    mentorProfiles,
    milestones: (milestones ?? []) as MentorMilestoneRow[],
    languages: (languages ?? []) as MentorLanguageRow[],
    tags: (tags ?? []) as MentorTagRow[],
    availability: (availability ?? []) as MentorAvailabilityRow[],
  })
}

export async function fetchMentorByIdFromDatabase(id: string): Promise<Mentor | null> {
  const all = await fetchMentorsFromDatabase()
  return all.find((m) => m.id === id) ?? null
}

export async function fetchAppointmentsFromDatabase(): Promise<Appointment[]> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) {
    return fallbackAppointments
  }

  const { data: appointmentData, error } = await supabase
    .from("appointments")
    .select("id,mentor_profile_id,mentor_display_name,mentor_display_name_zh,date,time_slot,status,type,message")
    .order("date", { ascending: true })

  if (error || !appointmentData?.length) {
    return fallbackAppointments
  }

  const rows = appointmentData as Array<{
    id: string
    mentor_profile_id: string
    mentor_display_name: string
    mentor_display_name_zh: string | null
    date: string
    time_slot: string
    status: Appointment["status"]
    type: Appointment["type"]
    message: string | null
  }>

  return rows.map((row) => ({
    id: row.id,
    mentorId: row.mentor_profile_id,
    mentorName: row.mentor_display_name,
    mentorNameZh: row.mentor_display_name_zh ?? row.mentor_display_name,
    date: row.date,
    timeSlot: row.time_slot,
    status: row.status,
    type: row.type,
    message: row.message ?? "",
  })) as Appointment[]
}

export async function createMentorFromOnboarding(input: CreateMentorOnboardingInput) {
  const supabase = getSupabaseAdminClient()
  if (!supabase) {
    throw new Error("Supabase server client is not configured.")
  }

  const origin = ORIGINS.find((o) => o.label === input.origin)
  const destination = DESTINATIONS.find((d) => d.label === input.destination)

  if (!origin || !destination) {
    throw new Error("Origin or destination is invalid.")
  }

  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .insert({
      full_name: input.name,
      full_name_zh: input.nameZh ?? input.name,
      role_type: "mentor",
      bio: "",
      bio_zh: "",
    })
    .select("id")
    .single()

  if (profileError || !profileData) {
    throw new Error(profileError?.message ?? "Failed to create profile.")
  }

  const { data: mentorData, error: mentorError } = await supabase
    .from("mentor_profiles")
    .insert({
      profile_id: profileData.id,
      title: input.role,
      title_zh: input.role,
      company: input.company,
      origin: input.origin,
      origin_flag: origin.flag,
      destination: input.destination,
      destination_flag: destination.flag,
      industry: "Tech",
      timezone: input.timezone,
      rating: 0,
      sessions_count: 0,
      is_active: true,
      is_verified: false,
    })
    .select("id")
    .single()

  if (mentorError || !mentorData) {
    throw new Error(mentorError?.message ?? "Failed to create mentor profile.")
  }

  if (input.milestones.length > 0) {
    const { error: milestonesError } = await supabase
      .from("mentor_milestones")
      .insert(
        input.milestones.map((m, i) => ({
          mentor_profile_id: mentorData.id,
          sort_order: i,
          type: m.type,
          label: m.label,
          flag: m.flag ?? null,
          year: m.year ?? null,
        }))
      )

    if (milestonesError) {
      throw new Error(milestonesError.message)
    }
  }

  const availabilityRows = Object.entries(input.availability).flatMap(([day, slots]) =>
    slots.map((isAvailable, slotIndex) => ({
      mentor_profile_id: mentorData.id,
      day,
      slot_index: slotIndex,
      is_available: isAvailable,
    }))
  )

  if (availabilityRows.length > 0) {
    const { error: availabilityError } = await supabase
      .from("mentor_availability_slots")
      .insert(availabilityRows)

    if (availabilityError) {
      throw new Error(availabilityError.message)
    }
  }

  if (input.education) {
    await supabase.from("mentor_tags").insert({
      mentor_profile_id: mentorData.id,
      tag: "Education",
      tag_zh: "教育经历",
    })
  }

  return { mentorId: mentorData.id, profileId: profileData.id }
}
