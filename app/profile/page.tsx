import { redirect } from "next/navigation"
import { ProfileForm } from "./profile-form"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { normalizeLocale } from "@/lib/locale"

export default async function ProfilePage() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const [{ data: profile }, { data: menteeProfile }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name,email,preferred_language,created_at")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("mentee_profiles")
      .select("bio,pathway_origin,pathway_destination")
      .eq("profile_id", user.id)
      .maybeSingle(),
  ])

  const initialProfile = {
    fullName:
      profile?.full_name ??
      ((user.user_metadata?.full_name as string | undefined) ||
        (user.user_metadata?.name as string | undefined) ||
        ""),
    email: profile?.email ?? user.email ?? "",
    bio: menteeProfile?.bio ?? "",
    preferredLanguage: normalizeLocale(profile?.preferred_language),
    pathwayOrigin: menteeProfile?.pathway_origin ?? "",
    pathwayDestination: menteeProfile?.pathway_destination ?? "",
    createdAt: profile?.created_at ?? user.created_at ?? "",
  }

  return <ProfileForm initialProfile={initialProfile} />
}
