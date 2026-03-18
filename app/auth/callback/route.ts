import { NextResponse } from "next/server"
import type { EmailOtpType } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get("code")
  const tokenHash = requestUrl.searchParams.get("token_hash")
  const type = requestUrl.searchParams.get("type")
  const next = requestUrl.searchParams.get("next") ?? "/dashboard"
  const safeNext = next.startsWith("/") ? next : "/dashboard"
  const redirectTo = new URL(safeNext, requestUrl.origin)

  try {
    const supabase = await createServerSupabaseClient()

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) {
        throw error
      }
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as EmailOtpType,
      })
      if (error) {
        throw error
      }
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      throw userError ?? new Error("Missing authenticated user after callback.")
    }

    const metadata = (user.user_metadata ?? {}) as Record<string, unknown>
    const resolvedName =
      (typeof metadata.full_name === "string" && metadata.full_name) ||
      (typeof metadata.name === "string" && metadata.name) ||
      (typeof metadata.user_name === "string" && metadata.user_name) ||
      (user.email ? user.email.split("@")[0] : "") ||
      "User"
    const resolvedAvatar =
      (typeof metadata.avatar_url === "string" && metadata.avatar_url) ||
      (typeof metadata.picture === "string" && metadata.picture) ||
      (typeof metadata.photo === "string" && metadata.photo) ||
      null

    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        email: user.email ?? null,
        full_name: resolvedName,
        avatar_url: resolvedAvatar,
        role_type: "mentee",
        preferred_language: "en",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    )

    if (profileError) {
      throw profileError
    }

    const { error: menteeError } = await supabase.from("mentee_profiles").upsert(
      {
        profile_id: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "profile_id" }
    )

    if (menteeError) {
      throw menteeError
    }

    return NextResponse.redirect(redirectTo)
  } catch (error) {
    console.error("[auth/callback] failed", {
      message: error instanceof Error ? error.message : "unknown",
    })
    return NextResponse.redirect(new URL("/login?error=auth_callback_failed", requestUrl.origin))
  }
}
