import { cookies } from "next/headers"
import type { User } from "@supabase/supabase-js"
import {
  createDevMockUser,
  DEV_MOCK_COOKIE,
  DEV_MOCK_MENTEE_EMAIL,
  DEV_MOCK_USER_ID,
  isDevMockAuthEnabled,
  isDevMockUserId,
} from "@/lib/dev-mock-auth"
import { getSupabaseAdminClient } from "@/lib/supabase/admin"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export async function isDevMockSessionActive(): Promise<boolean> {
  if (!isDevMockAuthEnabled()) return false
  const cookieStore = await cookies()
  return cookieStore.get(DEV_MOCK_COOKIE)?.value === "1"
}

export async function resolveInitialAuthUser(): Promise<User | null | undefined> {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) return user
  } catch {
    // fall through to dev mock cookie
  }

  if (await isDevMockSessionActive()) {
    return createDevMockUser()
  }

  return null
}

export async function resolveRequestUser(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
): Promise<User | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) return user
  } catch {
    // fall through
  }

  if (await isDevMockSessionActive()) {
    return createDevMockUser()
  }

  return null
}

export function isDevMockRequestUser(user: User | null | undefined) {
  return isDevMockUserId(user?.id)
}

/** Ensures profiles + mentee_profiles rows for offline dev mentee (service role). */
export async function ensureDevMockMenteeInDatabase(): Promise<string | null> {
  const admin = getSupabaseAdminClient()
  if (!admin) return null

  try {
    const { error: profileError } = await admin.from("profiles").upsert(
      {
        id: DEV_MOCK_USER_ID,
        email: DEV_MOCK_MENTEE_EMAIL,
        full_name: "Dev Mentee",
        role_type: "mentee",
        preferred_language: "en",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    if (profileError) return null

    const { data: menteeRow, error: menteeError } = await admin
      .from("mentee_profiles")
      .upsert(
        {
          profile_id: DEV_MOCK_USER_ID,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "profile_id" },
      )
      .select("id")
      .maybeSingle()

    if (menteeError) return null
    return menteeRow?.id ?? null
  } catch {
    return null
  }
}

export async function fetchDevMockMenteeJourneyId(): Promise<string | null> {
  const ensured = await ensureDevMockMenteeInDatabase()
  if (ensured) return ensured

  const admin = getSupabaseAdminClient()
  if (!admin) return null

  try {
    const { data } = await admin
      .from("mentee_profiles")
      .select("id")
      .eq("profile_id", DEV_MOCK_USER_ID)
      .maybeSingle()
    return data?.id ?? null
  } catch {
    return null
  }
}
