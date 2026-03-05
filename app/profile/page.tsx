import { redirect } from "next/navigation"
import { ProfileForm } from "./profile-form"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export default async function ProfilePage() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name,email,bio,preferred_language,pathway_origin,pathway_destination,created_at")
    .eq("id", user.id)
    .maybeSingle()

  const initialProfile = {
    fullName:
      profile?.full_name ??
      ((user.user_metadata?.full_name as string | undefined) ||
        (user.user_metadata?.name as string | undefined) ||
        ""),
    email: profile?.email ?? user.email ?? "",
    bio: profile?.bio ?? "",
    preferredLanguage: (profile?.preferred_language as "en" | "zh" | null) ?? "en",
    pathwayOrigin: profile?.pathway_origin ?? "",
    pathwayDestination: profile?.pathway_destination ?? "",
    createdAt: profile?.created_at ?? user.created_at ?? "",
  }

  return <ProfileForm initialProfile={initialProfile} />
}
