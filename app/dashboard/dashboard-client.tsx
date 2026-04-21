"use client"

import { useState, useCallback, useEffect, useMemo, useOptimistic, useTransition } from "react"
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
  MessageSquareText,
  Bell,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { BecomeMentorModal } from "@/components/become-mentor-modal"
import { AvailabilityGrid } from "@/components/availability-grid"
import { useAppContext } from "@/components/app-providers"
import { useI18n } from "@/lib/i18n"
import { appointments as fallbackAppointments, type Appointment } from "@/lib/data"
import { cn } from "@/lib/utils"
import { updateMenteeProfileAction } from "@/app/profile/actions"
import {
  createEmptyRollingDateAvailability,
  normalizeAvailabilityFromApi,
} from "@/lib/mentor-availability-grid"
import {
  BOOKING_DOMAIN_LABELS,
  BOOKING_STAGE_LABELS,
  inferBookingDomainFromStage,
  isBookingStageId,
  isValidBooking,
  type BookingDomainId,
} from "@/lib/booking-stage"
import { Label } from "@/components/ui/label"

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
  preferredLanguage: "en" | "zh"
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
function BookingIntentBadge({
  mentorFocus,
  stage,
}: {
  mentorFocus?: string | null
  stage?: string | null
}) {
  const { t } = useI18n()
  if (!stage || !isBookingStageId(stage)) return null
  const resolvedDomain: BookingDomainId =
    mentorFocus === "study" || mentorFocus === "career"
      ? mentorFocus
      : inferBookingDomainFromStage(stage)
  const domainLabel = BOOKING_DOMAIN_LABELS[resolvedDomain]
  const stageOk = isValidBooking(resolvedDomain, stage)
  const stageLabel = stageOk ? BOOKING_STAGE_LABELS[stage] : null
  const text = stageLabel
    ? `${t(domainLabel.en, domainLabel.zh)} · ${t(stageLabel.en, stageLabel.zh)}`
    : t(domainLabel.en, domainLabel.zh)
  return (
    <Badge variant="outline" className="text-[10px] font-normal border-border text-muted-foreground max-w-[280px] truncate">
      {text}
    </Badge>
  )
}

function AppointmentRow({
  appointment,
  onCancel,
  mentorCancelBooking,
}: {
  appointment: Appointment
  onCancel?: (appointmentId: string) => void
  /** Mentor-only: opens cancel flow (reason collected in parent dialog). */
  mentorCancelBooking?: () => void
}) {
  const { t } = useI18n()
  const [detailOpen, setDetailOpen] = useState(false)
  const primaryName = appointment.menteeName ?? appointment.mentorName
  const primaryNameZh = appointment.menteeNameZh ?? appointment.mentorNameZh
  const showMenteeAsCounterparty = appointment.menteeName != null
  const initials = primaryName.split(" ").map((n) => n[0]).join("").slice(0, 2)

  const isMenteeMentorCancelNotice =
    appointment.inboxKind === "mentor_cancelled" && appointment.type === "received"

  const mentorNoticeBody = appointment.cancellationReason?.trim() ?? ""

  /** Mentor inbox: view mentee + message only (no accept/decline). */
  const mentorBookingDetail = showMenteeAsCounterparty && appointment.type === "received"

  const dialogTitle = isMenteeMentorCancelNotice
    ? t("Note from mentor", "導師提供的說明")
    : mentorBookingDetail
      ? t("Booking details", "預約詳情")
      : t("Message", "訊息")

  const counterpartyLabel = mentorBookingDetail ? t("From mentee", "來自學員") : null
  const canCancelAsMentee =
    appointment.type === "sent" &&
    (appointment.status === "pending" || appointment.status === "confirmed")

  return (
    <>
      <div className="flex items-center gap-4 py-4">
        <Avatar className="h-9 w-9 shrink-0">
          <AvatarFallback className="bg-foreground text-background text-xs font-semibold">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {showMenteeAsCounterparty ? (
              mentorBookingDetail ? (
                <button
                  type="button"
                  onClick={() => setDetailOpen(true)}
                  className="text-sm font-medium text-foreground hover:underline underline-offset-4 text-left"
                >
                  {t(primaryName, primaryNameZh)}
                </button>
              ) : (
                <span className="text-sm font-medium text-foreground">{t(primaryName, primaryNameZh)}</span>
              )
            ) : (
              <Link
                href={`/mentor/${appointment.mentorId}`}
                className="text-sm font-medium text-foreground hover:underline underline-offset-4"
              >
                {t(appointment.mentorName, appointment.mentorNameZh)}
              </Link>
            )}
            <StatusBadge status={appointment.status} />
            <BookingIntentBadge mentorFocus={appointment.mentorFocus} stage={appointment.bookingStage} />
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
          {isMenteeMentorCancelNotice ? (
            mentorNoticeBody ? (
              <button
                type="button"
                onClick={() => setDetailOpen(true)}
                className="mt-1 w-full max-w-lg text-left rounded-sm outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <p className="text-xs text-foreground line-clamp-2">{mentorNoticeBody}</p>
                <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 hover:underline">
                  <MessageSquareText className="h-3 w-3 shrink-0 opacity-70" />
                  {t("View mentor's note", "查看導師說明")}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDetailOpen(true)}
                className="mt-1 text-left text-xs text-muted-foreground underline-offset-4 hover:underline"
              >
                {t("View cancellation details", "查看取消說明")}
              </button>
            )
          ) : appointment.message?.trim() ? (
            <button
              type="button"
              onClick={() => setDetailOpen(true)}
              className="mt-1 w-full max-w-lg text-left rounded-sm outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <p className="text-xs text-muted-foreground line-clamp-2">{appointment.message}</p>
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 hover:underline">
                <MessageSquareText className="h-3 w-3 shrink-0 opacity-70" />
                {t("View full message", "查看完整訊息")}
              </span>
            </button>
          ) : mentorBookingDetail ? (
            <button
              type="button"
              onClick={() => setDetailOpen(true)}
              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 hover:underline"
            >
              <MessageSquareText className="h-3 w-3 opacity-70" />
              {t("View booking details", "查看預約詳情")}
            </button>
          ) : null}
        </div>
        <div className="shrink-0 flex flex-col items-end gap-2">
          {canCancelAsMentee && (
            <Button
              size="sm"
              variant="outline"
              className="text-xs h-7 border-border"
              onClick={() => onCancel?.(appointment.id)}
            >
              {t("Cancel", "取消")}
            </Button>
          )}
          {mentorCancelBooking &&
            appointment.type === "received" &&
            appointment.status === "confirmed" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="text-xs h-7 border-border"
                onClick={mentorCancelBooking}
              >
                {t("Cancel booking", "取消預約")}
              </Button>
            )}
        </div>
      </div>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-lg" showCloseButton>
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription className="sr-only">
              {isMenteeMentorCancelNotice
                ? t("Mentor cancellation note and your booking context.", "導師取消說明與你的預約背景。")
                : t("Booking request details and message.", "預約請求詳情與留言。")}
            </DialogDescription>
          </DialogHeader>

          {mentorBookingDetail && (
            <div className="space-y-3 text-sm">
              {counterpartyLabel && (
                <p>
                  <span className="text-muted-foreground">{counterpartyLabel}: </span>
                  <span className="font-medium text-foreground">{t(primaryName, primaryNameZh)}</span>
                </p>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {appointment.date}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {appointment.timeSlot}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <BookingIntentBadge mentorFocus={appointment.mentorFocus} stage={appointment.bookingStage} />
              </div>
            </div>
          )}

          {isMenteeMentorCancelNotice ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {appointment.date}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {appointment.timeSlot}
                </span>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("Reason from mentor", "導師的理由")}
                </p>
                <div className="max-h-[min(40vh,320px)] overflow-y-auto rounded-md border border-border bg-secondary/30 px-3 py-2.5 text-sm text-foreground whitespace-pre-wrap">
                  {mentorNoticeBody ||
                    t("No written reason was saved.", "系統未儲存導師的文字說明。")}
                </div>
              </div>
              {appointment.message?.trim() ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t("Your message when you booked", "你預約時寫的內容")}
                  </p>
                  <div className="max-h-[min(28vh,200px)] overflow-y-auto rounded-md border border-border bg-background/60 px-3 py-2.5 text-sm text-muted-foreground whitespace-pre-wrap">
                    {appointment.message}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              {!mentorBookingDetail && (
                <p className="text-sm">
                  <span className="text-muted-foreground">{t("With", "對象")}: </span>
                  <span className="font-medium">{t(appointment.mentorName, appointment.mentorNameZh)}</span>
                </p>
              )}
              <p className="text-xs font-medium text-muted-foreground">{t("Message", "留言")}</p>
              <div className="max-h-[min(40vh,320px)] overflow-y-auto rounded-md border border-border bg-secondary/30 px-3 py-2.5 text-sm text-foreground whitespace-pre-wrap">
                {appointment.message?.trim()
                  ? appointment.message
                  : t("No message provided.", "對方尚未留下文字說明。")}
              </div>
            </div>
          )}

          <DialogFooter className="mt-6 gap-3 border-t border-border pt-6 pb-1 sm:justify-end">
            <Button type="button" variant="outline" size="default" className="min-h-10 px-5" onClick={() => setDetailOpen(false)}>
              {t("Close", "關閉")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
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

  const sentAppointments = useMemo(() => {
    const list = appointments.filter((a) => a.type === "sent")
    return [...list].sort((a, b) => {
      const ta = Date.parse(a.createdAt ?? `${a.date}T12:00:00`)
      const tb = Date.parse(b.createdAt ?? `${b.date}T12:00:00`)
      return tb - ta
    })
  }, [appointments])

  const receivedAppointments = useMemo(() => {
    const list = appointments.filter((a) => a.type === "received")
    return [...list].sort((a, b) => {
      const ta = Date.parse(a.createdAt ?? `${a.date}T12:00:00`)
      const tb = Date.parse(b.createdAt ?? `${b.date}T12:00:00`)
      return tb - ta
    })
  }, [appointments])

  const current = tab === "sent" ? sentAppointments : receivedAppointments

  return (
    <div className="animate-in fade-in duration-300">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-foreground">
          {t("Dashboard", "控制台")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Manage your mentoring sessions.", "管理你的導師會談與通知。")}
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
          <p className="text-sm text-muted-foreground text-center max-w-md">
            {tab === "sent"
              ? t("No sent requests yet.", "暂无发送的请求。")
              : t(
                  "No mentor notifications yet. When a mentor cancels a booking, a notice appears here.",
                  "尚無導師通知。當導師取消預約時，會在此顯示一則通知。",
                )}
          </p>
          {tab === "sent" ? (
            <Button asChild variant="outline" className="mt-4 border-border">
              <Link href="/discover">
                {t("Find your first mentor", "寻找你的第一位导师")}
              </Link>
            </Button>
          ) : null}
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
  onMentorBookingCancelled,
}: {
  appointments: Appointment[]
  onMentorBookingCancelled?: (appointmentId: string) => void
}) {
  const { t } = useI18n()
  const { mentorProfile } = useAppContext()
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"
  const [section, setSection] = useState<"upcoming" | "availability">("upcoming")

  const mentorOccupancy = useMemo(
    () =>
      appointments
        .filter((a) => a.type === "received" && a.status === "confirmed")
        .map((a) => ({ date: a.date, time_slot: a.timeSlot })),
    [appointments],
  )

  const upcomingSessions = appointments.filter((a) => a.type === "received" && a.status === "confirmed")

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null)
  const [cancelReasonDraft, setCancelReasonDraft] = useState("")
  const [cancelSubmitting, setCancelSubmitting] = useState(false)

  const [availability, setAvailability] = useState<Record<string, boolean[]>>(() =>
    createEmptyRollingDateAvailability("UTC"),
  )
  const [mentorTimezone, setMentorTimezone] = useState("")
  const [availabilityLoading, setAvailabilityLoading] = useState(true)
  const [availabilitySaving, setAvailabilitySaving] = useState(false)

  useEffect(() => {
    let mounted = true
    async function loadAvailability() {
      setAvailabilityLoading(true)
      try {
        const res = await fetch("/api/onboarding/mentor")
        if (!res.ok) return
        const data = (await res.json()) as {
          availability?: Record<string, boolean[]>
          timezone?: string
        }
        if (!mounted) return
        const tz = typeof data.timezone === "string" && data.timezone.trim() !== "" ? data.timezone : "UTC"
        if (typeof data.timezone === "string") {
          setMentorTimezone(data.timezone)
        }
        if (data.availability && typeof data.availability === "object") {
          setAvailability(normalizeAvailabilityFromApi(data.availability, tz))
        } else {
          setAvailability(createEmptyRollingDateAvailability(tz))
        }
      } catch {
        /* keep empty grid */
      } finally {
        if (mounted) setAvailabilityLoading(false)
      }
    }
    loadAvailability()
    return () => {
      mounted = false
    }
  }, [])

  const handleToggleAvailability = useCallback((calendarDateIso: string, slot: number) => {
    setAvailability((prev) => {
      const updated = { ...prev }
      const row = [...(updated[calendarDateIso] ?? Array.from({ length: 8 }, () => false))]
      row[slot] = !row[slot]
      updated[calendarDateIso] = row
      return updated
    })
  }, [])

  const handleSaveAvailability = useCallback(async () => {
    setAvailabilitySaving(true)
    try {
      const res = await fetch("/api/onboarding/mentor", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availability }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(data.error || "Save failed.")
      }
      toast.success(t("Availability saved.", "開放時間已儲存。"))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("Failed to save.", "儲存失敗。"))
    } finally {
      setAvailabilitySaving(false)
    }
  }, [availability, t])

  const submitMentorCancel = useCallback(async () => {
    if (!cancelTargetId || !cancelReasonDraft.trim()) return
    setCancelSubmitting(true)
    try {
      const res = await fetch(`/api/appointments/${cancelTargetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "cancelled",
          cancellationReason: cancelReasonDraft.trim(),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(data.error || t("Could not cancel.", "無法取消。"))
      }
      toast.success(t("Booking cancelled.", "已取消預約。"))
      onMentorBookingCancelled?.(cancelTargetId)
      setCancelTargetId(null)
      setCancelReasonDraft("")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("Could not cancel.", "無法取消。"))
    } finally {
      setCancelSubmitting(false)
    }
  }, [cancelReasonDraft, cancelTargetId, onMentorBookingCancelled, t])

  const sections = [
    { key: "upcoming" as const, label: t("Upcoming", "即将到来"), count: upcomingSessions.length },
    { key: "availability" as const, label: t("Availability", "可用时间"), count: null },
  ]

  const completedCount = appointments.filter((a) => a.status === "completed").length

  return (
    <div className="animate-in fade-in duration-300">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-foreground">
            {t("Mentor Dashboard", "导师控制台")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mentorProfile
              ? t(
                  `Welcome back, ${mentorProfile.name}. Review upcoming sessions and availability.`,
                  `歡迎回來，${mentorProfile.name}。查看即將進行的會談與開放時段。`,
                )
              : t("Review upcoming sessions and availability.", "查看即將進行的會談與開放時段。")}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" className="gap-2 border-border shrink-0" asChild>
          <Link href={mentorProfilePath}>
            <ExternalLink className="h-3.5 w-3.5" />
            {t("My public profile", "我的公開頁面")}
          </Link>
        </Button>
      </div>

      {/* Stats row */}
      <div className="mb-8 grid grid-cols-2 gap-4">
        <div className="rounded-lg border border-border p-4">
          <p className="text-2xl font-semibold tabular-nums text-foreground">{upcomingSessions.length}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Upcoming Sessions", "即将到来的会话")}</p>
        </div>
        <div className="rounded-lg border border-border p-4">
          <p className="text-2xl font-semibold tabular-nums text-foreground">{completedCount}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Completed", "已完成")}</p>
        </div>
      </div>

      {/* Section tabs */}
      <div className="mb-6 flex items-center gap-6 border-b border-border">
        {sections.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setSection(s.key)}
            className={cn(
              "flex items-center gap-2 pb-3 text-sm transition-colors border-b-2 -mb-px",
              section === s.key
                ? "border-foreground font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {s.key === "upcoming" && <CalendarDays className="h-3.5 w-3.5" />}
            {s.key === "availability" && <Settings2 className="h-3.5 w-3.5" />}
            {s.label}
            {s.count !== null && (
              <span className="text-xs text-muted-foreground tabular-nums">{s.count}</span>
            )}
          </button>
        ))}
      </div>

      {section === "upcoming" && (
        <div className="animate-in fade-in duration-200">
          {upcomingSessions.length > 0 ? (
            <div className="divide-y divide-border">
              {upcomingSessions.map((apt) => (
                <AppointmentRow
                  key={apt.id}
                  appointment={apt}
                  mentorCancelBooking={() => setCancelTargetId(apt.id)}
                />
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
          <p className="mb-6 text-xs text-muted-foreground">
            {t(
              "Booked slots are locked. Toggle other slots when you’re open, then save.",
              "已被預約的時段會鎖定顯示。調整其餘可預約時段後儲存。",
            )}
          </p>
          {availabilityLoading ? (
            <p className="text-sm text-muted-foreground">{t("Loading schedule...", "載入時段…")}</p>
          ) : (
            <>
              <AvailabilityGrid
                availability={availability}
                mentorTimezone={
                  mentorTimezone.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone
                }
                mentorName={mentorProfile?.name || "Mentor"}
                mode="edit"
                bookedOccupancy={mentorOccupancy}
                onToggle={handleToggleAvailability}
              />
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={availabilitySaving}
                  onClick={() => void handleSaveAvailability()}
                >
                  {availabilitySaving
                    ? t("Saving...", "儲存中…")
                    : t("Save availability", "儲存開放時間")}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      <Dialog
        open={cancelTargetId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTargetId(null)
            setCancelReasonDraft("")
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>{t("Cancel this booking?", "要取消此預約嗎？")}</DialogTitle>
            <DialogDescription>
              {t(
                "This will free the time slot for others. Please give the mentee a short reason.",
                "取消後該時段將釋出給其他人預約，請簡短說明理由（學員將可查看）。",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="mentor-cancel-reason" className="text-xs">
              {t("Reason (required)", "理由（必填）")}
            </Label>
            <Textarea
              id="mentor-cancel-reason"
              rows={4}
              value={cancelReasonDraft}
              onChange={(e) => setCancelReasonDraft(e.target.value)}
              className="resize-none border-border text-sm"
              placeholder={t("e.g. schedule conflict, traveling…", "例如：臨時行程衝突、出差…")}
            />
          </div>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCancelTargetId(null)
                setCancelReasonDraft("")
              }}
            >
              {t("Back", "返回")}
            </Button>
            <Button
              type="button"
              disabled={!cancelReasonDraft.trim() || cancelSubmitting}
              onClick={() => void submitMentorCancel()}
            >
              {cancelSubmitting ? t("Cancelling…", "取消中…") : t("Confirm cancel", "確認取消")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
  const { userMode, switchUserMode, isMentorSetup, mentorProfile, authLoading } = useAppContext()
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments ?? fallbackAppointments)
  const [metrics, setMetrics] = useState<DashboardMetrics>(initialMetrics)
  const [profileState, setProfileState] = useState<SidebarIdentity>(sidebarIdentity)
  const [bioDraft, setBioDraft] = useState(sidebarIdentity.bio)
  const [isUpdatingBio, startBioTransition] = useTransition()
  const [optimisticBio, setOptimisticBio] = useOptimistic(profileState.bio, (_current, next: string) => next)
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"

  useEffect(() => {
    if (authLoading) return
    let mounted = true
    async function loadAppointments() {
      const scope = userMode === "mentor" && isMentorSetup ? "mentor" : "mentee"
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
  }, [authLoading, userMode, isMentorSetup])

  const currentRole = userMode === "mentor" && isMentorSetup ? "mentor" : "mentee"

  const handleCancelAppointment = useCallback(async (appointmentId: string) => {
    const previousAppointments = appointments
    const previousMetrics = metrics

    const prior = appointments.find((a) => a.id === appointmentId)

    setAppointments((prev) =>
      prev.map((apt) => (apt.id === appointmentId ? { ...apt, status: "cancelled" } : apt)),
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
                  {t("My public profile", "我的公開頁面")}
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
            <MentorDashboard
              appointments={appointments}
              onMentorBookingCancelled={handleMentorBookingCancelled}
            />
          ) : (
            <MenteeDashboard appointments={appointments} onCancelAppointment={handleCancelAppointment} />
          )}
        </div>
      </div>

      <BecomeMentorModal />
    </div>
  )
}
