import type { SupabaseClient } from "@supabase/supabase-js"
import {
  authModeSwitchRequestSchema,
  authModeSwitchResponseSchema,
  type AuthModeSwitchResponse,
} from "../dto/auth-mode-dto"
import { updateMentorModeByProfileId } from "../models/mentor-model"
import { fetchRoleStateSnapshot, resolveRoleState } from "../services/role-service"

type DbClient = SupabaseClient
type UserMode = "mentee" | "mentor"

interface ResolveAuthModeSwitchDeps {
  fetchRoleStateSnapshot: typeof fetchRoleStateSnapshot
  updateMentorModeByProfileId: typeof updateMentorModeByProfileId
  nowIsoString: () => string
}

const defaultResolveAuthModeSwitchDeps: ResolveAuthModeSwitchDeps = {
  fetchRoleStateSnapshot,
  updateMentorModeByProfileId,
  nowIsoString: () => new Date().toISOString(),
}

export async function resolveAuthModeSwitchForUser(
  params: {
    supabase: DbClient
    userId: string
    requestedMode: UserMode
  },
  deps: ResolveAuthModeSwitchDeps = defaultResolveAuthModeSwitchDeps
): Promise<AuthModeSwitchResponse> {
  const snapshot = await deps.fetchRoleStateSnapshot(params.supabase, params.userId)
  const hasMentorProfile = snapshot.roleState.hasMentorProfile && Boolean(snapshot.mentor?.id)

  if (!hasMentorProfile || !snapshot.mentor) {
    return {
      success: true,
      userMode: "mentee",
      isMentorSetup: false,
    }
  }

  const nextIsActive = params.requestedMode === "mentor"
  const { error } = await deps.updateMentorModeByProfileId(params.supabase, {
    profile_id: params.userId,
    is_active: nextIsActive,
    updated_at: deps.nowIsoString(),
  })

  const resolvedRoleState = resolveRoleState({
    profileRoleType: snapshot.profile?.roleType,
    mentorProfileId: snapshot.mentor.id,
    mentorIsActive: error ? snapshot.mentor.isActive : nextIsActive,
  })

  return {
    success: !error,
    userMode: resolvedRoleState.preferredUserMode,
    isMentorSetup: true,
  }
}

export interface AuthModeSwitchHttpDeps {
  getAuthenticatedUser: () => Promise<{ userId: string | null }>
  switchModeForUser: (params: { userId: string; mode: UserMode }) => Promise<AuthModeSwitchResponse>
}

function toJsonResponse(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
    },
  })
}

export async function handleAuthModeSwitchRequest(
  request: Request,
  deps: AuthModeSwitchHttpDeps
): Promise<Response> {
  let rawPayload: unknown
  try {
    rawPayload = await request.json()
  } catch {
    return toJsonResponse({ error: "Invalid mode switch payload." }, 400)
  }

  const parsedRequest = authModeSwitchRequestSchema.safeParse(rawPayload)
  if (!parsedRequest.success) {
    return toJsonResponse({ error: "Invalid mode switch payload." }, 400)
  }

  const auth = await deps.getAuthenticatedUser()
  if (!auth.userId) {
    return toJsonResponse({ error: "Unauthorized" }, 401)
  }

  const result = await deps.switchModeForUser({
    userId: auth.userId,
    mode: parsedRequest.data.mode,
  })

  const parsedResponse = authModeSwitchResponseSchema.safeParse(result)
  if (!parsedResponse.success) {
    return toJsonResponse({ error: "Invalid mode switch response." }, 500)
  }

  return toJsonResponse(parsedResponse.data, parsedResponse.data.success ? 200 : 500)
}
