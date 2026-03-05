"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export default function SignOutPage() {
  const router = useRouter()

  useEffect(() => {
    const timer = setTimeout(() => {
      router.push("/")
    }, 3000)
    return () => clearTimeout(timer)
  }, [router])

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] max-w-3xl items-center justify-center px-4 py-20 text-center">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">
          You have been successfully signed out.
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Redirecting to home in 3 seconds...
        </p>
      </div>
    </div>
  )
}
