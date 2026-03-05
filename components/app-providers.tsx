"use client"

import { createContext, useContext, useState, useCallback } from "react"
import { I18nProvider } from "@/lib/i18n"
import { SiteHeader } from "@/components/site-header"
import { Toaster } from "@/components/ui/sonner"
import type { ReactNode } from "react"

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
}

const AppContext = createContext<AppContextType>({
  mentorModalOpen: false,
  setMentorModalOpen: () => {},
  userMode: "mentee",
  setUserMode: () => {},
  isMentorSetup: false,
  mentorProfile: null,
  completeMentorSetup: () => {},
})

export function useAppContext() {
  return useContext(AppContext)
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [mentorModalOpen, setMentorModalOpen] = useState(false)
  const [userMode, setUserMode] = useState<UserMode>("mentee")
  const [isMentorSetup, setIsMentorSetup] = useState(false)
  const [mentorProfile, setMentorProfile] = useState<MentorProfile | null>(null)

  const completeMentorSetup = useCallback((profile: MentorProfile) => {
    setMentorProfile(profile)
    setIsMentorSetup(true)
    setUserMode("mentor")
  }, [])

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
