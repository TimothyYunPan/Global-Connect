export { isAppointmentExpired } from "@/lib/appointment-time"

const ASKED_KEY_MENTOR = "gc_completion_asked_mentor"
const ASKED_KEY_MENTEE = "gc_completion_asked_mentee"

function keyForRole(role: "mentor" | "mentee") {
  return role === "mentor" ? ASKED_KEY_MENTOR : ASKED_KEY_MENTEE
}

export function loadAskedIds(role: "mentor" | "mentee"): Set<string> {
  if (typeof window === "undefined") return new Set()
  try {
    const raw = window.localStorage.getItem(keyForRole(role))
    const parsed: unknown = JSON.parse(raw ?? "[]")
    return new Set(Array.isArray(parsed) ? (parsed as string[]) : [])
  } catch {
    return new Set()
  }
}

export function markAsked(id: string, role: "mentor" | "mentee"): void {
  if (typeof window === "undefined") return
  try {
    const ids = loadAskedIds(role)
    ids.add(id)
    window.localStorage.setItem(keyForRole(role), JSON.stringify([...ids]))
  } catch { /* storage unavailable */ }
}

export function buildThankYouTemplate(mentorName: string, yourName: string): string {
  return `Hi ${mentorName},

I just wanted to take a moment to say thank you for the coffee chat. Our conversation genuinely helped me, and I'm still reflecting on what you shared.

[Something specific you learned or that stuck with you — the more specific, the more meaningful it'll be for your mentor!]

Based on your advice, I plan to [your next step or action item].

I really appreciate how open and generous you were with your time and experience. It means a lot to have someone willing to share the path they've walked.

With gratitude,
${yourName}`
}
