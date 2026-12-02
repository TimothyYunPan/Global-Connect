import { NextResponse } from "next/server"
import type { User } from "@supabase/supabase-js"
import {
  DEV_MOCK_COOKIE,
  DEV_MOCK_MENTEE_EMAIL,
  DEV_MOCK_MENTEE_PASSWORD,
  DEV_MOCK_USER_ID,
  isDevMockAuthEnabled,
} from "@/lib/dev-mock-auth"
import { ensureDevMockMenteeInDatabase } from "@/lib/server/dev-auth"
import { getSupabaseAdminClient } from "@/lib/supabase/admin"
import { createServerSupabaseClient } from "@/lib/supabase/server"

async function ensureMenteeRecords(supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>, user: User) {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>
  const resolvedName =
    (typeof metadata.full_name === "string" && metadata.full_name) ||
    (typeof metadata.name === "string" && metadata.name) ||
    "Dev Mentee"

  const { error: profileError } = await supabase.from("profiles").upsert(
    {
      id: user.id,
      email: user.email ?? DEV_MOCK_MENTEE_EMAIL,
      full_name: resolvedName,
      role_type: "mentee",
      preferred_language: "en",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  )

  if (profileError) {
    throw profileError
  }

  const { error: menteeError } = await supabase.from("mentee_profiles").upsert(
    {
      profile_id: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "profile_id" },
  )

  if (menteeError) {
    throw menteeError
  }
}

function withDevMockCookie(response: NextResponse) {
  response.cookies.set(DEV_MOCK_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  })
  return response
}

export async function POST() {
  if (!isDevMockAuthEnabled()) {
    return NextResponse.json({ error: "Not available outside development." }, { status: 403 })
  }

  const admin = getSupabaseAdminClient()

  if (admin) {
    try {
      const { error: createError } = await admin.auth.admin.createUser({
        email: DEV_MOCK_MENTEE_EMAIL,
        password: DEV_MOCK_MENTEE_PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: "Dev Mentee" },
      })

      if (createError && !/already|registered|exists/i.test(createError.message)) {
        throw createError
      }

      const supabase = await createServerSupabaseClient()
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: DEV_MOCK_MENTEE_EMAIL,
        password: DEV_MOCK_MENTEE_PASSWORD,
      })

      if (signInError || !signInData.user) {
        throw signInError ?? new Error("Failed to sign in dev mentee.")
      }

      await ensureMenteeRecords(supabase, signInData.user)

      const res = NextResponse.json({
        ok: true,
        mode: "supabase",
        email: DEV_MOCK_MENTEE_EMAIL,
        userId: signInData.user.id,
      })
      res.cookies.set(DEV_MOCK_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 })
      return res
    } catch {
      // Fall back to cookie-only dev session when Auth API is unreachable.
    }
  }

  const menteeJourneyId = await ensureDevMockMenteeInDatabase()

  return withDevMockCookie(
    NextResponse.json({
      ok: true,
      mode: "offline",
      email: DEV_MOCK_MENTEE_EMAIL,
      userId: DEV_MOCK_USER_ID,
      dbReady: Boolean(menteeJourneyId),
      warning: menteeJourneyId
        ? undefined
        : "Signed in locally. Database sync failed — booking may not work until Supabase is reachable.",
    }),
  )
}
