import { NextResponse } from "next/server"
import { DEV_MOCK_COOKIE, isDevMockAuthEnabled } from "@/lib/dev-mock-auth"

export async function POST() {
  if (!isDevMockAuthEnabled()) {
    return NextResponse.json({ error: "Not available outside development." }, { status: 403 })
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set(DEV_MOCK_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 })
  return res
}
