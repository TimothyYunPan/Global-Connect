"use client"

import { useState, useEffect, useMemo } from "react"
import Link from "next/link"
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Send,
  Inbox,
  X,
  Bell,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useAppContext } from "@/components/app-providers"
import { useI18n } from "@/lib/i18n"
import type { Appointment } from "@/lib/data"
import { cn } from "@/lib/utils"
import { useNotificationRead } from "@/hooks/use-notification-read"
import { SessionCompletionModal } from "@/components/session-completion-modal"
import { loadAskedIds } from "@/lib/session-completion"
import {
  isAppointmentExpired,
  formatAppointmentLocalDate,
  formatAppointmentTime,
} from "@/lib/appointment-time"
import { isFinishedStatus } from "@/lib/appointment-status"
import { AppointmentRow } from "@/app/dashboard/_components/appointment-row"
import { StatusBadge } from "@/app/dashboard/_components/appointment-badges"

const MENTEE_CANCEL_LIMIT = 3

export function MenteeDashboard({
  appointments,
  onCancelWithReason,
  onSessionCompleted,
  onAppointmentsRefresh,
  userName,
}: {
  appointments: Appointment[]
  onCancelWithReason: (appointmentId: string, reason: string) => void
  onSessionCompleted?: (
    appointmentId: string,
    thankYouNote?: string,
    meta?: { outcome?: "no_show"; role: "mentee" | "mentor" },
  ) => void
  onAppointmentsRefresh?: () => void | Promise<void>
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
    (a.status === "confirmed" || (isFinishedStatus(a.status) && a.completedBy === "mentor")) &&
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
    () =>
      appointments.filter(
        (a) => a.inboxKind === "mentor_cancelled" || a.inboxKind === "mentor_pre_session_note",
      ),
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
            (isFinishedStatus(a.status) && a.completedBy === "mentor")),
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
        !isFinishedStatus(a.status) &&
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

  const finishedSectionSessionsMentee = useMemo(() => {
    const list = appointments.filter(
      (a) =>
        a.type === "sent" &&
        !a.inboxKind &&
        (isFinishedStatus(a.status) ||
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
        onConfirmed={(id, note, meta) => {
          setCompletionQueue((q) => q.filter((a) => a.id !== id))
          onSessionCompleted?.(id, note, meta)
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
          {t("Finished", "已結束")}
          <span className="text-xs text-muted-foreground tabular-nums">
            {finishedSectionSessionsMentee.length}
          </span>
        </button>
      </div>

      {tab === "completed" ? (
        finishedSectionSessionsMentee.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-muted-foreground">
              {t(
                "No finished sessions yet. They'll appear here once a session time has passed.",
                "尚無已結束的場次。時間到後將顯示在此。",
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-4 animate-in fade-in duration-200">
            {finishedSectionSessionsMentee.map((apt) => {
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
                        {formatAppointmentLocalDate(apt.date, apt.timeSlot, apt.mentorTimezone)} ·{" "}
                        {formatAppointmentTime(apt.date, apt.timeSlot, apt.mentorTimezone)}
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
            const unread =
              (apt.inboxKind === "mentor_cancelled" || apt.inboxKind === "mentor_pre_session_note") &&
              !isRead(apt.id)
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
                    suppressConfirmedStatusBadge
                    onAppointmentsRefresh={onAppointmentsRefresh}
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
                  "No mentor notifications yet. When a mentor cancels or sends a session-time message, it appears here.",
                  "尚無導師通知。當導師取消預約或在會議前後傳一次性訊息時，會顯示於此。",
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
