import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "../../../../lib/supabase/server"
import { resolveAuthRoleStateForUser } from "../../../../lib/server/controllers/auth-role-state-controller"
import { authRoleStateResponseSchema } from "../../../../lib/server/dto/auth-role-state-dto"

export interface AuthRoleStateRouteDeps {
  getServerClient: typeof createServerSupabaseClient
  resolveRoleStateForUser: typeof resolveAuthRoleStateForUser
}

const defaultAuthRoleStateRouteDeps: AuthRoleStateRouteDeps = {
  getServerClient: createServerSupabaseClient,
  resolveRoleStateForUser: resolveAuthRoleStateForUser,
}

export async function handleAuthRoleStateGet(
  deps: AuthRoleStateRouteDeps = defaultAuthRoleStateRouteDeps
) {
  try {
    const supabase = await deps.getServerClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { snapshot, hydrated } = await deps.resolveRoleStateForUser({
      supabase,
      userId: user.id,
      fallbackDisplayName: user.email ?? "Mentor",
    })

    if (snapshot.errors.profileError || snapshot.errors.mentorError) {
      console.error("[auth/role-state] signal fetch partial failure", {
        userId: user.id,
        profileError: snapshot.errors.profileError?.message ?? null,
        mentorError: snapshot.errors.mentorError?.message ?? null,
      })
    }

    const parsedHydrated = authRoleStateResponseSchema.safeParse(hydrated)
    if (!parsedHydrated.success) {
      return NextResponse.json({ error: "Invalid role state response." }, { status: 500 })
    }

    return NextResponse.json(parsedHydrated.data)
  } catch (error) {
    console.error("[auth/role-state] failed", {
      message: error instanceof Error ? error.message : "unknown",
    })
    return NextResponse.json({ error: "Failed to resolve role state." }, { status: 500 })
  }
}

export async function GET() {
  return handleAuthRoleStateGet()
}
