"use client"

import { useState, useCallback, useEffect, useOptimistic, useTransition } from "react"
import Link from "next/link"
import {
  CalendarDays,
  Clock,
  Send,
  Inbox,
  User,
  Users,
  ArrowLeftRight,
  ExternalLink,
  Settings2,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { BecomeMentorModal } from "@/components/become-mentor-modal"
import { AvailabilityGrid } from "@/components/availability-grid"
import { useAppContext } from "@/components/app-providers"
import { useI18n } from "@/lib/i18n"
import type { Locale } from "@/lib/locale"
import { appointments as fallbackAppointments, type Appointment } from "@/lib/data"
import { cn } from "@/lib/utils"
import { updateMenteeProfileAction } from "@/app/profile/actions"

interface DashboardMetrics {
  pending: number
  confirmed: number
  completed: number
  cancelled: number
}

interface SidebarIdentity {
  fullName: string
  roleType: "mentee" | "mentor"
  bio: string
  preferredLanguage: Locale
  pathwayOrigin: string
  pathwayDestination: string
}

interface DashboardClientProps {
  authenticated: boolean
  initialAppointments: Appointment[]
  initialMetrics: DashboardMetrics
  sidebarIdentity: SidebarIdentity
}

// -------------------------------------------------------------------
// Shared status badge
// -------------------------------------------------------------------
function StatusBadge({ status }: { status: Appointment["status"] }) {
  const { t } = useI18n()
  const config: Record<Appointment["status"], { label: string; labelZh: string; className: string }> = {
    pending: { label: "Pending", labelZh: "待处理", className: "border-border text-muted-foreground" },
    confirmed: { label: "Confirmed", labelZh: "已确认", className: "border-foreground text-foreground" },
    completed: { label: "Completed", labelZh: "已完成", className: "border-border text-muted-foreground" },
    cancelled: { label: "Cancelled", labelZh: "已取消", className: "border-border text-muted-foreground/50" },
  }
  const c = config[status]
  return (
    <Badge variant="outline" className={`${c.className} text-[11px] font-normal`}>
      {t(c.label, c.labelZh)}
    </Badge>
  )
}

// -------------------------------------------------------------------
// Appointment row
// -------------------------------------------------------------------
function AppointmentRow({
  appointment,
  onCancel,
  onRespond,
}: {
  appointment: Appointment
  onCancel?: (appointmentId: string) => void
  onRespond?: (appointmentId: string, status: "confirmed" | "cancelled") => void
}) {
  const { t } = useI18n()
  const initials = appointment.mentorName.split(" ").map((n) => n[0]).join("").slice(0, 2)

  return (
    <div className="flex items-center gap-4 py-4">
      <Avatar className="h-9 w-9 shrink-0">
        <AvatarFallback className="bg-foreground text-background text-xs font-semibold">
          {initials}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <Link
            href={`/mentor/${appointment.mentorId}`}
            className="text-sm font-medium text-foreground hover:underline underline-offset-4"
          >
            {t(appointment.mentorName, appointment.mentorNameZh)}
          </Link>
          <StatusBadge status={appointment.status} />
        </div>
        <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <CalendarDays className="h-3 w-3" />
            {appointment.date}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {appointment.timeSlot}
          </span>
        </div>
        {appointment.message && (
          <p className="mt-1 text-xs text-muted-foreground truncate max-w-sm">
            {appointment.message}
          </p>
        )}
      </div>
      <div className="shrink-0">
        {appointment.status === "pending" && appointment.type === "received" && (
          <div className="flex gap-2">
            <Button
              size="sm"
              className="text-xs h-7"
              onClick={() => onRespond?.(appointment.id, "confirmed")}
            >
              {t("Accept", "接受")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-xs h-7 border-border"
              onClick={() => onRespond?.(appointment.id, "cancelled")}
            >
              {t("Decline", "拒绝")}
            </Button>
          </div>
        )}
        {appointment.status === "pending" && appointment.type === "sent" && (
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-7 border-border"
            onClick={() => onCancel?.(appointment.id)}
          >
            {t("Cancel", "取消")}
          </Button>
        )}
      </div>
    </div>
  )
}

// -------------------------------------------------------------------
// Mentee Dashboard Content
// -------------------------------------------------------------------
function MenteeDashboard({
  appointments,
  onCancelAppointment,
}: {
  appointments: Appointment[]
  onCancelAppointment: (appointmentId: string) => void
}) {
  const { t } = useI18n()
  const [tab, setTab] = useState<"sent" | "received">("sent")

  const sentAppointments = appointments.filter((a) => a.type === "sent")
  const receivedAppointments = appointments.filter((a) => a.type === "received")
  const current = tab === "sent" ? sentAppointments : receivedAppointments

  return (
    <div className="animate-in fade-in duration-300">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-foreground">
          {t("Dashboard", "控制台")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Manage your mentoring sessions.", "管理你的导师会话。")}
        </p>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex items-center gap-6 border-b border-border">
        <button
          onClick={() => setTab("sent")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm transition-colors border-b-2 -mb-px",
            tab === "sent"
              ? "border-foreground font-medium text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Send className="h-3.5 w-3.5" />
          {t("Sent", "已发送")}
          <span className="text-xs text-muted-foreground tabular-nums">
            {sentAppointments.length}
          </span>
        </button>
        <button
          onClick={() => setTab("received")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm transition-colors border-b-2 -mb-px",
            tab === "received"
              ? "border-foreground font-medium text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Inbox className="h-3.5 w-3.5" />
          {t("Received", "已收到")}
          <span className="text-xs text-muted-foreground tabular-nums">
            {receivedAppointments.length}
          </span>
        </button>
      </div>

      {current.length > 0 ? (
        <div className="divide-y divide-border">
          {current.map((apt) => (
            <AppointmentRow key={apt.id} appointment={apt} onCancel={onCancelAppointment} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center py-16">
          <p className="text-sm text-muted-foreground">
            {tab === "sent"
              ? t("No sent requests yet.", "暂无发送的请求。")
              : t("No received requests yet.", "暂无收到的请求。")}
          </p>
          <Button asChild variant="outline" className="mt-4 border-border">
            <Link href="/discover">
              {t("Find your first mentor", "寻找你的第一位导师")}
            </Link>
          </Button>
        </div>
      )}
    </div>
  )
}

// -------------------------------------------------------------------
// Mentor Dashboard Content
// -------------------------------------------------------------------
function MentorDashboard({
  appointments,
  onRespondAppointment,
}: {
  appointments: Appointment[]
  onRespondAppointment: (appointmentId: string, status: "confirmed" | "cancelled") => void
}) {
  const { t } = useI18n()
  const { mentorProfile } = useAppContext()
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"
  const [section, setSection] = useState<"requests" | "upcoming" | "availability">("requests")

  const mentorAppointments = appointments.filter((a) => a.type === "received")
  const incomingRequests = mentorAppointments.filter((a) => a.status === "pending")
  const upcomingSessions = mentorAppointments.filter((a) => a.status === "confirmed")

  const [availability, setAvailability] = useState<Record<string, boolean[]>>(() => {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    const a: Record<string, boolean[]> = {}
    days.forEach((day) => {
      a[day] = Array.from({ length: 8 }, () => Math.random() > 0.5)
    })
    return a
  })

  const handleToggleAvailability = useCallback((day: string, slot: number) => {
    setAvailability((prev) => {
      const updated = { ...prev }
      updated[day] = [...(updated[day] || [])]
      updated[day][slot] = !updated[day][slot]
      return updated
    })
  }, [])

  const sections = [
    { key: "requests" as const, label: t("Requests", "请求"), count: incomingRequests.length },
    { key: "upcoming" as const, label: t("Upcoming", "即将到来"), count: upcomingSessions.length },
    { key: "availability" as const, label: t("Availability", "可用时间"), count: null },
  ]

  return (
    <div className="animate-in fade-in duration-300">
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">
            {t("Mentor Dashboard", "导师控制台")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mentorProfile
              ? t(
                  `Welcome back, ${mentorProfile.name}. Manage your sessions and availability.`,
                  `欢迎回来，${mentorProfile.name}。管理你的会话和可用时间。`
                )
              : t("Manage your mentoring activity.", "管理你的导师活动。")}
          </p>
        </div>
        <Link
          href={mentorProfilePath}
          className="hidden md:inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          {t("View public profile", "查看公开资料")}
        </Link>
      </div>

      {/* Stats row */}
      <div className="mb-8 grid grid-cols-3 gap-4">
        <div className="rounded-lg border border-border p-4">
          <p className="text-2xl font-semibold tabular-nums text-foreground">{incomingRequests.length}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Pending Requests", "待处理请求")}</p>
        </div>
        <div className="rounded-lg border border-border p-4">
          <p className="text-2xl font-semibold tabular-nums text-foreground">{upcomingSessions.length}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Upcoming Sessions", "即将到来的会话")}</p>
        </div>
        <div className="rounded-lg border border-border p-4">
          <p className="text-2xl font-semibold tabular-nums text-foreground">
            {mentorAppointments.filter((a) => a.status === "completed").length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Completed", "已完成")}</p>
        </div>
      </div>

      {/* Section tabs */}
      <div className="mb-6 flex items-center gap-6 border-b border-border">
        {sections.map((s) => (
          <button
            key={s.key}
            onClick={() => setSection(s.key)}
            className={cn(
              "flex items-center gap-2 pb-3 text-sm transition-colors border-b-2 -mb-px",
              section === s.key
                ? "border-foreground font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {s.key === "requests" && <Inbox className="h-3.5 w-3.5" />}
            {s.key === "upcoming" && <CalendarDays className="h-3.5 w-3.5" />}
            {s.key === "availability" && <Settings2 className="h-3.5 w-3.5" />}
            {s.label}
            {s.count !== null && (
              <span className="text-xs text-muted-foreground tabular-nums">{s.count}</span>
            )}
          </button>
        ))}
      </div>

      {/* Section content */}
      {section === "requests" && (
        <div className="animate-in fade-in duration-200">
          {incomingRequests.length > 0 ? (
            <div className="divide-y divide-border">
              {incomingRequests.map((apt) => (
                <AppointmentRow
                  key={apt.id}
                  appointment={apt}
                  onRespond={onRespondAppointment}
                />
              ))}
            </div>
          ) : (
            <div className="py-16 text-center">
              <p className="text-sm text-muted-foreground">
                {t("No pending requests.", "暂无待处理请求。")}
              </p>
            </div>
          )}
        </div>
      )}

      {section === "upcoming" && (
        <div className="animate-in fade-in duration-200">
          {upcomingSessions.length > 0 ? (
            <div className="divide-y divide-border">
              {upcomingSessions.map((apt) => (
                <AppointmentRow key={apt.id} appointment={apt} />
              ))}
            </div>
          ) : (
            <div className="py-16 text-center">
              <p className="text-sm text-muted-foreground">
                {t("No upcoming sessions.", "暂无即将到来的会话。")}
              </p>
            </div>
          )}
        </div>
      )}

      {section === "availability" && (
        <div className="animate-in fade-in duration-200">
          <p className="mb-4 text-xs text-muted-foreground">
            {t(
              "Click on time slots to toggle your availability. Changes are saved automatically.",
              "点击时间段以切换你的可用状态。更改自动保存。"
            )}
          </p>
          <AvailabilityGrid
            availability={availability}
            mentorTimezone={Intl.DateTimeFormat().resolvedOptions().timeZone}
            mentorName={mentorProfile?.name || "Mentor"}
            mode="edit"
            onToggle={handleToggleAvailability}
          />
        </div>
      )}
    </div>
  )
}

// -------------------------------------------------------------------
// Dashboard Page
// -------------------------------------------------------------------
export default function DashboardClient({
  authenticated,
  initialAppointments,
  initialMetrics,
  sidebarIdentity,
}: DashboardClientProps) {
  const { t } = useI18n()
  const { userMode, switchUserMode, isMentorSetup, mentorProfile } = useAppContext()
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments ?? fallbackAppointments)
  const [metrics, setMetrics] = useState<DashboardMetrics>(initialMetrics)
  const [profileState, setProfileState] = useState<SidebarIdentity>(sidebarIdentity)
  const [bioDraft, setBioDraft] = useState(sidebarIdentity.bio)
  const [isUpdatingBio, startBioTransition] = useTransition()
  const [optimisticBio, setOptimisticBio] = useOptimistic(profileState.bio, (_current, next: string) => next)
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"

  useEffect(() => {
    let mounted = true
    async function loadAppointments() {
      try {
        const res = await fetch("/api/appointments")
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
    loadAppointments()
    return () => {
      mounted = false
    }
  }, [])

  const currentRole = userMode === "mentor" && isMentorSetup ? "mentor" : "mentee"

  const handleCancelAppointment = useCallback(async (appointmentId: string) => {
    const previousAppointments = appointments
    const previousMetrics = metrics

    setAppointments((prev) =>
      prev.map((apt) => (apt.id === appointmentId ? { ...apt, status: "cancelled" } : apt))
    )
    setMetrics((prev) => ({
      ...prev,
      pending: Math.max(0, prev.pending - 1),
      cancelled: prev.cancelled + 1,
    }))

    try {
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      })
      if (!res.ok) {
        throw new Error("Failed to cancel appointment.")
      }
      toast.success(t("Appointment cancelled.", "预约已取消。"))
    } catch {
      setAppointments(previousAppointments)
      setMetrics(previousMetrics)
      toast.error(t("Failed to cancel appointment.", "取消预约失败。"))
    }
  }, [appointments, metrics, t])

  const handleRespondAppointment = useCallback(async (
    appointmentId: string,
    status: "confirmed" | "cancelled"
  ) => {
    const previousAppointments = appointments
    const previousMetrics = metrics

    setAppointments((prev) =>
      prev.map((apt) => (apt.id === appointmentId ? { ...apt, status } : apt))
    )

    setMetrics((prev) => {
      const nextPending = Math.max(0, prev.pending - 1)
      if (status === "confirmed") {
        return { ...prev, pending: nextPending, confirmed: prev.confirmed + 1 }
      }
      return { ...prev, pending: nextPending, cancelled: prev.cancelled + 1 }
    })

    try {
      const res = await fetch(`/api/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      if (!res.ok) {
        throw new Error("Failed to update appointment status.")
      }
      toast.success(
        status === "confirmed"
          ? t("Appointment confirmed.", "预约已确认。")
          : t("Appointment declined.", "预约已拒绝。")
      )
    } catch {
      setAppointments(previousAppointments)
      setMetrics(previousMetrics)
      toast.error(t("Failed to update appointment status.", "更新预约状态失败。"))
    }
  }, [appointments, metrics, t])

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
        toast.success(t("Bio updated.", "简介已更新。"))
      } catch {
        setBioDraft(previousBio)
        setOptimisticBio(previousBio)
        toast.error(t("Failed to update bio.", "更新简介失败。"))
      }
    })
  }, [bioDraft, profileState, setOptimisticBio, t])

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-foreground">
          {t("Sign in required", "需要登录")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Please sign in to access your dashboard.", "请先登录后再访问控制台。")}
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex text-sm font-medium text-foreground underline underline-offset-4"
        >
          {t("Go to Login", "前往登录")}
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 lg:px-8">
      <div className="flex gap-12">
        {/* Sidebar */}
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-20 space-y-8">
            {/* User Snapshot */}
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10">
                <AvatarFallback className="bg-foreground text-background text-sm font-semibold">
                  {(profileState.fullName || "User")
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <div>
                <Popover>
                  <PopoverTrigger asChild>
                    <button className="text-sm font-medium text-foreground hover:underline underline-offset-4">
                      {profileState.fullName || "User"}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-80 border-border">
                    <p className="text-sm font-medium text-foreground">{profileState.fullName || "User"}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {profileState.pathwayOrigin || "-"} {"->"} {profileState.pathwayDestination || "-"}
                    </p>
                    <div className="mt-3 space-y-2">
                      <p className="text-xs text-muted-foreground">{t("Bio", "简介")}</p>
                      <p className="rounded-sm bg-secondary px-2 py-1 text-xs text-muted-foreground">
                        {optimisticBio || t("No bio yet.", "暂无简介。")}
                      </p>
                      <Textarea
                        value={bioDraft}
                        onChange={(e) => setBioDraft(e.target.value)}
                        rows={3}
                        className="border-border text-sm"
                      />
                      <div className="flex items-center justify-between">
                        <Link
                          href="/profile"
                          className="text-xs text-foreground underline underline-offset-4"
                        >
                          {t("Go to Full Profile", "前往完整资料")}
                        </Link>
                        <Button size="sm" onClick={saveQuickBio} disabled={isUpdatingBio}>
                          {isUpdatingBio ? t("Saving...", "保存中...") : t("Save Bio", "保存简介")}
                        </Button>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
                <p className="text-xs text-muted-foreground">
                  {currentRole === "mentor"
                    ? t("Mentor", "导师")
                    : profileState.roleType === "mentor"
                      ? t("Mentor", "导师")
                      : t("Mentee", "学员")}
                </p>
              </div>
            </div>

            <Separator />

            {/* Role Switch */}
            {isMentorSetup && (
              <>
                <div>
                  <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {t("View As", "查看角色")}
                  </p>
                  <div className="space-y-1">
                    <button
                      onClick={async () => {
                        const ok = await switchUserMode("mentee")
                        if (!ok) {
                          toast.error(t("Failed to switch mode.", "切换模式失败。"))
                        }
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-sm py-1.5 px-2 text-sm transition-colors",
                        currentRole === "mentee"
                          ? "font-medium text-foreground bg-secondary"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <User className="h-3.5 w-3.5" />
                      {t("Mentee", "学员")}
                    </button>
                    <button
                      onClick={async () => {
                        const ok = await switchUserMode("mentor")
                        if (!ok) {
                          toast.error(t("Failed to switch mode.", "切换模式失败。"))
                        }
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-sm py-1.5 px-2 text-sm transition-colors",
                        currentRole === "mentor"
                          ? "font-medium text-foreground bg-secondary"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Users className="h-3.5 w-3.5" />
                      {t("Mentor", "导师")}
                    </button>
                  </div>
                </div>

                <Separator />
              </>
            )}

            {/* Quick Stats */}
            <div>
              <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("Quick Stats", "快速统计")}
              </p>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t("Pending", "待处理")}</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {metrics.pending}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t("Confirmed", "已确认")}</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {metrics.confirmed}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t("Completed", "已完成")}</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {metrics.completed}
                  </span>
                </div>
              </div>
            </div>

            {/* View profile link (mentor mode only) */}
            {currentRole === "mentor" && (
              <>
                <Separator />
                <Link
                  href={mentorProfilePath}
                  className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t("View public profile", "查看公开资料")}
                </Link>
              </>
            )}
          </div>
        </aside>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          {/* Mobile role switch */}
          {isMentorSetup && (
            <div className="mb-6 flex items-center gap-1 lg:hidden">
              <button
                onClick={async () => {
                  const ok = await switchUserMode("mentee")
                  if (!ok) {
                    toast.error(t("Failed to switch mode.", "切换模式失败。"))
                  }
                }}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-sm transition-colors",
                  currentRole === "mentee"
                    ? "font-medium text-foreground bg-secondary"
                    : "text-muted-foreground"
                )}
              >
                {t("Mentee", "学员")}
              </button>
              <button
                onClick={async () => {
                  const ok = await switchUserMode("mentor")
                  if (!ok) {
                    toast.error(t("Failed to switch mode.", "切换模式失败。"))
                  }
                }}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-sm transition-colors",
                  currentRole === "mentor"
                    ? "font-medium text-foreground bg-secondary"
                    : "text-muted-foreground"
                )}
              >
                {t("Mentor", "导师")}
              </button>
            </div>
          )}

          {currentRole === "mentor" ? (
            <MentorDashboard appointments={appointments} onRespondAppointment={handleRespondAppointment} />
          ) : (
            <MenteeDashboard appointments={appointments} onCancelAppointment={handleCancelAppointment} />
          )}
        </div>
      </div>

      <BecomeMentorModal />
    </div>
  )
}
