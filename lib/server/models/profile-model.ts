import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js"

type DbClient = SupabaseClient

export type ProfileRoleType = "mentee" | "mentor"

export interface ProfileRoleSignalsRow {
  full_name: string | null
  role_type: ProfileRoleType | null
  preferred_language: string | null
}

export interface ProfileUpsertInput {
  id: string
  email: string | null
  full_name: string
  avatar_url: string | null
  updated_at: string
  role_type?: ProfileRoleType
  preferred_language?: string
}

export interface MenteeProfileUpsertInput {
  profile_id: string
  updated_at: string
  pathway_origin?: string
  pathway_destination?: string
}

export async function fetchProfileRoleSignalsByUserId(
  supabase: DbClient,
  userId: string
): Promise<{ data: ProfileRoleSignalsRow | null; error: PostgrestError | null }> {
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name,role_type,preferred_language")
    .eq("id", userId)
    .maybeSingle()

  return {
    data: (data as ProfileRoleSignalsRow | null) ?? null,
    error,
  }
}

export async function upsertProfileById(
  supabase: DbClient,
  input: ProfileUpsertInput
): Promise<{ error: PostgrestError | null }> {
  const { error } = await supabase
    .from("profiles")
    .upsert(input, { onConflict: "id" })

  return { error }
}

export async function upsertMenteeProfileByProfileId(
  supabase: DbClient,
  input: MenteeProfileUpsertInput
): Promise<{ error: PostgrestError | null }> {
  const { error } = await supabase
    .from("mentee_profiles")
    .upsert(input, { onConflict: "profile_id" })

  return { error }
}
