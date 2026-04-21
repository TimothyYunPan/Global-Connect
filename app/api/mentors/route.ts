import { NextResponse } from "next/server"
import type { MentorFocus } from "@/lib/data"
import { fetchMentorsFromDatabase } from "@/lib/server/database"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const limitParam = searchParams.get("limit")
  const limit = limitParam ? Number.parseInt(limitParam, 10) : undefined
  const focusParam = searchParams.get("focus")
  const lane: MentorFocus | "all" =
    focusParam === "study" || focusParam === "career" ? focusParam : "all"
  const mentors = await fetchMentorsFromDatabase(
    Number.isNaN(limit as number) ? undefined : limit,
    lane
  )
  return NextResponse.json({ mentors })
}
