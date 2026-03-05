import { NextResponse } from "next/server"
import { fetchMentorByIdFromDatabase } from "@/lib/server/database"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const mentor = await fetchMentorByIdFromDatabase(id)

  if (!mentor) {
    return NextResponse.json({ error: "Mentor not found" }, { status: 404 })
  }

  return NextResponse.json({ mentor })
}
