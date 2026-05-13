/**
 * Returns a normalized https URL for a LinkedIn profile, or null if invalid.
 * Accepts full URLs or partial paths like linkedin.com/in/...
 */
export function normalizeLinkedInProfileUrl(raw: string): string | null {
  const t = raw.trim()
  if (!t) return null
  try {
    const u = t.startsWith("http://") || t.startsWith("https://") ? new URL(t) : new URL(`https://${t}`)
    const host = u.hostname.replace(/^www\./, "").toLowerCase()
    if (host !== "linkedin.com") return null
    if (!u.pathname || u.pathname === "/") return null
    return u.toString()
  } catch {
    return null
  }
}
