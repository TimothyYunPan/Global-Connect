import assert from "node:assert/strict"
import test from "node:test"
import {
  handleAuthModeSwitchRequest,
  resolveAuthModeSwitchForUser,
} from "../lib/server/controllers/auth-mode-controller"
import type { RoleStateSnapshot } from "../lib/server/services/role-service"

function makeRoleSnapshot(input: {
  hasMentorProfile: boolean
  mentorIsActive?: boolean
  profileRoleType?: "mentee" | "mentor" | null
}): RoleStateSnapshot {
  const mentor = input.hasMentorProfile
    ? {
        id: "mentor_1",
        isActive: input.mentorIsActive ?? true,
        title: "PM",
        company: "Stripe",
        origin: "Taiwan",
        destination: "USA",
      }
    : null

  return {
    profile: {
      fullName: "Alex Liu",
      roleType: input.profileRoleType ?? null,
      preferredLanguage: "en",
    },
    mentor,
    roleState: {
      hasMentorStatus: input.hasMentorProfile || input.profileRoleType === "mentor",
      hasMentorProfile: input.hasMentorProfile,
      resolvedRoleType: input.hasMentorProfile || input.profileRoleType === "mentor" ? "mentor" : "mentee",
      preferredUserMode: input.hasMentorProfile && (input.mentorIsActive ?? true) ? "mentor" : "mentee",
    },
    errors: {
      profileError: null,
      mentorError: null,
    },
  }
}

test("handleAuthModeSwitchRequest returns 400 for invalid payload", async () => {
  const req = new Request("http://localhost/api/auth/mode", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "invalid-mode" }),
  })

  const res = await handleAuthModeSwitchRequest(req, {
    getAuthenticatedUser: async () => ({ userId: "user_1" }),
    switchModeForUser: async () => ({ success: true, userMode: "mentor", isMentorSetup: true }),
  })

  assert.equal(res.status, 400)
})

test("handleAuthModeSwitchRequest returns 401 for unauthorized user", async () => {
  const req = new Request("http://localhost/api/auth/mode", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "mentor" }),
  })

  const res = await handleAuthModeSwitchRequest(req, {
    getAuthenticatedUser: async () => ({ userId: null }),
    switchModeForUser: async () => ({ success: true, userMode: "mentor", isMentorSetup: true }),
  })

  assert.equal(res.status, 401)
})

test("handleAuthModeSwitchRequest returns 200 for valid mode switch", async () => {
  const req = new Request("http://localhost/api/auth/mode", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "mentee" }),
  })

  const res = await handleAuthModeSwitchRequest(req, {
    getAuthenticatedUser: async () => ({ userId: "user_1" }),
    switchModeForUser: async () => ({ success: true, userMode: "mentee", isMentorSetup: true }),
  })

  assert.equal(res.status, 200)
  const payload = (await res.json()) as { success: boolean; userMode: string; isMentorSetup: boolean }
  assert.deepEqual(payload, {
    success: true,
    userMode: "mentee",
    isMentorSetup: true,
  })
})

test("resolveAuthModeSwitchForUser updates mentor mode when mentor profile exists", async () => {
  const result = await resolveAuthModeSwitchForUser(
    {
      supabase: {} as never,
      userId: "user_1",
      requestedMode: "mentee",
    },
    {
      fetchRoleStateSnapshot: async () =>
        makeRoleSnapshot({
          hasMentorProfile: true,
          mentorIsActive: true,
          profileRoleType: "mentor",
        }),
      updateMentorModeByProfileId: async () => ({ error: null }),
      nowIsoString: () => "2026-03-22T00:00:00.000Z",
    }
  )

  assert.deepEqual(result, {
    success: true,
    userMode: "mentee",
    isMentorSetup: true,
  })
})

test("resolveAuthModeSwitchForUser returns non-fatal mentee fallback when mentor profile missing", async () => {
  const result = await resolveAuthModeSwitchForUser(
    {
      supabase: {} as never,
      userId: "user_1",
      requestedMode: "mentor",
    },
    {
      fetchRoleStateSnapshot: async () =>
        makeRoleSnapshot({
          hasMentorProfile: false,
          profileRoleType: "mentee",
        }),
      updateMentorModeByProfileId: async () => ({ error: null }),
      nowIsoString: () => "2026-03-22T00:00:00.000Z",
    }
  )

  assert.deepEqual(result, {
    success: true,
    userMode: "mentee",
    isMentorSetup: false,
  })
})
