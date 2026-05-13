/**
 * One-off: activate mentor listing(s) in DB (manual review).
 * Usage: node scripts/approve-mentor.mjs <uuid>
 * UUID = auth user id / profiles.id (mentor_profiles.profile_id) OR mentor_profiles.id
 *
 * Loads NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.local or .env
 */
import { createClient } from "@supabase/supabase-js"
import { readFileSync, existsSync } from "fs"
import { resolve } from "path"

function loadEnvFromFiles() {
  for (const name of [".env.local", ".env"]) {
    const p = resolve(process.cwd(), name)
    if (!existsSync(p)) continue
    const raw = readFileSync(p, "utf8")
    for (const line of raw.split("\n")) {
      const t = line.trim()
      if (!t || t.startsWith("#")) continue
      const eq = t.indexOf("=")
      if (eq === -1) continue
      const key = t.slice(0, eq).trim()
      let val = t.slice(eq + 1).trim()
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1)
      }
      if (key && process.env[key] === undefined) process.env[key] = val
    }
  }
}

loadEnvFromFiles()

const uuid = process.argv[2]?.trim()
if (!uuid) {
  console.error("Usage: node scripts/approve-mentor.mjs <uuid>")
  process.exit(1)
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (check .env.local)",
  )
  process.exit(1)
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const patch = {
  is_active: true,
  is_verified: true,
  updated_at: new Date().toISOString(),
}

const byProfile = await admin
  .from("mentor_profiles")
  .update(patch)
  .eq("profile_id", uuid)
  .select("id")

const byId = await admin
  .from("mentor_profiles")
  .update(patch)
  .eq("id", uuid)
  .select("id")

const err1 = byProfile.error
const err2 = byId.error
const rows = [...(byProfile.data ?? []), ...(byId.data ?? [])]
const unique = [...new Set(rows.map((r) => r.id))]

if (err1 && err2) {
  console.error("Update failed:", err1.message || err2.message)
  process.exit(1)
}

if (unique.length === 0) {
  console.warn(
    "No mentor_profiles row matched profile_id or id =",
    uuid,
    "(already inactive=false rows might still match — check Supabase Table Editor)",
  )
  process.exit(2)
}

console.log("Activated mentor listing(s):", unique.join(", "))
