"use client"

import { useState, useCallback, useEffect, useMemo, useOptimistic, useTransition } from "react"
import Link from "next/link"
import {
  CalendarDays,
  CheckCircle2,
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
  X,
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
import { useNotificationRead } from "@/hooks/use-notification-read"
import { SessionCompletionModal } from "@/components/session-completion-modal"
import { loadAskedIds } from "@/lib/session-completion"
import { isAppointmentExpired, formatAppointmentTime } from "@/lib/appointment-time"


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
    pending: { label: "Pending", labelZh: "待處理", className: "border-border text-muted-foreground" },
    confirmed: { label: "Confirmed", labelZh: "已確認", className: "border-foreground text-foreground" },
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
  onViewed,
}: {
  appointment: Appointment
  onCancel?: (appointmentId: string) => void
  /** Mentor-only: opens cancel flow (reason collected in parent dialog). */
  mentorCancelBooking?: () => void
  /** Called when the detail dialog is opened (marks notification as read). */
  onViewed?: () => void
}) {
  const { t } = useI18n()
  const [detailOpen, setDetailOpen] = useState(false)

  const openDetail = () => {
    setDetailOpen(true)
    onViewed?.()
  }
  const primaryName = appointment.menteeName ?? appointment.mentorName
  const primaryNameZh = appointment.menteeNameZh ?? appointment.mentorNameZh
  const showMenteeAsCounterparty = appointment.menteeName != null
  const initials = primaryName.split(" ").map((n) => n[0]).join("").slice(0, 2)

  const isMenteeMentorCancelNotice =
    appointment.inboxKind === "mentor_cancelled" && appointment.type === "received"

  const isMentorMenteeCancelNotice = appointment.inboxKind === "mentee_cancelled"
  const isThankYouNotice = appointment.inboxKind === "thank_you_received"

  // Also show the mentor's reason on the original "sent" row so mentees see it without needing to check the Received tab.
  const isMentorCancelledSentRow =
    appointment.type === "sent" &&
    appointment.status === "cancelled" &&
    appointment.cancelledBy === "mentor"

  const showMentorCancelReason = isMenteeMentorCancelNotice || isMentorCancelledSentRow

  const mentorNoticeBody = appointment.cancellationReason?.trim() ?? ""

  /** Mentor inbox: view mentee + message only (no accept/decline). */
  const mentorBookingDetail =
    showMenteeAsCounterparty && appointment.type === "received" && !isMentorMenteeCancelNotice && !isThankYouNotice

  const dialogTitle = isThankYouNotice
    ? t("Thank-you note from mentee", "學員的感謝信")
    : isMentorMenteeCancelNotice
      ? t("Cancellation from mentee", "學員取消說明")
      : showMentorCancelReason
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
                  onClick={openDetail}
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
            <span className="flex items-center gap-1" suppressHydrationWarning>
              <Clock className="h-3 w-3" />
              {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
            </span>
          </div>
          {isThankYouNotice ? (
            <button
              type="button"
              onClick={openDetail}
              className="mt-1 w-full max-w-lg text-left rounded-sm outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {appointment.thankYouNote && (
                <p className="text-xs text-foreground line-clamp-2">{appointment.thankYouNote}</p>
              )}
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 hover:underline">
                <MessageSquareText className="h-3 w-3 shrink-0 opacity-70" />
                {t("View thank-you note", "查看感謝信")}
              </span>
            </button>
          ) : isMentorMenteeCancelNotice ? (
            <button
              type="button"
              onClick={openDetail}
              className="mt-1 w-full max-w-lg text-left rounded-sm outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {mentorNoticeBody ? (
                <p className="text-xs text-foreground line-clamp-2">{mentorNoticeBody}</p>
              ) : null}
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 hover:underline">
                <MessageSquareText className="h-3 w-3 shrink-0 opacity-70" />
                {t("View cancellation reason", "查看取消原因")}
              </span>
            </button>
          ) : showMentorCancelReason ? (
            mentorNoticeBody ? (
              <button
                type="button"
                onClick={openDetail}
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
                onClick={openDetail}
                className="mt-1 text-left text-xs text-muted-foreground underline-offset-4 hover:underline"
              >
                {t("View cancellation details", "查看取消說明")}
              </button>
            )
          ) : appointment.message?.trim() ? (
            <button
              type="button"
              onClick={openDetail}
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
              onClick={openDetail}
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
              {showMentorCancelReason
                ? t("Mentor cancellation note and your booking context.", "導師取消說明與你的預約背景。")
                : t("Booking request details and message.", "預約請求詳情與留言。")}
            </DialogDescription>
          </DialogHeader>

          {isThankYouNotice ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {appointment.date}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
                </span>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("Thank-you note", "感謝信內容")}
                </p>
                <div className="max-h-[min(40vh,320px)] overflow-y-auto rounded-md border border-border bg-secondary/30 px-3 py-2.5 text-sm text-foreground whitespace-pre-wrap">
                  {appointment.thankYouNote?.trim() ||
                    t("No note provided.", "學員未填寫感謝信。")}
                </div>
              </div>
            </div>
          ) : null}

          {isMentorMenteeCancelNotice ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {appointment.date}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
                </span>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("Reason from mentee", "學員的取消理由")}
                </p>
                <div className="max-h-[min(40vh,320px)] overflow-y-auto rounded-md border border-border bg-secondary/30 px-3 py-2.5 text-sm text-foreground whitespace-pre-wrap">
                  {mentorNoticeBody ||
                    t("No written reason was provided.", "學員未填寫取消原因。")}
                </div>
              </div>
            </div>
          ) : null}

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
                  {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <BookingIntentBadge mentorFocus={appointment.mentorFocus} stage={appointment.bookingStage} />
              </div>
            </div>
          )}

          {showMentorCancelReason ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {appointment.date}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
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
const MENTEE_CANCEL_LIMIT = 3

function MenteeDashboard({
  appointments,
  onCancelWithReason,
  onSessionCompleted,
  userName,
}: {
  appointments: Appointment[]
  onCancelWithReason: (appointmentId: string, reason: string) => void
  onSessionCompleted?: (appointmentId: string, thankYouNote?: string) => void
  userName: string
}) {
  const { t } = useI18n()
  const { setNotificationCount } = useAppContext()
  const [tab, setTab] = useState<"sent" | "inbox" | "completed">("sent")
  const [bannerDismissed, setBannerDismissed] = useState(false)

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null)
  const [cancelReasonDraft, setCancelReasonDraft] = useState("")
  const [cancelSubmitting, setCancelSubmitting] = useState(false)

  // Completion check modal
  const [completionQueue, setCompletionQueue] = useState<Appointment[]>([])
  const completionTarget = completionQueue[0] ?? null
  const [completionTick, setCompletionTick] = useState(0)

  // Mentee needs to confirm if:
  // - session is confirmed+expired (neither side confirmed yet), OR
  // - session is completed but only by the mentor (mentee hasn't confirmed)
  const menteeNeedsConfirm = (a: Appointment) =>
    a.type === "sent" &&
    (a.status === "confirmed" || (a.status === "completed" && a.completedBy === "mentor")) &&
    isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)

  useEffect(() => {
    const asked = loadAskedIds("mentee")
    const due = appointments.filter((a) => !asked.has(a.id) && menteeNeedsConfirm(a))
    if (due.length > 0) setCompletionQueue(due)

    // Schedule a re-check when any DEV appointment is about to expire
    const devPending = appointments.filter(
      (a) =>
        a.type === "sent" &&
        a.status === "confirmed" &&
        !asked.has(a.id) &&
        a.timeSlot.startsWith("DEV:") &&
        !isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)
    )
    if (devPending.length > 0) {
      const earliest = devPending.reduce((min, a) => {
        const exp = new Date(a.timeSlot.slice(4)).getTime() + 60_000
        return exp < min ? exp : min
      }, Infinity)
      const delay = Math.max(earliest - Date.now(), 0) + 500
      const timer = setTimeout(() => setCompletionTick((n) => n + 1), delay)
      return () => clearTimeout(timer)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments, completionTick])

  const cancelCount = appointments.filter(
    (a) => a.type === "sent" && a.status === "cancelled" && a.cancelledBy === "mentee",
  ).length
  const remaining = MENTEE_CANCEL_LIMIT - cancelCount

  const { isRead, markRead } = useNotificationRead()
  const inboxNotifications = useMemo(
    () => appointments.filter((a) => a.inboxKind === "mentor_cancelled"),
    [appointments],
  )
  const unreadNotifications = useMemo(
    () => inboxNotifications.filter((a) => !isRead(a.id)),
    [inboxNotifications, isRead],
  )
  const unreadCount = unreadNotifications.length
  const allInboxIds = useMemo(() => inboxNotifications.map((a) => a.id), [inboxNotifications])

  const menteePendingCompletionCount = useMemo(
    () =>
      appointments.filter(
        (a) =>
          !a.inboxKind &&
          a.type === "sent" &&
          isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt) &&
          (a.status === "confirmed" ||
            (a.status === "completed" && a.completedBy === "mentor")),
      ).length,
    [appointments],
  )

  useEffect(() => {
    setNotificationCount(unreadCount + menteePendingCompletionCount)
  }, [unreadCount, menteePendingCompletionCount, setNotificationCount])

  const sentAppointments = useMemo(() => {
    const list = appointments.filter(
      (a) =>
        a.type === "sent" &&
        !a.inboxKind &&
        a.status !== "completed" &&
        !(
          a.status === "confirmed" &&
          isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)
        ),
    )
    return [...list].sort((a, b) => {
      const ta = Date.parse(a.createdAt ?? `${a.date}T12:00:00`)
      const tb = Date.parse(b.createdAt ?? `${b.date}T12:00:00`)
      return tb - ta
    })
  }, [appointments])

  const completedSessions = useMemo(() => {
    const list = appointments.filter(
      (a) =>
        a.type === "sent" &&
        !a.inboxKind &&
        (a.status === "completed" ||
          (a.status === "confirmed" &&
            isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt))),
    )
    return [...list].sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
  }, [appointments])

  const sortedInboxNotifications = useMemo(
    () =>
      [...inboxNotifications].sort((a, b) => {
        // Unread first, then by date descending
        const aUnread = !isRead(a.id) ? 0 : 1
        const bUnread = !isRead(b.id) ? 0 : 1
        if (aUnread !== bUnread) return aUnread - bUnread
        return Date.parse(b.createdAt ?? `${b.date}T12:00:00`) - Date.parse(a.createdAt ?? `${a.date}T12:00:00`)
      }),
    [inboxNotifications, isRead],
  )

  const current = tab === "sent" ? sentAppointments : tab === "inbox" ? sortedInboxNotifications : []

  return (
    <>
    {completionTarget && (
      <SessionCompletionModal
        appointment={completionTarget}
        role="mentee"
        userName={userName}
        onClose={() => setCompletionQueue((q) => q.slice(1))}
        onConfirmed={(id, note) => {
          setCompletionQueue((q) => q.filter((a) => a.id !== id))
          onSessionCompleted?.(id, note)
        }}
      />
    )}
    <div className="animate-in fade-in duration-300">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-foreground">
          {t("Dashboard", "控制台")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Manage your mentoring sessions.", "管理你的導師會談與通知。")}
        </p>
      </div>

      {/* Unread banner */}
      {unreadCount > 0 && !bannerDismissed && (
        <div className="mb-6 flex items-center justify-between rounded-md border border-border bg-secondary/60 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="h-4 w-4 shrink-0 text-foreground" />
            <p className="text-sm text-foreground truncate">
              {unreadCount === 1
                ? t("Your mentor cancelled a booking — view details in Inbox.", "你的導師取消了一個預約，請查看收件匣。")
                : t(`Your mentors cancelled ${unreadCount} bookings — view details in Inbox.`, `你的導師取消了 ${unreadCount} 個預約，請查看收件匣。`)}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0 ml-4">
            <button
              type="button"
              onClick={() => setTab("inbox")}
              className="text-xs font-medium text-foreground underline underline-offset-4"
            >
              {t("View", "查看")}
            </button>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="text-muted-foreground hover:text-foreground transition-colors"
              aria-label={t("Dismiss", "關閉")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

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
          {t("Sent", "已發送")}
          <span className="text-xs text-muted-foreground tabular-nums">
            {sentAppointments.length}
          </span>
        </button>
        <button
          onClick={() => setTab("inbox")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm transition-colors border-b-2 -mb-px",
            tab === "inbox"
              ? "border-foreground font-medium text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Inbox className="h-3.5 w-3.5" />
          {t("Inbox", "收件匣")}
          {unreadCount > 0 ? (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-medium text-background tabular-nums">
              {unreadCount}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground tabular-nums">
              {inboxNotifications.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setTab("completed")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm transition-colors border-b-2 -mb-px",
            tab === "completed"
              ? "border-foreground font-medium text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {t("Completed", "已完成")}
          <span className="text-xs text-muted-foreground tabular-nums">
            {completedSessions.length}
          </span>
        </button>
      </div>

      {tab === "completed" ? (
        completedSessions.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-muted-foreground">
              {t(
                "No completed sessions yet. They'll appear here once a session time has passed.",
                "尚無已完成的場次。時間到後將顯示在此。",
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-4 animate-in fade-in duration-200">
            {completedSessions.map((apt) => {
              const needsConfirm = menteeNeedsConfirm(apt)
              return (
                <div
                  key={apt.id}
                  className={cn(
                    "rounded-lg border p-4 space-y-3",
                    needsConfirm
                      ? "border-foreground/40 bg-secondary/40"
                      : "border-border",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/mentor/${apt.mentorId}`}
                        className="text-sm font-medium text-foreground hover:underline underline-offset-4"
                      >
                        {t(apt.mentorName, apt.mentorNameZh)}
                      </Link>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {apt.date} · {formatAppointmentTime(apt.date, apt.timeSlot, apt.mentorTimezone)}
                      </p>
                    </div>
                    {apt.completedBy === "no_show" ? (
                      <Badge variant="outline" className="text-[11px] font-normal border-border text-muted-foreground/50">
                        {t("Didn't happen", "未進行")}
                      </Badge>
                    ) : (
                      <StatusBadge status={apt.status} />
                    )}
                  </div>
                  {needsConfirm && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-xs border-foreground/40"
                      onClick={() => setCompletionQueue((q) => [apt, ...q.filter((x) => x.id !== apt.id)])}
                    >
                      {t("Did this session happen? Confirm →", "這次對話有進行嗎？確認 →")}
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )
      ) : current.length > 0 ? (
        <div className="divide-y divide-border">
          {current.map((apt) => {
            const unread = apt.inboxKind === "mentor_cancelled" && !isRead(apt.id)
            return (
              <div key={apt.id} className={cn("relative", unread && "bg-secondary/30")}>
                {unread && (
                  <span className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-foreground" />
                )}
                <div className={cn(unread && "pl-4")}>
                  <AppointmentRow
                    appointment={apt}
                    onCancel={(id) => {
                      setCancelTargetId(id)
                      setCancelReasonDraft("")
                    }}
                    onViewed={unread ? () => markRead([apt.id]) : undefined}
                  />
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center py-16">
          <p className="text-sm text-muted-foreground text-center max-w-md">
            {tab === "sent"
              ? t("No sent requests yet.", "尚無發送的請求。")
              : t(
                  "No mentor notifications yet. When a mentor cancels a booking, a notice appears here.",
                  "尚無導師通知。當導師取消預約時，會在此顯示一則通知。",
                )}
          </p>
          {tab === "sent" ? (
            <Button asChild variant="outline" className="mt-4 border-border">
              <Link href="/discover">
                {t("Find your first mentor", "尋找你的第一位導師")}
              </Link>
            </Button>
          ) : null}
        </div>
      )}

      {/* Mentee cancel dialog */}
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
                "Please tell the mentor why you need to cancel.",
                "請說明你需要取消的原因（導師將可查看）。",
              )}
            </DialogDescription>
          </DialogHeader>

          {/* Cancellation limit warning */}
          <div className={cn(
            "rounded-md border px-3 py-2.5 text-xs leading-relaxed",
            remaining <= 0
              ? "border-destructive/40 bg-destructive/5 text-destructive"
              : remaining === 1
                ? "border-amber-400/40 bg-amber-50/60 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400"
                : "border-border bg-secondary/40 text-muted-foreground",
          )}>
            {remaining <= 0
              ? t(
                  "You have used all 3 cancellations. No further cancellations are allowed.",
                  "你已使用全部 3 次取消機會，無法再取消預約。",
                )
              : t(
                  `You have ${remaining} of ${MENTEE_CANCEL_LIMIT} cancellations remaining. Use them carefully.`,
                  `你還剩 ${remaining} / ${MENTEE_CANCEL_LIMIT} 次取消機會，請謹慎使用。`,
                )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="mentee-cancel-reason" className="text-xs">
              {t("Reason (required)", "理由（必填）")}
            </Label>
            <Textarea
              id="mentee-cancel-reason"
              rows={4}
              value={cancelReasonDraft}
              onChange={(e) => setCancelReasonDraft(e.target.value)}
              disabled={remaining <= 0}
              className="resize-none border-border text-sm"
              placeholder={t(
                "e.g. schedule conflict, illness, travel…",
                "例如：臨時行程衝突、身體不適、出差…",
              )}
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
              disabled={remaining <= 0 || !cancelReasonDraft.trim() || cancelSubmitting}
              onClick={async () => {
                if (!cancelTargetId) return
                setCancelSubmitting(true)
                try {
                  await onCancelWithReason(cancelTargetId, cancelReasonDraft.trim())
                  setCancelTargetId(null)
                  setCancelReasonDraft("")
                } finally {
                  setCancelSubmitting(false)
                }
              }}
            >
              {cancelSubmitting
                ? t("Cancelling…", "取消中…")
                : t("Confirm cancel", "確認取消")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </>
  )
}

// -------------------------------------------------------------------
// Mentor Dashboard Content
// -------------------------------------------------------------------
function MentorDashboard({
  appointments,
  onMentorBookingCancelled,
  onSessionCompleted,
  userName,
}: {
  appointments: Appointment[]
  onMentorBookingCancelled?: (appointmentId: string) => void
  onSessionCompleted?: (appointmentId: string, thankYouNote?: string) => void
  userName: string
}) {
  const { t } = useI18n()
  const { mentorProfile } = useAppContext()
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"
  const [section, setSection] = useState<"upcoming" | "inbox" | "availability" | "completed">("upcoming")
  const [mentorBannerDismissed, setMentorBannerDismissed] = useState(false)

  const [feedbackDialogTarget, setFeedbackDialogTarget] = useState<Appointment | null>(null)

  // Completion check modal
  const [completionQueue, setCompletionQueue] = useState<Appointment[]>([])
  const completionTarget = completionQueue[0] ?? null
  const [completionTick, setCompletionTick] = useState(0)

  // Mentor needs to confirm if:
  // - session is confirmed+expired, OR
  // - session is completed but only by the mentee (mentor hasn't confirmed)
  const mentorNeedsConfirm = (a: Appointment) =>
    a.type === "received" &&
    !a.inboxKind &&
    (a.status === "confirmed" || (a.status === "completed" && a.completedBy === "mentee")) &&
    isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)

  useEffect(() => {
    const asked = loadAskedIds("mentor")
    const due = appointments.filter((a) => !asked.has(a.id) && mentorNeedsConfirm(a))
    if (due.length > 0) setCompletionQueue(due)

    // Schedule a re-check when any DEV appointment is about to expire
    const devPending = appointments.filter(
      (a) =>
        a.type === "received" &&
        a.status === "confirmed" &&
        !a.inboxKind &&
        !asked.has(a.id) &&
        a.timeSlot.startsWith("DEV:") &&
        !isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)
    )
    if (devPending.length > 0) {
      const earliest = devPending.reduce((min, a) => {
        const exp = new Date(a.timeSlot.slice(4)).getTime() + 60_000
        return exp < min ? exp : min
      }, Infinity)
      const delay = Math.max(earliest - Date.now(), 0) + 500
      const timer = setTimeout(() => setCompletionTick((n) => n + 1), delay)
      return () => clearTimeout(timer)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments, completionTick])

  const { setNotificationCount } = useAppContext()
  const { isRead: isReadMentor, markRead: markReadMentor } = useNotificationRead()

  const mentorOccupancy = useMemo(
    () =>
      appointments
        .filter((a) => a.type === "received" && a.status === "confirmed")
        .map((a) => ({ date: a.date, time_slot: a.timeSlot })),
    [appointments],
  )

  const upcomingSessions = appointments.filter(
    (a) =>
      a.type === "received" &&
      a.status === "confirmed" &&
      !isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)
  )

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null)
  const [cancelReasonDraft, setCancelReasonDraft] = useState("")
  const [cancelSubmitting, setCancelSubmitting] = useState(false)

  const [availability, setAvailability] = useState<Record<string, boolean[]>>(() =>
    createEmptyRollingDateAvailability("UTC"),
  )
  const [mentorTimezone, setMentorTimezone] = useState("")
  const [availabilityLoading, setAvailabilityLoading] = useState(true)
  const [availabilitySaving, setAvailabilitySaving] = useState(false)
  const [availabilityDirty, setAvailabilityDirty] = useState(false)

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
    setAvailabilityDirty(true)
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
      setAvailabilityDirty(false)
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

  const inboxNotificationsMentor = useMemo(
    () => appointments.filter(
      (a) =>
        a.inboxKind === "mentee_cancelled" ||
        a.inboxKind === "thank_you_received" ||
        a.inboxKind === "availability_request"
    ),
    [appointments],
  )
  const cancelNotificationsMentor = useMemo(
    () => appointments.filter((a) => a.inboxKind === "mentee_cancelled"),
    [appointments],
  )
  const unreadMentorNotifications = useMemo(
    () => inboxNotificationsMentor.filter((a) => !isReadMentor(a.id)),
    [inboxNotificationsMentor, isReadMentor],
  )
  const unreadMentorCount = unreadMentorNotifications.length
  const unreadCancelCount = useMemo(
    () => cancelNotificationsMentor.filter((a) => !isReadMentor(a.id)).length,
    [cancelNotificationsMentor, isReadMentor],
  )
  const allMentorInboxIds = useMemo(
    () => inboxNotificationsMentor.map((a) => a.id),
    [inboxNotificationsMentor],
  )

  const mentorPendingCompletionCount = useMemo(
    () =>
      appointments.filter(
        (a) =>
          !a.inboxKind &&
          a.type === "received" &&
          isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt) &&
          (a.status === "confirmed" ||
            (a.status === "completed" && a.completedBy === "mentee")),
      ).length,
    [appointments],
  )

  useEffect(() => {
    setNotificationCount(unreadMentorCount + mentorPendingCompletionCount)
  }, [unreadMentorCount, mentorPendingCompletionCount, setNotificationCount])
  const sortedMentorInbox = useMemo(
    () =>
      [...inboxNotificationsMentor].sort((a, b) => {
        const aUnread = !isReadMentor(a.id) ? 0 : 1
        const bUnread = !isReadMentor(b.id) ? 0 : 1
        if (aUnread !== bUnread) return aUnread - bUnread
        return Date.parse(b.createdAt ?? `${b.date}T12:00:00`) - Date.parse(a.createdAt ?? `${a.date}T12:00:00`)
      }),
    [inboxNotificationsMentor, isReadMentor],
  )

  const completedSessions = appointments.filter(
    (a) =>
      a.type === "received" &&
      !a.inboxKind &&
      (a.status === "completed" ||
        (a.status === "confirmed" &&
          isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt))),
  )
  const completedCount = completedSessions.length

  const sections = [
    { key: "upcoming" as const, label: t("Upcoming", "即將到來"), count: upcomingSessions.length },
    { key: "inbox" as const, label: t("Inbox", "收件匣"), count: unreadMentorCount > 0 ? unreadMentorCount : inboxNotificationsMentor.length },
    { key: "completed" as const, label: t("Completed", "已完成"), count: completedCount },
    { key: "availability" as const, label: t("Availability", "可用時間"), count: null },
  ]

  return (
    <>
    {completionTarget && (
      <SessionCompletionModal
        appointment={completionTarget}
        role="mentor"
        userName={userName}
        onClose={() => setCompletionQueue((q) => q.slice(1))}
        onConfirmed={(id, note) => {
          setCompletionQueue((q) => q.filter((a) => a.id !== id))
          onSessionCompleted?.(id, note)
        }}
      />
    )}
    {/* Sticky save bar — must live outside animate-in to escape stacking context */}
    {availabilityDirty && (
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-full border border-border bg-background px-5 py-2.5 shadow-lg">
        <span className="text-sm text-muted-foreground">
          {t("Unsaved changes", "有未儲存的變更")}
        </span>
        <Button
          type="button"
          size="sm"
          disabled={availabilitySaving}
          onClick={() => void handleSaveAvailability()}
        >
          {availabilitySaving
            ? t("Saving...", "儲存中…")
            : t("Save", "儲存")}
        </Button>
      </div>
    )}
    <div className="animate-in fade-in duration-300">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-foreground">
            {t("Mentor Dashboard", "導師控制台")}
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
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Upcoming Sessions", "即將到來的會談")}</p>
        </div>
        <button
          type="button"
          onClick={() => setSection("completed")}
          className="rounded-lg border border-border p-4 text-left transition-colors hover:bg-secondary/40"
        >
          <p className="text-2xl font-semibold tabular-nums text-foreground">{completedCount}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Completed", "已完成")}</p>
        </button>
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
            {s.key === "inbox" && <Bell className="h-3.5 w-3.5" />}
            {s.key === "completed" && <CheckCircle2 className="h-3.5 w-3.5" />}
            {s.key === "availability" && <Settings2 className="h-3.5 w-3.5" />}
            {s.label}
            {s.count !== null && s.key === "inbox" && unreadMentorCount > 0 ? (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-medium text-background tabular-nums">
                {unreadMentorCount}
              </span>
            ) : s.count !== null ? (
              <span className="text-xs text-muted-foreground tabular-nums">{s.count}</span>
            ) : null}
          </button>
        ))}
      </div>

      {/* Mentor unread banner — only for cancellations */}
      {unreadCancelCount > 0 && !mentorBannerDismissed && (
        <div className="mb-6 flex items-center justify-between rounded-md border border-border bg-secondary/60 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="h-4 w-4 shrink-0 text-foreground" />
            <p className="text-sm text-foreground truncate">
              {unreadCancelCount === 1
                ? t("A mentee cancelled their booking — view reason in Inbox.", "一位學員取消了預約，請查看收件匣。")
                : t(`${unreadCancelCount} mentees cancelled their bookings — view in Inbox.`, `${unreadCancelCount} 位學員取消了預約，請查看收件匣。`)}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0 ml-4">
            <button
              type="button"
              onClick={() => setSection("inbox")}
              className="text-xs font-medium text-foreground underline underline-offset-4"
            >
              {t("View", "查看")}
            </button>
            <button
              type="button"
              onClick={() => setMentorBannerDismissed(true)}
              className="text-muted-foreground hover:text-foreground transition-colors"
              aria-label={t("Dismiss", "關閉")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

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
                {t("No upcoming sessions.", "尚無即將到來的會談。")}
              </p>
            </div>
          )}
        </div>
      )}

      {section === "inbox" && (
        <div className="animate-in fade-in duration-200">
          {sortedMentorInbox.length > 0 ? (
            <div className="divide-y divide-border">
              {sortedMentorInbox.map((apt) => {
                const unread = !isReadMentor(apt.id)
                return (
                  <div key={apt.id} className={cn("relative", unread && "bg-secondary/30")}>
                    {unread && (
                      <span className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-foreground" />
                    )}
                    <div className={cn(unread && "pl-4")}>
                      <AppointmentRow
                        appointment={apt}
                        onViewed={unread ? () => markReadMentor([apt.id]) : undefined}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="py-16 text-center">
              <p className="text-sm text-muted-foreground">
                {t(
                  "No inbox items yet. Cancellations and thank-you notes from mentees appear here.",
                  "目前沒有收件匣項目。學員的取消通知與感謝信將顯示於此。",
                )}
              </p>
            </div>
          )}
        </div>
      )}

      {section === "completed" && (
        <div className="animate-in fade-in duration-200">
          {completedSessions.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-muted-foreground">
                {t(
                  "No completed sessions yet. They’ll appear here once a session is marked complete.",
                  "目前還沒有已完成的場次。完成後會顯示在這裡。",
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {completedSessions.map((apt) => {
                const needsConfirm = mentorNeedsConfirm(apt)
                return (
                  <div
                    key={apt.id}
                    className={cn(
                      "rounded-lg border p-4 space-y-3",
                      needsConfirm
                        ? "border-foreground/40 bg-secondary/40"
                        : "border-border",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {apt.menteeName ?? apt.mentorName}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {apt.date} · {formatAppointmentTime(apt.date, apt.timeSlot, apt.mentorTimezone)}
                        </p>
                      </div>
                      {apt.completedBy === "no_show" ? (
                        <Badge variant="outline" className="text-[11px] font-normal border-border text-muted-foreground/50">
                          {t("Didn't happen", "未進行")}
                        </Badge>
                      ) : (
                        <StatusBadge status={apt.status} />
                      )}
                    </div>
                    {needsConfirm && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full text-xs border-foreground/40"
                        onClick={() => setCompletionQueue((q) => [apt, ...q.filter((x) => x.id !== apt.id)])}
                      >
                        {t("Did this session happen? Confirm →", "這次對話有進行嗎？確認 →")}
                      </Button>
                    )}
                    {!needsConfirm && apt.thankYouNote && (
                      <button
                        type="button"
                        onClick={() => setFeedbackDialogTarget(apt)}
                        className="text-xs font-medium text-foreground underline underline-offset-4 hover:opacity-70 transition-opacity"
                      >
                        {t("View feedback →", "查看學員回饋 →")}
                      </button>
                    )}
                  </div>
                )
              })}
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
            </>
          )}
        </div>
      )}

      <Dialog open={feedbackDialogTarget !== null} onOpenChange={(open) => { if (!open) setFeedbackDialogTarget(null) }}>
        <DialogContent className="sm:max-w-lg" showCloseButton>
          <DialogHeader>
            <DialogTitle>{t("Session Feedback", "學員回饋")}</DialogTitle>
            <DialogDescription className="sr-only">
              {t("Thank-you note from mentee.", "學員的感謝信。")}
            </DialogDescription>
          </DialogHeader>
          {feedbackDialogTarget && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {feedbackDialogTarget.date}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatAppointmentTime(feedbackDialogTarget.date, feedbackDialogTarget.timeSlot, feedbackDialogTarget.mentorTimezone)}
                </span>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("From", "來自")} {feedbackDialogTarget.menteeName ?? t("Mentee", "學員")}
                </p>
                <div className="max-h-[min(40vh,320px)] overflow-y-auto rounded-md border border-border bg-secondary/30 px-3 py-2.5 text-sm text-foreground whitespace-pre-wrap">
                  {feedbackDialogTarget.thankYouNote}
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="mt-6 gap-3 border-t border-border pt-6 pb-1 sm:justify-end">
            <Button type="button" variant="outline" size="default" className="min-h-10 px-5" onClick={() => setFeedbackDialogTarget(null)}>
              {t("Close", "關閉")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
    </>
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

  const refreshAppointments = useCallback(async () => {
    const scope = userMode === "mentor" && isMentorSetup ? "mentor" : "mentee"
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
  }, [userMode, isMentorSetup])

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

  // Re-fetch when a session is confirmed from the notification sidebar
  useEffect(() => {
    const handler = () => void refreshAppointments()
    window.addEventListener("gc:session-completed", handler)
    return () => window.removeEventListener("gc:session-completed", handler)
  }, [refreshAppointments])

  const currentRole = userMode === "mentor" && isMentorSetup ? "mentor" : "mentee"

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

  const handleSessionCompleted = useCallback((appointmentId: string, thankYouNote?: string) => {
    // Optimistic update — flip status and include note immediately
    setAppointments((prev) =>
      prev.map((a) =>
        a.id === appointmentId
          ? { ...a, status: "completed", ...(thankYouNote ? { thankYouNote } : {}) }
          : a
      ),
    )
    setMetrics((prev) => ({
      ...prev,
      confirmed: Math.max(0, prev.confirmed - 1),
      completed: prev.completed + 1,
    }))
    // Re-fetch in background to pick up thank_you_note, sessions_count, completedBy, etc.
    void refreshAppointments()
  }, [refreshAppointments])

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
                      <p className="text-xs text-muted-foreground">{t("Bio", "簡介")}</p>
                      <p className="rounded-sm bg-secondary px-2 py-1 text-xs text-muted-foreground">
                        {optimisticBio || t("No bio yet.", "尚無簡介。")}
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
                          {t("Go to Full Profile", "前往完整資料")}
                        </Link>
                        <Button size="sm" onClick={saveQuickBio} disabled={isUpdatingBio}>
                          {isUpdatingBio ? t("Saving...", "儲存中...") : t("Save Bio", "儲存簡介")}
                        </Button>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
                <p className="text-xs text-muted-foreground">
                  {currentRole === "mentor"
                    ? t("Mentor", "導師")
                    : profileState.roleType === "mentor"
                      ? t("Mentor", "導師")
                      : t("Mentee", "學員")}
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
                          toast.error(t("Failed to switch mode.", "切換模式失敗。"))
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
                      {t("Mentee", "學員")}
                    </button>
                    <button
                      onClick={async () => {
                        const ok = await switchUserMode("mentor")
                        if (!ok) {
                          toast.error(t("Failed to switch mode.", "切換模式失敗。"))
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
                      {t("Mentor", "導師")}
                    </button>
                  </div>
                </div>

                <Separator />
              </>
            )}

            {/* Quick Stats */}
            <div>
              <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("Quick Stats", "快速統計")}
              </p>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t("Pending", "待處理")}</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {metrics.pending}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t("Confirmed", "已確認")}</span>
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
                    toast.error(t("Failed to switch mode.", "切換模式失敗。"))
                  }
                }}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-sm transition-colors",
                  currentRole === "mentee"
                    ? "font-medium text-foreground bg-secondary"
                    : "text-muted-foreground"
                )}
              >
                {t("Mentee", "學員")}
              </button>
              <button
                onClick={async () => {
                  const ok = await switchUserMode("mentor")
                  if (!ok) {
                    toast.error(t("Failed to switch mode.", "切換模式失敗。"))
                  }
                }}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-sm transition-colors",
                  currentRole === "mentor"
                    ? "font-medium text-foreground bg-secondary"
                    : "text-muted-foreground"
                )}
              >
                {t("Mentor", "導師")}
              </button>
            </div>
          )}

          {currentRole === "mentor" ? (
            <MentorDashboard
              appointments={appointments}
              onMentorBookingCancelled={handleMentorBookingCancelled}
              onSessionCompleted={handleSessionCompleted}
              userName={sidebarIdentity.fullName}
            />
          ) : (
            <MenteeDashboard
              appointments={appointments}
              onCancelWithReason={handleCancelAppointment}
              onSessionCompleted={handleSessionCompleted}
              userName={sidebarIdentity.fullName}
            />
          )}
        </div>
      </div>

      <BecomeMentorModal />
    </div>
  )
}
