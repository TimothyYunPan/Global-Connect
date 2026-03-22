import assert from "node:assert/strict"
import test from "node:test"
import {
  buildAuthCallbackProfilePatch,
  buildRoleHydrationState,
  buildMentorOnboardingProfilePatch,
  type RoleStateSnapshot,
  resolveRoleState,
} from "../lib/server/services/role-service"

test("regular user resolves to mentee without mentor status", () => {
  const state = resolveRoleState({
    profileRoleType: "mentee",
    mentorProfileId: null,
    mentorIsActive: null,
  })

  assert.equal(state.hasMentorStatus, false)
  assert.equal(state.hasMentorProfile, false)
  assert.equal(state.resolvedRoleType, "mentee")
  assert.equal(state.preferredUserMode, "mentee")
})

test("mentor record resolves to mentor status even if profile role is missing", () => {
  const state = resolveRoleState({
    profileRoleType: null,
    mentorProfileId: "mentor_123",
    mentorIsActive: true,
  })

  assert.equal(state.hasMentorStatus, true)
  assert.equal(state.hasMentorProfile, true)
  assert.equal(state.resolvedRoleType, "mentor")
  assert.equal(state.preferredUserMode, "mentor")
})

test("mentor record with inactive flag resolves user mode to mentee but keeps mentor status", () => {
  const state = resolveRoleState({
    profileRoleType: "mentor",
    mentorProfileId: "mentor_123",
    mentorIsActive: false,
  })

  assert.equal(state.hasMentorStatus, true)
  assert.equal(state.hasMentorProfile, true)
  assert.equal(state.resolvedRoleType, "mentor")
  assert.equal(state.preferredUserMode, "mentee")
})

test("auth callback patch never downgrades mentor role", () => {
  const mentorState = resolveRoleState({
    profileRoleType: "mentor",
    mentorProfileId: "mentor_123",
    mentorIsActive: true,
  })
  const mentorPatch = buildAuthCallbackProfilePatch({
    currentProfileRoleType: "mentor",
    roleState: mentorState,
  })
  assert.deepEqual(mentorPatch, {})

  const promotedPatch = buildAuthCallbackProfilePatch({
    currentProfileRoleType: "mentee",
    roleState: mentorState,
  })
  assert.deepEqual(promotedPatch, { role_type: "mentor" })
})

test("mentor onboarding patch enforces mentor role contract", () => {
  assert.deepEqual(buildMentorOnboardingProfilePatch(), {
    role_type: "mentor",
    preferred_language: "en",
  })
})

test("role hydration state returns mentor payload when mentor profile exists", () => {
  const roleSnapshot: RoleStateSnapshot = {
    profile: {
      fullName: "Alex Liu",
      roleType: "mentor",
      preferredLanguage: "en",
    },
    mentor: {
      id: "mentor_123",
      isActive: true,
      title: "Product Manager",
      company: "Stripe",
      origin: "Taiwan",
      destination: "USA",
    },
    roleState: resolveRoleState({
      profileRoleType: "mentor",
      mentorProfileId: "mentor_123",
      mentorIsActive: true,
    }),
    errors: {
      profileError: null,
      mentorError: null,
    },
  }

  const hydrated = buildRoleHydrationState({
    roleSnapshot,
    fallbackDisplayName: "fallback@example.com",
  })

  assert.equal(hydrated.hasMentorStatus, true)
  assert.equal(hydrated.isMentorSetup, true)
  assert.equal(hydrated.userMode, "mentor")
  assert.deepEqual(hydrated.mentorProfile, {
    mentorId: "mentor_123",
    name: "Alex Liu",
    role: "Product Manager",
    company: "Stripe",
    education: "",
    originCountry: "Taiwan",
    destinationCountry: "USA",
  })
})

test("role hydration state falls back to mentee when mentor profile is absent", () => {
  const roleSnapshot: RoleStateSnapshot = {
    profile: {
      fullName: "No Mentor User",
      roleType: "mentee",
      preferredLanguage: "en",
    },
    mentor: null,
    roleState: resolveRoleState({
      profileRoleType: "mentee",
      mentorProfileId: null,
      mentorIsActive: null,
    }),
    errors: {
      profileError: null,
      mentorError: null,
    },
  }

  const hydrated = buildRoleHydrationState({
    roleSnapshot,
    fallbackDisplayName: "fallback@example.com",
  })

  assert.equal(hydrated.hasMentorStatus, false)
  assert.equal(hydrated.isMentorSetup, false)
  assert.equal(hydrated.userMode, "mentee")
  assert.equal(hydrated.mentorProfile, null)
})
