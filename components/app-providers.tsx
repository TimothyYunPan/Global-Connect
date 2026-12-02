"use client"

import { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from "react"
import { I18nProvider } from "@/lib/i18n"
import { SiteHeader } from "@/components/site-header"
import { Toaster } from "@/components/ui/sonner"
import type { ReactNode } from "react"
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"
import { isSupabaseMissingColumn } from "@/lib/supabase-schema-error"
import { createDevMockUser, isDevMockUserId } from "@/lib/dev-mock-auth"

type UserMode = "mentee" | "mentor"

/** Persists dashboard/header role; must not reuse `mentor_profiles.is_active` (that flag controls Discover listing). */
const USER_MODE_STORAGE_KEY = "global_connect_user_mode"

const NOTIFICATIONS_READ_KEY = "gc_notifications_read"

function loadReadIds(): Set<string> {
  if (typeof window === "undefined") return new Set()
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_READ_KEY)
    if (!raw) return new Set()
    return new Set(JSON.parse(raw) as string[])
  } catch {
    return new Set()
  }
}

function saveReadIds(ids: Set<string>) {
  if (typeof window === "undefined") return
  window.localStorage.setItem(NOTIFICATIONS_READ_KEY, JSON.stringify(Array.from(ids)))
}

function readStoredUserMode(): UserMode | null {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(USER_MODE_STORAGE_KEY)
  return raw === "mentor" || raw === "mentee" ? raw : null
}

function persistUserMode(mode: UserMode) {
  if (typeof window === "undefined") return
  window.localStorage.setItem(USER_MODE_STORAGE_KEY, mode)
}

export interface MentorProfile {
  mentorId: string
  name: string
  role: string
  company: string
  education: string
  originCountry: string
  destinationCountry: string
  /** Which listing row `mentorId` refers to (study vs career). */
  mentorFocus: "study" | "career"
  /** Discover listing: false while LinkedIn / profile review is pending. */
  listingActive: boolean
}

export type MentorModalIntent = "create" | "edit"

export type OpenMentorModalOptions = {
  /** Edit pathway for this exact `mentor_profiles` row (public page URL id). */
  mentorProfileId?: string
}

interface AppContextType {
  mentorModalOpen: boolean
  mentorModalIntent: MentorModalIntent
  /** When set, edit flow loads this listing instead of picking study/career in the UI. */
  mentorModalEditProfileId: string | null
  setMentorModalOpen: (open: boolean) => void
  openMentorModal: (intent?: MentorModalIntent, options?: OpenMentorModalOptions) => void
  closeMentorModal: () => void
  refreshMentorProfile: () => Promise<void>
  /** Incremented after pathway/onboarding modal saves so public mentor pages can refetch. */
  pathwaySavedRevision: number
  bumpPathwaySavedRevision: () => void
  userMode: UserMode
  setUserMode: (mode: UserMode) => void
  switchUserMode: (mode: UserMode) => Promise<boolean>
  isMentorSetup: boolean
  mentorProfile: MentorProfile | null
  completeMentorSetup: (profile: MentorProfile) => void
  authUser: User | null
  authLoading: boolean
  signOut: () => Promise<void>
  notificationCount: number
  setNotificationCount: (count: number) => void
  isNotificationRead: (id: string) => boolean
  markNotificationsRead: (ids: string[]) => void
}

const AppContext = createContext<AppContextType>({
  mentorModalOpen: false,
  mentorModalIntent: "create",
  mentorModalEditProfileId: null,
  setMentorModalOpen: () => {},
  openMentorModal: () => {},
  closeMentorModal: () => {},
  refreshMentorProfile: async () => {},
  pathwaySavedRevision: 0,
  bumpPathwaySavedRevision: () => {},
  userMode: "mentee",
  setUserMode: () => {},
  switchUserMode: async () => false,
  isMentorSetup: false,
  mentorProfile: null,
  completeMentorSetup: () => {},
  authUser: null,
  authLoading: true,
  signOut: async () => {},
  notificationCount: 0,
  setNotificationCount: () => {},
  isNotificationRead: () => false,
  markNotificationsRead: () => {},
})

export function useAppContext() {
  return useContext(AppContext)
}

export function AppProviders({
  children,
  initialAuthUser: initialAuthUserProp,
}: {
  children: ReactNode
  /** Server `getUser()` from cookies; omit/`undefined` if unavailable — client falls back to `getSession()`. */
  initialAuthUser?: User | null
}) {
  const [mentorModalOpen, setMentorModalOpen] = useState(false)
  const [mentorModalIntent, setMentorModalIntent] = useState<MentorModalIntent>("create")
  const [mentorModalEditProfileId, setMentorModalEditProfileId] = useState<string | null>(null)
  const [userMode, setUserMode] = useState<UserMode>("mentee")
  const [isMentorSetup, setIsMentorSetup] = useState(false)
  const [mentorProfile, setMentorProfile] = useState<MentorProfile | null>(null)
  const [authUser, setAuthUser] = useState<User | null>(() =>
    initialAuthUserProp !== undefined ? initialAuthUserProp : null,
  )
  const [authLoading, setAuthLoading] = useState(
    () => initialAuthUserProp === undefined || Boolean(initialAuthUserProp),
  )
  const hydrateSeq = useRef(0)
  const devMockSessionLocked = isDevMockUserId(initialAuthUserProp?.id)
  const supabase = useMemo(() => {
    try {
      return createBrowserSupabaseClient()
    } catch {
      return null
    }
  }, [])

  const openMentorModal = useCallback((intent: MentorModalIntent = "create", options?: OpenMentorModalOptions) => {
    setMentorModalIntent(intent)
    const pid = options?.mentorProfileId?.trim()
    setMentorModalEditProfileId(intent === "edit" && pid ? pid : null)
    setMentorModalOpen(true)
  }, [])

  const closeMentorModal = useCallback(() => {
    setMentorModalOpen(false)
    setMentorModalIntent("create")
    setMentorModalEditProfileId(null)
  }, [])

  const completeMentorSetup = useCallback((profile: MentorProfile) => {
    setMentorProfile(profile)
    setIsMentorSetup(true)
    setUserMode("mentor")
    persistUserMode("mentor")
  }, [])

  const switchUserMode = useCallback(async (mode: UserMode) => {
    setUserMode(mode)
    persistUserMode(mode)

    if (!supabase || !authUser || !isMentorSetup) {
      return true
    }

    return true
  }, [authUser, isMentorSetup, supabase])

  const hydrateMentorState = useCallback(async (user: User | null) => {
    const seq = ++hydrateSeq.current
    const stillCurrent = () => seq === hydrateSeq.current

    if (!supabase || !user) {
      if (!stillCurrent()) return
      setIsMentorSetup(false)
      setMentorProfile(null)
      return
    }

    const loadRows = async () => {
      let { data: mentorRows, error: mentorQueryErr } = await supabase
        .from("mentor_profiles")
        .select("id,title,company,origin,destination,is_active,mentor_focus")
        .eq("profile_id", user.id)

      if (mentorQueryErr && isSupabaseMissingColumn(mentorQueryErr, "mentor_focus")) {
        const retry = await supabase
          .from("mentor_profiles")
          .select("id,title,company,origin,destination,is_active")
          .eq("profile_id", user.id)
        mentorRows = retry.data as typeof mentorRows
        mentorQueryErr = retry.error
      }

      return { mentorRows, mentorQueryErr }
    }

    let { mentorRows, mentorQueryErr } = await loadRows()
    if (mentorQueryErr) {
      const retry = await loadRows()
      mentorRows = retry.mentorRows
      mentorQueryErr = retry.mentorQueryErr
    }

    if (!stillCurrent()) return

    if (mentorQueryErr) {
      console.error("[hydrateMentorState]", mentorQueryErr.message)
      return
    }

    const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle()
    if (!stillCurrent()) return

    const mentor =
      mentorRows?.find((r: { mentor_focus?: string }) => r.mentor_focus === "study") ?? mentorRows?.[0]

    if (mentor?.id) {
      setMentorProfile({
        mentorId: mentor.id,
        name: profile?.full_name || user.email || "Mentor",
        role: mentor.title || "",
        company: mentor.company || "",
        education: "",
        originCountry: mentor.origin || "",
        destinationCountry: mentor.destination || "",
        mentorFocus:
          (mentor as { mentor_focus?: string }).mentor_focus === "career" ? "career" : "study",
        listingActive: (mentor as { is_active?: boolean }).is_active === true,
      })
      setIsMentorSetup(true)
      const stored = readStoredUserMode()
      if (stored) {
        setUserMode(stored)
      } else {
        const fallback: UserMode = mentor.is_active ? "mentor" : "mentee"
        setUserMode(fallback)
        persistUserMode(fallback)
      }
    } else {
      setIsMentorSetup(false)
      setMentorProfile(null)
      setUserMode("mentee")
    }
  }, [supabase])

  const refreshMentorProfile = useCallback(async () => {
    if (!supabase || !authUser) return
    await hydrateMentorState(authUser)
  }, [supabase, authUser, hydrateMentorState])

  const [pathwaySavedRevision, setPathwaySavedRevision] = useState(0)
  const bumpPathwaySavedRevision = useCallback(() => {
    setPathwaySavedRevision((n) => n + 1)
  }, [])

  useEffect(() => {
    if (devMockSessionLocked) {
      setAuthUser(initialAuthUserProp ?? createDevMockUser())
      void hydrateMentorState(null)
      setAuthLoading(false)
      return
    }

    if (!supabase) {
      setAuthLoading(false)
      return
    }

    let mounted = true

    if (initialAuthUserProp) {
      void hydrateMentorState(initialAuthUserProp).finally(() => {
        if (mounted) setAuthLoading(false)
      })
    }

    supabase.auth.getSession().then(async ({ data }: { data: { session: Session | null } }) => {
      if (!mounted) return
      const user = data.session?.user ?? null
      if (!user) {
        if (!initialAuthUserProp) {
          setAuthUser(null)
          await hydrateMentorState(null)
          if (mounted) setAuthLoading(false)
        }
        return
      }
      setAuthUser(user)
      await hydrateMentorState(user)
      if (mounted) setAuthLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (!mounted) return
      if (event === "SIGNED_OUT") {
        setAuthUser(null)
        void hydrateMentorState(null)
        setAuthLoading(false)
        return
      }
      const user = session?.user ?? null
      if (!user) return
      setAuthUser(user)
      setTimeout(() => {
        if (!mounted) return
        void hydrateMentorState(user).finally(() => {
          if (mounted) setAuthLoading(false)
        })
      }, 0)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [supabase, hydrateMentorState, initialAuthUserProp, devMockSessionLocked])

  const [notificationCount, setNotificationCount] = useState(0)
  // Must match server first paint (empty); loading localStorage on the client initializer breaks hydration.
  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    setReadNotificationIds(loadReadIds())
  }, [])

  const isNotificationRead = useCallback((id: string) => readNotificationIds.has(id), [readNotificationIds])

  const markNotificationsRead = useCallback((ids: string[]) => {
    setReadNotificationIds((prev) => {
      const next = new Set(prev)
      for (const id of ids) next.add(id)
      saveReadIds(next)
      return next
    })
  }, [])

  const signOut = useCallback(async () => {
    if (devMockSessionLocked || isDevMockUserId(authUser?.id)) {
      await fetch("/api/dev/mock-logout", { method: "POST" }).catch(() => undefined)
    }
    if (supabase) {
      await supabase.auth.signOut()
    }
    setAuthUser(null)
    setIsMentorSetup(false)
    setMentorProfile(null)
    setUserMode("mentee")
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(USER_MODE_STORAGE_KEY)
    }
  }, [supabase, devMockSessionLocked, authUser?.id])

  return (
    <I18nProvider>
      <AppContext.Provider
        value={{
          mentorModalOpen,
          mentorModalIntent,
          mentorModalEditProfileId,
          setMentorModalOpen,
          openMentorModal,
          closeMentorModal,
          refreshMentorProfile,
          pathwaySavedRevision,
          bumpPathwaySavedRevision,
          userMode,
          setUserMode,
          switchUserMode,
          isMentorSetup,
          mentorProfile,
          completeMentorSetup,
          authUser,
          authLoading,
          signOut,
          notificationCount,
          setNotificationCount,
          isNotificationRead,
          markNotificationsRead,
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
