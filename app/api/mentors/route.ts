import { NextResponse } from "next/server"
import { fetchMentorsFromDatabase } from "@/lib/server/database"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const limitParam = searchParams.get("limit")
  const limit = limitParam ? Number.parseInt(limitParam, 10) : undefined
  const mentors = await fetchMentorsFromDatabase(Number.isNaN(limit as number) ? undefined : limit)
  return NextResponse.json({ mentors })
}
