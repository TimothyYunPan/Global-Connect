import { createServerSupabaseClient } from "../../../../lib/supabase/server"
import {
  handleAuthModeSwitchRequest,
  resolveAuthModeSwitchForUser,
} from "../../../../lib/server/controllers/auth-mode-controller"

export interface AuthModeRouteDeps {
  getServerClient: typeof createServerSupabaseClient
  handleModeSwitchRequest: typeof handleAuthModeSwitchRequest
  resolveModeSwitchForUser: typeof resolveAuthModeSwitchForUser
}

const defaultAuthModeRouteDeps: AuthModeRouteDeps = {
  getServerClient: createServerSupabaseClient,
  handleModeSwitchRequest: handleAuthModeSwitchRequest,
  resolveModeSwitchForUser: resolveAuthModeSwitchForUser,
}

export async function handleAuthModePatch(
  request: Request,
  deps: AuthModeRouteDeps = defaultAuthModeRouteDeps
) {
  const supabase = await deps.getServerClient()

  return deps.handleModeSwitchRequest(request, {
    getAuthenticatedUser: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      return { userId: user?.id ?? null }
    },
    switchModeForUser: async ({ userId, mode }) =>
      deps.resolveModeSwitchForUser({
        supabase,
        userId,
        requestedMode: mode,
      }),
  })
}

export async function PATCH(request: Request) {
  return handleAuthModePatch(request)
}
