import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

type CookieToSet = {
  name: string
  value: string
  options?: Record<string, unknown>
}

export async function createServerSupabaseClient() {
  const cookieStore = await cookies()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error("Missing Supabase environment variables for server auth client.")
  }

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }: CookieToSet) => {
            cookieStore.set(name, value, options as never)
          })
        } catch {
          // In some server contexts cookies may be read-only.
        }
      },
    },
  })
}
