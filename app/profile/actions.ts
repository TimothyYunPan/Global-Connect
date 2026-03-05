"use server"

import { revalidatePath } from "next/cache"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export interface ProfileUpdateInput {
  fullName: string
  bio: string
  preferredLanguage: "en" | "zh"
  pathwayOrigin: string
  pathwayDestination: string
}

export async function updateProfileAction(input: ProfileUpdateInput) {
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
    .update({
      full_name: input.fullName,
      bio: input.bio,
      preferred_language: input.preferredLanguage,
      pathway_origin: input.pathwayOrigin,
      pathway_destination: input.pathwayDestination,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id)

  if (error) {
    throw new Error(error.message)
  }

  revalidatePath("/profile")
  return { success: true }
}
