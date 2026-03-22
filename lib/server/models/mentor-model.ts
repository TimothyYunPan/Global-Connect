import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js"

type DbClient = SupabaseClient

export interface MentorRoleSignalsRow {
  id: string
  title: string
  company: string
  origin: string
  destination: string
  is_active: boolean
}

export interface MentorProfileUpsertInput {
  profile_id: string
  title: string
  title_zh: string
  company: string
  origin: string
  origin_flag: string
  destination: string
  destination_flag: string
  industry: string
  timezone: string
  is_active: boolean
}

export interface MentorMilestoneInsertInput {
  mentor_profile_id: string
  sort_order: number
  type: "origin" | "education" | "destination" | "career"
  label: string
  flag: string | null
  year: string | null
}

export interface MentorAvailabilityInsertInput {
  mentor_profile_id: string
  day: string
  slot_index: number
  is_available: boolean
}

export interface MentorModeUpdateInput {
  profile_id: string
  is_active: boolean
  updated_at: string
}

export async function fetchMentorRoleSignalsByProfileId(
  supabase: DbClient,
  profileId: string
): Promise<{ data: MentorRoleSignalsRow | null; error: PostgrestError | null }> {
  const { data, error } = await supabase
    .from("mentor_profiles")
    .select("id,title,company,origin,destination,is_active")
    .eq("profile_id", profileId)
    .maybeSingle()

  return {
    data: (data as MentorRoleSignalsRow | null) ?? null,
    error,
  }
}

export async function upsertMentorProfileByProfileId(
  supabase: DbClient,
  input: MentorProfileUpsertInput
): Promise<{ data: { id: string } | null; error: PostgrestError | null }> {
  const { data, error } = await supabase
    .from("mentor_profiles")
    .upsert(input, { onConflict: "profile_id" })
    .select("id")
    .single()

  return {
    data: (data as { id: string } | null) ?? null,
    error,
  }
}

export async function deleteMentorMilestonesByMentorId(
  supabase: DbClient,
  mentorId: string
): Promise<{ error: PostgrestError | null }> {
  const { error } = await supabase
    .from("mentor_milestones")
    .delete()
    .eq("mentor_profile_id", mentorId)

  return { error }
}

export async function insertMentorMilestones(
  supabase: DbClient,
  rows: MentorMilestoneInsertInput[]
): Promise<{ error: PostgrestError | null }> {
  if (rows.length === 0) {
    return { error: null }
  }

  const { error } = await supabase
    .from("mentor_milestones")
    .insert(rows)

  return { error }
}

export async function deleteMentorAvailabilityByMentorId(
  supabase: DbClient,
  mentorId: string
): Promise<{ error: PostgrestError | null }> {
  const { error } = await supabase
    .from("mentor_availability_slots")
    .delete()
    .eq("mentor_profile_id", mentorId)

  return { error }
}

export async function insertMentorAvailability(
  supabase: DbClient,
  rows: MentorAvailabilityInsertInput[]
): Promise<{ error: PostgrestError | null }> {
  if (rows.length === 0) {
    return { error: null }
  }

  const { error } = await supabase
    .from("mentor_availability_slots")
    .insert(rows)

  return { error }
}

export async function updateMentorModeByProfileId(
  supabase: DbClient,
  input: MentorModeUpdateInput
): Promise<{ error: PostgrestError | null }> {
  const { error } = await supabase
    .from("mentor_profiles")
    .update({
      is_active: input.is_active,
      updated_at: input.updated_at,
    })
    .eq("profile_id", input.profile_id)

  return { error }
}
