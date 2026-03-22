import assert from "node:assert/strict"
import test from "node:test"
import { handleAuthModePatch } from "../app/api/auth/mode/route"
import { handleAuthModeSwitchRequest } from "../lib/server/controllers/auth-mode-controller"

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/auth/mode", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

test("handleAuthModePatch returns 400 for invalid payload", async () => {
  const res = await handleAuthModePatch(makeRequest({ mode: "invalid" }), {
    getServerClient: async () =>
      ({
        auth: {
          getUser: async () => ({
            data: { user: { id: "user_1" } },
          }),
        },
      }) as never,
    handleModeSwitchRequest: handleAuthModeSwitchRequest,
    resolveModeSwitchForUser: async () => ({
      success: true,
      userMode: "mentor",
      isMentorSetup: true,
    }),
  })

  assert.equal(res.status, 400)
})

test("handleAuthModePatch returns 401 for unauthenticated user", async () => {
  const res = await handleAuthModePatch(makeRequest({ mode: "mentor" }), {
    getServerClient: async () =>
      ({
        auth: {
          getUser: async () => ({
            data: { user: null },
          }),
        },
      }) as never,
    handleModeSwitchRequest: handleAuthModeSwitchRequest,
    resolveModeSwitchForUser: async () => ({
      success: true,
      userMode: "mentor",
      isMentorSetup: true,
    }),
  })

  assert.equal(res.status, 401)
})

test("handleAuthModePatch returns 200 for valid authenticated mode switch", async () => {
  const res = await handleAuthModePatch(makeRequest({ mode: "mentee" }), {
    getServerClient: async () =>
      ({
        auth: {
          getUser: async () => ({
            data: { user: { id: "user_1" } },
          }),
        },
      }) as never,
    handleModeSwitchRequest: handleAuthModeSwitchRequest,
    resolveModeSwitchForUser: async ({ requestedMode }) => ({
      success: true,
      userMode: requestedMode,
      isMentorSetup: true,
    }),
  })

  assert.equal(res.status, 200)
  const payload = (await res.json()) as { success: boolean; userMode: string; isMentorSetup: boolean }
  assert.deepEqual(payload, {
    success: true,
    userMode: "mentee",
    isMentorSetup: true,
  })
})
