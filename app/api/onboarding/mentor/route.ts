import { NextResponse } from "next/server"
import { createMentorFromOnboarding } from "@/lib/server/database"
import type { Milestone } from "@/lib/data"

interface MentorOnboardingPayload {
  name: string
  role: string
  company: string
  education?: string
  origin: string
  destination: string
  timezone: string
  milestones: Milestone[]
  availability: Record<string, boolean[]>
}

function isValidPayload(payload: Partial<MentorOnboardingPayload>): payload is MentorOnboardingPayload {
  if (!payload.name || !payload.role || !payload.company || !payload.origin || !payload.destination || !payload.timezone) {
    return false
  }
  if (!Array.isArray(payload.milestones)) {
    return false
  }
  if (!payload.availability || typeof payload.availability !== "object") {
    return false
  }
  return true
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as Partial<MentorOnboardingPayload>
    if (!isValidPayload(payload)) {
      return NextResponse.json({ error: "Invalid mentor onboarding payload." }, { status: 400 })
    }

    const created = await createMentorFromOnboarding(payload)
    return NextResponse.json({ success: true, ...created }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create mentor profile."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
