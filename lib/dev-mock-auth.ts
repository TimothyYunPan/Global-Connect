import type { User } from "@supabase/supabase-js"

export const DEV_MOCK_COOKIE = "gc_dev_mock"

/** Stable dev mentee profile id (profiles / mentee_profiles); no auth.users row required. */
export const DEV_MOCK_USER_ID = "33333333-3333-3333-3333-333333333333"

export const DEV_MOCK_MENTEE_EMAIL =
  process.env.DEV_MOCK_MENTEE_EMAIL?.trim() || "dev-mentee@example.com"

export const DEV_MOCK_MENTEE_PASSWORD =
  process.env.DEV_MOCK_MENTEE_PASSWORD?.trim() || "dev-mentee-password"

export function isDevMockAuthEnabled() {
  return process.env.NODE_ENV === "development"
}

export function isDevMockUserId(id: string | undefined | null) {
  return Boolean(id && id === DEV_MOCK_USER_ID)
}

export function createDevMockUser(): User {
  const now = new Date().toISOString()
  return {
    id: DEV_MOCK_USER_ID,
    aud: "authenticated",
    role: "authenticated",
    email: DEV_MOCK_MENTEE_EMAIL,
    email_confirmed_at: now,
    phone: "",
    confirmed_at: now,
    last_sign_in_at: now,
    app_metadata: { provider: "dev-mock", providers: ["dev-mock"] },
    user_metadata: { full_name: "Dev Mentee" },
    identities: [],
    created_at: now,
    updated_at: now,
    is_anonymous: false,
  }
}
