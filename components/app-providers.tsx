"use client"

import { createContext, useContext, useState, useCallback, useMemo, useEffect } from "react"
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

    const nextActive = mode === "mentor"
    const { error } = await supabase
      .from("mentor_profiles")
      .update({
        is_active: nextActive,
        updated_at: new Date().toISOString(),
      })
      .eq("profile_id", authUser.id)

    if (error) {
      return false
    }

    setUserMode(mode)
    return true
  }, [authUser, isMentorSetup, supabase])

  const hydrateMentorState = useCallback(async (user: User | null) => {
    if (!supabase || !user) {
      setIsMentorSetup(false)
      setMentorProfile(null)
      return
    }

    const [{ data: mentor }, { data: profile }] = await Promise.all([
      supabase
        .from("mentor_profiles")
        .select("id,title,company,origin,destination,is_active")
        .eq("profile_id", user.id)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle(),
    ])

    if (mentor?.id) {
      setMentorProfile({
        mentorId: mentor.id,
        name: profile?.full_name || user.email || "Mentor",
        role: mentor.title || "",
        company: mentor.company || "",
        education: "",
        originCountry: mentor.origin || "",
        destinationCountry: mentor.destination || "",
      })
      setIsMentorSetup(true)
      setUserMode(mentor.is_active ? "mentor" : "mentee")
    } else {
      setIsMentorSetup(false)
      setMentorProfile(null)
      setUserMode("mentee")
    }
  }, [supabase])

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }

    let mounted = true
    supabase.auth.getSession().then(async ({ data }: { data: { session: Session | null } }) => {
      if (!mounted) return
      const user = data.session?.user ?? null
      setAuthUser(user)
      await hydrateMentorState(user)
      setAuthLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event: AuthChangeEvent, session: Session | null) => {
      const user = session?.user ?? null
      setAuthUser(user)
      await hydrateMentorState(user)
      setAuthLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [supabase, hydrateMentorState])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setAuthUser(null)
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
