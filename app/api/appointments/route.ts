import { NextResponse } from "next/server"
import { fetchAppointmentsFromDatabase } from "@/lib/server/database"

export async function GET() {
  const appointments = await fetchAppointmentsFromDatabase()
  return NextResponse.json({ appointments })
}
