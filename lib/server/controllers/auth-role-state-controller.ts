import type { SupabaseClient } from "@supabase/supabase-js"
import { buildRoleHydrationState, fetchRoleStateSnapshot } from "../services/role-service"

type DbClient = SupabaseClient

export async function resolveAuthRoleStateForUser(params: {
  supabase: DbClient
  userId: string
  fallbackDisplayName: string
}) {
  const snapshot = await fetchRoleStateSnapshot(params.supabase, params.userId)
  const hydrated = buildRoleHydrationState({
    roleSnapshot: snapshot,
    fallbackDisplayName: params.fallbackDisplayName,
  })

  return {
    snapshot,
    hydrated,
  }
}
