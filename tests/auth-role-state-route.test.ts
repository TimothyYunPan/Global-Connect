import assert from "node:assert/strict"
import test from "node:test"
import { handleAuthRoleStateGet } from "../app/api/auth/role-state/route"
import type { RoleStateSnapshot } from "../lib/server/services/role-service"

function makeRoleSnapshot(): RoleStateSnapshot {
  return {
    profile: {
      fullName: "Alex Liu",
      roleType: "mentor",
      preferredLanguage: "en",
    },
    mentor: {
      id: "mentor_1",
      isActive: true,
      title: "PM",
      company: "Stripe",
      origin: "Taiwan",
      destination: "USA",
    },
    roleState: {
      hasMentorStatus: true,
      hasMentorProfile: true,
      resolvedRoleType: "mentor",
      preferredUserMode: "mentor",
    },
    errors: {
      profileError: null,
      mentorError: null,
    },
  }
}

test("handleAuthRoleStateGet returns 401 when user is unauthenticated", async () => {
  const res = await handleAuthRoleStateGet({
    getServerClient: async () =>
      ({
        auth: {
          getUser: async () => ({
            data: { user: null },
            error: { message: "unauthorized" },
          }),
        },
      }) as never,
    resolveRoleStateForUser: async () => ({
      snapshot: makeRoleSnapshot(),
      hydrated: {
        hasMentorStatus: false,
        isMentorSetup: false,
        userMode: "mentee",
        mentorProfile: null,
      },
    }),
  })

  assert.equal(res.status, 401)
})

test("handleAuthRoleStateGet returns 200 with valid role-state payload", async () => {
  const res = await handleAuthRoleStateGet({
    getServerClient: async () =>
      ({
        auth: {
          getUser: async () => ({
            data: {
              user: {
                id: "user_1",
                email: "alex@example.com",
              },
            },
            error: null,
          }),
        },
      }) as never,
    resolveRoleStateForUser: async () => ({
      snapshot: makeRoleSnapshot(),
      hydrated: {
        hasMentorStatus: true,
        isMentorSetup: true,
        userMode: "mentor",
        mentorProfile: {
          mentorId: "mentor_1",
          name: "Alex Liu",
          role: "PM",
          company: "Stripe",
          education: "",
          originCountry: "Taiwan",
          destinationCountry: "USA",
        },
      },
    }),
  })

  assert.equal(res.status, 200)
  const payload = (await res.json()) as { userMode: string; isMentorSetup: boolean }
  assert.equal(payload.userMode, "mentor")
  assert.equal(payload.isMentorSetup, true)
})

test("handleAuthRoleStateGet returns 500 when controller returns invalid response shape", async () => {
  const res = await handleAuthRoleStateGet({
    getServerClient: async () =>
      ({
        auth: {
          getUser: async () => ({
            data: {
              user: {
                id: "user_1",
                email: "alex@example.com",
              },
            },
            error: null,
          }),
        },
      }) as never,
    resolveRoleStateForUser: async () => ({
      snapshot: makeRoleSnapshot(),
      hydrated: { invalid: true } as never,
    }),
  })

  assert.equal(res.status, 500)
})
