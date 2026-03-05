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

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }

    let mounted = true
    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      if (!mounted) return
      setAuthUser(data.session?.user ?? null)
      setAuthLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      setAuthUser(session?.user ?? null)
      setAuthLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [supabase])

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
