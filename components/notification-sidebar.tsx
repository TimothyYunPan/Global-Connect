"use client"

import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import Link from "next/link"
import { Bell, ChevronDown, ChevronUp, Settings2 } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet"
import { useAppContext } from "@/components/app-providers"
import { useNotificationRead } from "@/hooks/use-notification-read"
import { useI18n } from "@/lib/i18n"
import {
  formatAppointmentLocalDate,
  formatAppointmentTime,
  isAppointmentExpired,
} from "@/lib/appointment-time"
import { cn } from "@/lib/utils"
import type { Appointment } from "@/lib/data"
import { isFinishedStatus } from "@/lib/appointment-status"
import { isMentorNewBookingInboxItem } from "@/lib/mentor-booking-notification"
import { SessionCompletionModal } from "@/components/session-completion-modal"
import { requestOpenMentorAvailability } from "@/lib/open-mentor-availability"

const PENDING_COMPLETION_SUFFIX = "-pending-completion"

/** Sort rule: pending first → unread before read → newest first. Used when the sidebar opens (not while interacting). */
function compareNotifications(
  a: Appointment,
  b: Appointment,
  read: (id: string) => boolean,
) {
  const aPending = a.inboxKind === "pending_completion" ? 0 : 1
  const bPending = b.inboxKind === "pending_completion" ? 0 : 1
  if (aPending !== bPending) return aPending - bPending
  const aUnread =
    a.inboxKind === "pending_completion" || !read(a.id) ? 0 : 1
  const bUnread =
    b.inboxKind === "pending_completion" || !read(b.id) ? 0 : 1
  if (aUnread !== bUnread) return aUnread - bUnread
  const ta = a.createdAt ? new Date(a.createdAt).getTime() : new Date(a.date).getTime()
  const tb = b.createdAt ? new Date(b.createdAt).getTime() : new Date(b.date).getTime()
  return tb - ta
}

interface NotificationSidebarProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  userName?: string
}

function NotificationItem({
  appt,
  isRead,
  onRead,
  onOpenCompletion,
  onNavigate,
}: {
  appt: Appointment
  isRead: boolean
  onRead: () => void
  onOpenCompletion?: (appt: Appointment) => void
  /** Close the sheet when following an in-app link (e.g. dashboard deep link). */
  onNavigate?: () => void
}) {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState(false)

  const isMentorCancelled = appt.inboxKind === "mentor_cancelled"
  const isMenteeCancelled = appt.inboxKind === "mentee_cancelled"
  const isThankYou = appt.inboxKind === "thank_you_received"
  const isPendingCompletion = appt.inboxKind === "pending_completion"
  const isAvailabilityRequest = appt.inboxKind === "availability_request"
  const isMenteePreSession = appt.inboxKind === "mentee_pre_session_note"
  const isMentorPreSession = appt.inboxKind === "mentor_pre_session_note"
  const isNewBookingNotice = isMentorNewBookingInboxItem(appt)

  const counterpartyName = isAvailabilityRequest
    ? (appt.menteeName ?? "Mentee")
    : isMenteeCancelled || isThankYou || isNewBookingNotice || isMenteePreSession
    ? (appt.menteeName ?? "Mentee")
    : isMentorPreSession
      ? (appt.mentorName ?? "Mentor")
      : (appt.mentorName ?? "Mentor")
  const initials = counterpartyName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  const actionLabel = isMenteeCancelled
    ? t("cancelled their booking with you", "取消了與你的預約")
    : isThankYou
      ? t("confirmed your coffee chat happened", "確認了你們的 coffee chat 進行了")
      : isPendingCompletion
        ? t("session ended — awaiting confirmation", "場次已結束，等待確認")
      : isAvailabilityRequest
        ? t(
            "is hoping you can open some availability this week or next week",
            "希望你這週或下週可以開放一些可預約時段",
          )
      : isMenteePreSession || isMentorPreSession
        ? t(
            "sent a one-time message around your session time",
            "在會議前後時段傳了一則一次性訊息",
          )
      : isNewBookingNotice
        ? t("booked a session with you", "預約了你的時段")
        : t("cancelled your booking", "取消了你的預約")

  const reason = isThankYou
    ? (appt.thankYouNote?.trim() ?? "")
    : isAvailabilityRequest
      ? ""
    : isMenteePreSession || isMentorPreSession
      ? (appt.message?.trim() ?? "")
    : isNewBookingNotice
      ? (appt.message?.trim() ?? "")
    : (!isPendingCompletion ? appt.cancellationReason?.trim() ?? "" : "")

  // pending_completion is always unread; expanding never marks it read
  const effectiveIsRead = isPendingCompletion ? false : isRead

  const handleToggle = () => {
    if (!expanded) {
      setExpanded(true)
      if (!isPendingCompletion) onRead()
    } else {
      setExpanded(false)
    }
  }

  return (
    <div
      className={cn(
        "px-4 py-3 border-b border-border transition-colors",
        !effectiveIsRead && "bg-secondary/40"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="relative shrink-0 mt-0.5">
          <Avatar className="h-8 w-8">
            <AvatarFallback className="bg-foreground text-background text-xs font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
          {!effectiveIsRead && (
            <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-foreground ring-1 ring-background" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm leading-snug">
            <span className="font-medium text-foreground">{counterpartyName}</span>{" "}
            <span className="text-muted-foreground">{actionLabel}</span>
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {formatAppointmentLocalDate(appt.date, appt.timeSlot, appt.mentorTimezone)} ·{" "}
            {formatAppointmentTime(appt.date, appt.timeSlot, appt.mentorTimezone)}
          </p>

          {isAvailabilityRequest && (
            <a
              href="/dashboard#mentor-availability"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                e.preventDefault()
                requestOpenMentorAvailability(() => onNavigate?.())
              }}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-primary/35 bg-primary/5 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
            >
              <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {t("Open my availability", "前往設定可用時間")}
            </a>
          )}

          {isPendingCompletion && (
            <button
              type="button"
              onClick={() => onOpenCompletion?.(appt)}
              className="mt-1.5 text-xs font-medium text-foreground underline underline-offset-4 hover:opacity-70 transition-opacity"
            >
              {t("Confirm session →", "確認場次 →")}
            </button>
          )}

          {reason && (
            <button
              type="button"
              onClick={handleToggle}
              className="mt-1.5 flex items-center gap-1 text-xs font-medium text-foreground hover:underline underline-offset-4 transition-colors"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-3 w-3" />
                  {isThankYou
                    ? t("Hide note", "收起感謝信")
                    : isMenteePreSession || isMentorPreSession || isNewBookingNotice
                      ? t("Hide message", "收起留言")
                      : t("Hide reason", "收起原因")}
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" />
                  {isThankYou
                    ? t("View thank-you note", "查看感謝信")
                    : isMenteePreSession || isMentorPreSession || isNewBookingNotice
                      ? t("View message", "查看留言")
                      : t("View reason", "查看原因")}
                </>
              )}
            </button>
          )}

          {!reason && !isPendingCompletion && !effectiveIsRead && (
            <button
              type="button"
              onClick={() => onRead()}
              className="mt-1 text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-4"
            >
              {t("Mark as read", "標記已讀")}
            </button>
          )}

          {expanded && reason && (
            <div className="mt-2 rounded-md border border-border bg-secondary/50 px-3 py-2 [overflow-anchor:none]">
              <p className="text-xs text-foreground whitespace-pre-wrap">{reason}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function NotificationSidebar({ open, onOpenChange, userName = "You" }: NotificationSidebarProps) {
  const { t } = useI18n()
  const { authUser, setNotificationCount } = useAppContext()
  const { isRead, markRead } = useNotificationRead()

  const [notifications, setNotifications] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(false)
  const [fetched, setFetched] = useState(false)
  const [completionTarget, setCompletionTarget] = useState<Appointment | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  /** Snapshot sort once per panel open (not live); reset when sheet closes. */
  const panelSortSnapshottedRef = useRef(false)
  const [panelOrderIds, setPanelOrderIds] = useState<string[] | null>(null)

  const fetchNotifications = useCallback(async (showSpinner = true) => {
    if (!authUser) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    if (showSpinner) setLoading(true)
    try {
      const [mentorRes, menteeRes] = await Promise.all([
        fetch("/api/appointments?scope=mentor", { signal: controller.signal }),
        fetch("/api/appointments?scope=mentee", { signal: controller.signal }),
      ])
      if (!mentorRes.ok && !menteeRes.ok) return

      const parseList = async (res: Response): Promise<Appointment[]> => {
        if (!res.ok) return []
        const json = await res.json()
        return Array.isArray(json) ? json : (json.appointments ?? [])
      }
      const [mentorList, menteeList] = await Promise.all([
        parseList(mentorRes),
        parseList(menteeRes),
      ])
      // Same account may act as mentor on some bookings and mentee on others; merge without splitting by UI mode.
      const seen = new Set<string>()
      const data: Appointment[] = []
      for (const a of [...menteeList, ...mentorList]) {
        if (seen.has(a.id)) continue
        seen.add(a.id)
        data.push(a)
      }
      const inbox = data.filter(
        (a) =>
          a.inboxKind === "mentor_cancelled" ||
          a.inboxKind === "mentee_cancelled" ||
          a.inboxKind === "thank_you_received" ||
          a.inboxKind === "availability_request" ||
          a.inboxKind === "mentee_pre_session_note" ||
          a.inboxKind === "mentor_pre_session_note" ||
          isMentorNewBookingInboxItem(a),
      )
      // Synthetic pending-completion rows: show when this user hasn't confirmed yet.
      // Mentee (type=sent): confirmed+expired, or completed-by-mentor only.
      // Mentor (type=received): confirmed+expired, or completed-by-mentee only.
      const pending: Appointment[] = data
        .filter((a) => {
          if (a.inboxKind) return false
          if (!isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)) return false
          if (a.status === "confirmed") return true
          if (isFinishedStatus(a.status)) {
            if (a.type === "sent") return a.completedBy === "mentor"
            if (a.type === "received") return a.completedBy === "mentee"
          }
          return false
        })
        .map((a) => ({
          ...a,
          id: `${a.id}${PENDING_COMPLETION_SUFFIX}`,
          inboxKind: "pending_completion" as const,
        }))
      setNotifications([...inbox, ...pending])
      setFetched(true)
    } catch (e) {
      if ((e as { name?: string })?.name === "AbortError") return
    } finally {
      if (showSpinner && !controller.signal.aborted) setLoading(false)
    }
  }, [authUser])

  // When sidebar opens: refetch fresh data and mark all regular notifications as read
  useEffect(() => {
    if (!open) return
    void fetchNotifications(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Snapshot sort once when this open finishes loading (not on every isRead change).
  useEffect(() => {
    if (!open) {
      panelSortSnapshottedRef.current = false
      setPanelOrderIds(null)
      return
    }
    if (loading || !fetched) return

    const fixEmptySnap =
      panelSortSnapshottedRef.current &&
      (panelOrderIds?.length ?? 0) === 0 &&
      notifications.length > 0
    if (panelSortSnapshottedRef.current && !fixEmptySnap) return
    if (fixEmptySnap) panelSortSnapshottedRef.current = false

    panelSortSnapshottedRef.current = true
    const sorted = [...notifications].sort((a, b) =>
      compareNotifications(a, b, isRead),
    )
    setPanelOrderIds(sorted.map((a) => a.id))
    // isRead omitted on purpose — only snapshot at sort time; marking read must not resort.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loading, fetched, notifications, panelOrderIds])

  const orderedAppointments = useMemo(() => {
    if (!panelOrderIds?.length) return []
    return panelOrderIds
      .map((id) => notifications.find((n) => n.id === id))
      .filter((n): n is Appointment => n != null)
  }, [notifications, panelOrderIds])

  // pending_completion is always unread regardless of localStorage read state
  const unreadCount = notifications.filter(
    (a) => a.inboxKind === "pending_completion" || !isRead(a.id)
  ).length

  // Keep header badge in sync whenever read state or notifications change
  useEffect(() => {
    if (fetched) setNotificationCount(unreadCount)
  }, [unreadCount, fetched, setNotificationCount])

  const handleOpenCompletion = useCallback((appt: Appointment) => {
    // strip the synthetic suffix to get the real appointment
    const real: Appointment = {
      ...appt,
      id: appt.id.endsWith(PENDING_COMPLETION_SUFFIX)
        ? appt.id.slice(0, -PENDING_COMPLETION_SUFFIX.length)
        : appt.id,
      inboxKind: undefined,
    }
    setCompletionTarget(real)
  }, [])

  const handleCompletionConfirmed = useCallback((apptId: string) => {
    setNotifications((prev) =>
      prev.filter(
        (n) =>
          n.id !== `${apptId}${PENDING_COMPLETION_SUFFIX}` &&
          n.id !== apptId
      )
    )
    setCompletionTarget(null)
    // Notify dashboard (or any listener) that a session was confirmed from the sidebar
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("gc:session-completed", { detail: { apptId } }))
    }
  }, [])

  return (
    <>
    {completionTarget && (
      <SessionCompletionModal
        appointment={completionTarget}
        role={completionTarget.type === "received" ? "mentor" : "mentee"}
        userName={userName}
        onClose={() => setCompletionTarget(null)}
        onConfirmed={handleCompletionConfirmed}
      />
    )}
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex flex-col p-0 w-full sm:max-w-sm">
        <SheetHeader className="border-b border-border pl-4 pr-14 pt-4 pb-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-foreground" />
            <SheetTitle className="text-base">
              {t("Notifications", "通知")}
            </SheetTitle>
            {unreadCount > 0 && (
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-semibold text-background tabular-nums">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto [overflow-anchor:none]">
          {loading && (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
              {t("Loading…", "載入中…")}
            </div>
          )}

          {!loading && fetched && notifications.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
              <Bell className="h-8 w-8 opacity-30" />
              <p className="text-sm">{t("No notifications", "暫無通知")}</p>
            </div>
          )}

          {!loading &&
            orderedAppointments.map((appt) => (
              <NotificationItem
                key={appt.id}
                appt={appt}
                isRead={isRead(appt.id)}
                onRead={() => markRead([appt.id])}
                onOpenCompletion={appt.inboxKind === "pending_completion" ? handleOpenCompletion : undefined}
                onNavigate={() => onOpenChange(false)}
              />
            ))}
        </div>

        <SheetFooter className="border-t border-border px-4 py-3">
          <Link
            href="/dashboard"
            onClick={() => onOpenChange(false)}
            className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors underline underline-offset-4"
          >
            {t("View all in Dashboard", "在控制台查看全部")}
          </Link>
        </SheetFooter>
      </SheetContent>
    </Sheet>
    </>
  )
}
