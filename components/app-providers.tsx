"use client"

import { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from "react"
import { I18nProvider } from "@/lib/i18n"
import { SiteHeader } from "@/components/site-header"
import { Toaster } from "@/components/ui/sonner"
import type { ReactNode } from "react"
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

type UserMode = "mentee" | "mentor"

interface MentorProfile {
  mentorId: string
  name: string
  role: string
  company: string
  education: string
  originCountry: string
  destinationCountry: string
}

interface RoleStateHydrationResponse {
  hasMentorStatus: boolean
  isMentorSetup: boolean
  userMode: UserMode
  mentorProfile: MentorProfile | null
}

interface ModeSwitchResponse {
  success: boolean
  userMode: UserMode
  isMentorSetup: boolean
}

interface AppContextType {
  mentorModalOpen: boolean
  setMentorModalOpen: (open: boolean) => void
  userMode: UserMode
  setUserMode: (mode: UserMode) => void
  switchUserMode: (mode: UserMode) => Promise<boolean>
  isMentorSetup: boolean
  mentorProfile: MentorProfile | null
  completeMentorSetup: (profile: MentorProfile) => void
  authUser: User | null
  authLoading: boolean
  signOut: () => Promise<void>
}

const AppContext = createContext<AppContextType>({
  mentorModalOpen: false,
  setMentorModalOpen: () => {},
  userMode: "mentee",
  setUserMode: () => {},
  switchUserMode: async () => false,
  isMentorSetup: false,
  mentorProfile: null,
  completeMentorSetup: () => {},
  authUser: null,
  authLoading: true,
  signOut: async () => {},
})

export function useAppContext() {
  return useContext(AppContext)
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [mentorModalOpen, setMentorModalOpen] = useState(false)
  const [userMode, setUserMode] = useState<UserMode>("mentee")
  const [isMentorSetup, setIsMentorSetup] = useState(false)
  const [mentorProfile, setMentorProfile] = useState<MentorProfile | null>(null)
  const [authUser, setAuthUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const isMountedRef = useRef(true)
  const authHydrationRequestRef = useRef(0)
  const supabase = useMemo(() => {
    try {
      return createBrowserSupabaseClient()
    } catch {
      return null
    }
  }, [])

  const completeMentorSetup = useCallback((profile: MentorProfile) => {
    setMentorProfile(profile)
    setIsMentorSetup(true)
    setUserMode("mentor")
  }, [])

  const switchUserMode = useCallback(async (mode: UserMode) => {
    if (!supabase) {
      setUserMode(mode)
      return true
    }

    if (!authUser || !isMentorSetup) {
      setUserMode(mode)
      return true
    }

    try {
      const res = await fetch("/api/auth/mode", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      })
      if (!res.ok) {
        return false
      }

      const payload = (await res.json()) as Partial<ModeSwitchResponse>
      if (typeof payload.success !== "boolean" || (payload.userMode !== "mentee" && payload.userMode !== "mentor")) {
        return false
      }

      setIsMentorSetup(Boolean(payload.isMentorSetup))
      if (payload.isMentorSetup === false) {
        setMentorProfile(null)
      }
      setUserMode(payload.userMode)
      return payload.success
    } catch {
      return false
    }
  }, [authUser, isMentorSetup, supabase])

  const hydrateMentorState = useCallback(async (user: User | null, requestId: number) => {
    const isCurrentRequest = () =>
      isMountedRef.current && requestId === authHydrationRequestRef.current

    if (!supabase || !user) {
      if (!isCurrentRequest()) {
        return
      }
      setIsMentorSetup(false)
      setMentorProfile(null)
      setUserMode("mentee")
      return
    }

    try {
      const res = await fetch("/api/auth/role-state", {
        method: "GET",
        cache: "no-store",
      })
      if (!res.ok) {
        throw new Error("Failed to fetch role state.")
      }

      const payload = (await res.json()) as Partial<RoleStateHydrationResponse>

      const isMentorSetup = Boolean(payload.isMentorSetup)
      const userMode: UserMode = payload.userMode === "mentor" ? "mentor" : "mentee"

      if (!isCurrentRequest()) {
        return
      }

      setIsMentorSetup(isMentorSetup)
      setMentorProfile(isMentorSetup ? payload.mentorProfile ?? null : null)
      setUserMode(userMode)
    } catch {
      if (!isCurrentRequest()) {
        return
      }
      setIsMentorSetup(false)
      setMentorProfile(null)
      setUserMode("mentee")
    }
  }, [supabase])

  useEffect(() => {
    return () => {
      isMountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }

    const runHydration = async (user: User | null) => {
      const requestId = authHydrationRequestRef.current + 1
      authHydrationRequestRef.current = requestId
      if (!isMountedRef.current) {
        return
      }
      setAuthLoading(true)
      setAuthUser(user)
      await hydrateMentorState(user, requestId)

      if (!isMountedRef.current || requestId !== authHydrationRequestRef.current) {
        return
      }
      setAuthLoading(false)
    }

    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      void runHydration(data.session?.user ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event: AuthChangeEvent, session: Session | null) => {
      const user = session?.user ?? null
      await runHydration(user)
    })

    return () => {
      authHydrationRequestRef.current += 1
      subscription.unsubscribe()
    }
  }, [supabase, hydrateMentorState])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setAuthUser(null)
    setIsMentorSetup(false)
    setMentorProfile(null)
    setUserMode("mentee")
  }, [supabase])

  return (
    <I18nProvider>
      <AppContext.Provider
        value={{
          mentorModalOpen,
          setMentorModalOpen,
          userMode,
          setUserMode,
          switchUserMode,
          isMentorSetup,
          mentorProfile,
          completeMentorSetup,
          authUser,
          authLoading,
          signOut,
        }}
      >
        <div className="flex min-h-screen flex-col bg-background">
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <Toaster />
        </div>
      </AppContext.Provider>
    </I18nProvider>
  )
}
