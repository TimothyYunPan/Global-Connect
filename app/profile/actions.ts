"use server"

import { revalidatePath } from "next/cache"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import type { Locale } from "@/lib/locale"

export interface ProfileUpdateInput {
  fullName: string
  preferredLanguage: Locale
}

export interface MenteeProfileUpdateInput {
  bio: string
  pathwayOrigin: string
  pathwayDestination: string
}

export async function updateProfileIdentityAction(input: ProfileUpdateInput) {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized")
  }

  const { error } = await supabase
    .from("profiles")
    .upsert({
      id: user.id,
      email: user.email ?? null,
      full_name: input.fullName,
      preferred_language: input.preferredLanguage,
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" })

  if (error) {
    throw new Error(error.message)
  }

  revalidatePath("/profile")
  revalidatePath("/dashboard")
  return { success: true }
}

export async function updateMenteeProfileAction(input: MenteeProfileUpdateInput) {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized")
  }

  const { error } = await supabase
    .from("mentee_profiles")
    .upsert({
      profile_id: user.id,
      bio: input.bio,
      pathway_origin: input.pathwayOrigin,
      pathway_destination: input.pathwayDestination,
      updated_at: new Date().toISOString(),
    }, { onConflict: "profile_id" })

  if (error) {
    throw new Error(error.message)
  }

  revalidatePath("/profile")
  revalidatePath("/dashboard")
  return { success: true }
}
