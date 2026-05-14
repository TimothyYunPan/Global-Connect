"use client"

import { useState, useCallback, useEffect, useMemo, useOptimistic, useTransition } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { toast } from "sonner"
import { BecomeMentorModal } from "@/components/become-mentor-modal"
import { useAppContext } from "@/components/app-providers"
import { useI18n } from "@/lib/i18n"
import { appointments as fallbackAppointments, type Appointment } from "@/lib/data"
import { updateMenteeProfileAction } from "@/app/profile/actions"
import { isAppointmentExpired } from "@/lib/appointment-time"
import { isActuallyCompletedSession } from "@/lib/appointment-status"
import type { DashboardClientProps, DashboardMetrics, SidebarIdentity } from "@/app/dashboard/types"
import { MenteeDashboard } from "@/app/dashboard/_components/mentee-dashboard"
import { MentorDashboard } from "@/app/dashboard/_components/mentor-dashboard"
import { DashboardMobileRoleBar, DashboardSidebar } from "@/app/dashboard/_components/dashboard-sidebar"
import { OPEN_MENTOR_AVAILABILITY_EVENT } from "@/lib/open-mentor-availability"

export default function DashboardClient({
  authenticated,
  initialAppointments,
  initialMetrics,
  initialScope,
  sidebarIdentity,
}: DashboardClientProps) {
  const { t } = useI18n()
  const { userMode, isMentorSetup, mentorProfile, authLoading, switchUserMode } = useAppContext()
  const pathname = usePathname()
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments ?? fallbackAppointments)
  const [metrics, setMetrics] = useState<DashboardMetrics>(initialMetrics)
  const [profileState, setProfileState] = useState<SidebarIdentity>(sidebarIdentity)
  const [bioDraft, setBioDraft] = useState(sidebarIdentity.bio)
  const [isUpdatingBio, startBioTransition] = useTransition()
  const [optimisticBio, setOptimisticBio] = useOptimistic(profileState.bio, (_current, next: string) => next)
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"

  const scope = userMode === "mentor" && isMentorSetup ? "mentor" : "mentee"

  const refreshAppointments = useCallback(async () => {
    try {
      const res = await fetch(`/api/appointments?scope=${scope}`, { cache: "no-store" })
      if (!res.ok) return
      const data = await res.json()
      if (Array.isArray(data.appointments)) {
        setAppointments(data.appointments)
        if (data.metrics) {
          setMetrics({
            pending: Number(data.metrics.pending ?? 0),
            confirmed: Number(data.metrics.confirmed ?? 0),
            completed: Number(data.metrics.completed ?? 0),
            cancelled: Number(data.metrics.cancelled ?? 0),
          })
        }
      }
    } catch {
      /* silently ignore */
    }
  }, [scope])

  useEffect(() => {
    if (authLoading) return
    if (scope === initialScope) return
    let mounted = true
    async function loadAppointments() {
      try {
        const res = await fetch(`/api/appointments?scope=${scope}`, { cache: "no-store" })
        if (!res.ok) return
        const data = await res.json()
        if (mounted && Array.isArray(data.appointments)) {
          setAppointments(data.appointments)
          if (data.metrics) {
            setMetrics({
              pending: Number(data.metrics.pending ?? 0),
              confirmed: Number(data.metrics.confirmed ?? 0),
              completed: Number(data.metrics.completed ?? 0),
              cancelled: Number(data.metrics.cancelled ?? 0),
            })
          }
        }
      } catch {
        if (mounted) {
          setAppointments([])
          setMetrics({
            pending: 0,
            confirmed: 0,
            completed: 0,
            cancelled: 0,
          })
        }
      }
    }
    void loadAppointments()
    return () => {
      mounted = false
    }
  }, [authLoading, scope, initialScope])

  useEffect(() => {
    const handler = () => void refreshAppointments()
    window.addEventListener("gc:session-completed", handler)
    return () => window.removeEventListener("gc:session-completed", handler)
  }, [refreshAppointments])

  /** Same-page "Open my availability": switch to mentor tab (hash alone does not re-run pathname effects). */
  useEffect(() => {
    if (authLoading) return
    const handler = () => {
      if (!isMentorSetup) return
      if (userMode !== "mentor") void switchUserMode("mentor")
    }
    window.addEventListener(OPEN_MENTOR_AVAILABILITY_EVENT, handler)
    return () => window.removeEventListener(OPEN_MENTOR_AVAILABILITY_EVENT, handler)
  }, [authLoading, isMentorSetup, userMode, switchUserMode])

  /** `#mentor-availability` deep link: switch to mentor view so the Availability tab can open. */
  useEffect(() => {
    if (authLoading) return
    if (pathname !== "/dashboard") return
    if (typeof window === "undefined") return
    if (window.location.hash !== "#mentor-availability") return
    if (!isMentorSetup) return
    if (userMode !== "mentor") {
      void switchUserMode("mentor")
    }
  }, [authLoading, pathname, isMentorSetup, userMode, switchUserMode])

  const currentRole = userMode === "mentor" && isMentorSetup ? "mentor" : "mentee"

  const sidebarUpcomingStat = useMemo(() => {
    if (userMode === "mentor" && isMentorSetup) {
      return appointments.filter(
        (a) =>
          a.type === "received" &&
          !a.inboxKind &&
          a.status === "confirmed" &&
          !isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt),
      ).length
    }
    return appointments.filter(
      (a) =>
        a.type === "sent" &&
        !a.inboxKind &&
        a.status === "confirmed" &&
        !isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt),
    ).length
  }, [userMode, isMentorSetup, appointments])

  const sidebarCompletedStat = useMemo(() => {
    if (userMode === "mentor" && isMentorSetup) {
      return appointments.filter(
        (a) =>
          a.type === "received" &&
          !a.inboxKind &&
          isActuallyCompletedSession(a),
      ).length
    }
    return appointments.filter(
      (a) =>
        a.type === "sent" &&
        !a.inboxKind &&
        isActuallyCompletedSession(a),
    ).length
  }, [userMode, isMentorSetup, appointments])

  const handleCancelAppointment = useCallback(async (appointmentId: string, reason: string) => {
    const previousAppointments = appointments
    const previousMetrics = metrics

    const prior = appointments.find((a) => a.id === appointmentId)

    setAppointments((prev) =>
      prev.map((apt) =>
        apt.id === appointmentId
          ? { ...apt, status: "cancelled", cancelledBy: "mentee", cancellationReason: reason }
          : apt,
      ),
    )
    setMetrics((prev) => ({
      ...prev,
      pending:
        prior?.status === "pending" ? Math.max(0, prev.pending - 1) : prev.pending,
      confirmed:
        prior?.status === "confirmed" ? Math.max(0, prev.confirmed - 1) : prev.confirmed,
      cancelled: prev.cancelled + 1,
    }))

    try {
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled", cancellationReason: reason }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(data.error || t("Failed to cancel appointment.", "取消預約失敗。"))
      }
      toast.success(t("Appointment cancelled.", "預約已取消。"))
    } catch (e) {
      setAppointments(previousAppointments)
      setMetrics(previousMetrics)
      toast.error(e instanceof Error ? e.message : t("Failed to cancel appointment.", "取消預約失敗。"))
    }
  }, [appointments, metrics, t])

  const handleMentorBookingCancelled = useCallback((appointmentId: string) => {
    setAppointments((prev) =>
      prev.map((a) => (a.id === appointmentId ? { ...a, status: "cancelled" } : a)),
    )
    setMetrics((prev) => ({
      ...prev,
      confirmed: Math.max(0, prev.confirmed - 1),
      cancelled: prev.cancelled + 1,
    }))
  }, [])

  const handleSessionCompleted = useCallback(
    (
      appointmentId: string,
      thankYouNote?: string,
      meta?: { outcome?: "no_show"; role?: "mentee" | "mentor" },
    ) => {
      const role = meta?.role
      const noShow = meta?.outcome === "no_show"

      if (noShow && role === "mentee") {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointmentId
              ? { ...a, status: "finished", completedBy: "no_show" }
              : a,
          ),
        )
        setMetrics((prev) => ({
          ...prev,
          confirmed: Math.max(0, prev.confirmed - 1),
        }))
        void refreshAppointments()
        return
      }

      if (!noShow && role === "mentee") {
        if (thankYouNote) {
          setAppointments((prev) =>
            prev.map((a) =>
              a.id === appointmentId ? { ...a, thankYouNote } : a,
            ),
          )
        }
        void refreshAppointments()
        return
      }

      const treatAsMentor = role === "mentor" || role === undefined

      if (noShow && treatAsMentor) {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointmentId
              ? { ...a, status: "finished", completedBy: "no_show" }
              : a,
          ),
        )
        setMetrics((prev) => ({
          ...prev,
          confirmed: Math.max(0, prev.confirmed - 1),
          completed: prev.completed,
        }))
        void refreshAppointments()
        return
      }

      if (!noShow && treatAsMentor) {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointmentId
              ? {
                ...a,
                status: "finished",
                completedBy: "mentor",
                ...(thankYouNote ? { thankYouNote } : {}),
              }
              : a,
          ),
        )
        setMetrics((prev) => ({
          ...prev,
          confirmed: Math.max(0, prev.confirmed - 1),
          completed: prev.completed + 1,
        }))
        void refreshAppointments()
      }
    },
    [refreshAppointments],
  )

  const saveQuickBio = useCallback(() => {
    const nextBio = bioDraft.trim()
    const previousBio = profileState.bio
    startBioTransition(async () => {
      setOptimisticBio(nextBio)
      try {
        await updateMenteeProfileAction({
          bio: nextBio,
          pathwayOrigin: profileState.pathwayOrigin,
          pathwayDestination: profileState.pathwayDestination,
        })
        setProfileState((prev) => ({ ...prev, bio: nextBio }))
        toast.success(t("Bio updated.", "簡介已更新。"))
      } catch {
        setBioDraft(previousBio)
        setOptimisticBio(previousBio)
        toast.error(t("Failed to update bio.", "更新簡介失敗。"))
      }
    })
  }, [bioDraft, profileState, setOptimisticBio, t])

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-foreground">
          {t("Sign in required", "需要登入")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Please sign in to access your dashboard.", "請先登入後再存取控制台。")}
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex text-sm font-medium text-foreground underline underline-offset-4"
        >
          {t("Go to Login", "前往登入")}
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 lg:px-8">
      <div className="flex gap-12">
        <DashboardSidebar
          profileState={profileState}
          optimisticBio={optimisticBio}
          bioDraft={bioDraft}
          setBioDraft={setBioDraft}
          saveQuickBio={saveQuickBio}
          isUpdatingBio={isUpdatingBio}
          currentRole={currentRole}
          mentorProfilePath={mentorProfilePath}
          sidebarUpcomingStat={sidebarUpcomingStat}
          sidebarCompletedStat={sidebarCompletedStat}
        />

        <div className="flex-1 min-w-0">
          <DashboardMobileRoleBar currentRole={currentRole} />

          {currentRole === "mentor" ? (
            <MentorDashboard
              appointments={appointments}
              onMentorBookingCancelled={handleMentorBookingCancelled}
              onSessionCompleted={handleSessionCompleted}
              onAppointmentsRefresh={refreshAppointments}
              userName={sidebarIdentity.fullName}
            />
          ) : (
            <MenteeDashboard
              appointments={appointments}
              onCancelWithReason={handleCancelAppointment}
              onSessionCompleted={handleSessionCompleted}
              onAppointmentsRefresh={refreshAppointments}
              userName={sidebarIdentity.fullName}
            />
          )}
        </div>
      </div>

      <BecomeMentorModal />
    </div>
  )
}
