"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import Link from "next/link"
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Settings2,
  Bell,
  X,
} from "lucide-react"
import { toast } from "sonner"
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
import { AvailabilityGrid } from "@/components/availability-grid"
import { useAppContext } from "@/components/app-providers"
import { useI18n } from "@/lib/i18n"
import type { Appointment } from "@/lib/data"
import { cn } from "@/lib/utils"
import {
  availabilityGridsEqual,
  createEmptyRollingDateAvailability,
  normalizeAvailabilityFromApi,
  normalizeRollingDayRow,
} from "@/lib/mentor-availability-grid"
import { useNotificationRead } from "@/hooks/use-notification-read"
import { SessionCompletionModal } from "@/components/session-completion-modal"
import { loadAskedIds } from "@/lib/session-completion"
import { OPEN_MENTOR_AVAILABILITY_EVENT } from "@/lib/open-mentor-availability"
import {
  isAppointmentExpired,
  formatAppointmentLocalDate,
  formatAppointmentTime,
} from "@/lib/appointment-time"
import { isActuallyCompletedSession, isFinishedStatus } from "@/lib/appointment-status"
import { isMentorNewBookingInboxItem } from "@/lib/mentor-booking-notification"
import { AppointmentRow } from "@/app/dashboard/_components/appointment-row"
import { MentorFinishedOutcomeBadge } from "@/app/dashboard/_components/appointment-badges"
import { MentorTimezoneSetting } from "@/components/mentor-timezone-setting"
import { getViewerIanaTimezone } from "@/lib/timezone-display"

export function MentorDashboard({
  appointments,
  onMentorBookingCancelled,
  onSessionCompleted,
  onAppointmentsRefresh,
  userName,
}: {
  appointments: Appointment[]
  onMentorBookingCancelled?: (appointmentId: string) => void
  onSessionCompleted?: (
    appointmentId: string,
    thankYouNote?: string,
    meta?: { outcome?: "no_show"; role: "mentee" | "mentor" },
  ) => void
  onAppointmentsRefresh?: () => void | Promise<void>
  userName: string
}) {
  const { t } = useI18n()
  const { mentorProfile } = useAppContext()
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"

  const [section, setSection] = useState<"upcoming" | "inbox" | "availability" | "completed">("upcoming")

  /** Deep link: hash and same-page links (Next.js often skips `hashchange` on client nav). */
  useEffect(() => {
    const MENTOR_AVAILABILITY_HASH = "#mentor-availability"
    const syncFromHash = () => {
      if (typeof window === "undefined") return
      if (window.location.hash === MENTOR_AVAILABILITY_HASH) {
        setSection("availability")
      }
    }
    const syncFromEvent = () => setSection("availability")
    syncFromHash()
    window.addEventListener("hashchange", syncFromHash)
    window.addEventListener(OPEN_MENTOR_AVAILABILITY_EVENT, syncFromEvent)
    return () => {
      window.removeEventListener("hashchange", syncFromHash)
      window.removeEventListener(OPEN_MENTOR_AVAILABILITY_EVENT, syncFromEvent)
    }
  }, [])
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
    (a.status === "confirmed" || (isFinishedStatus(a.status) && a.completedBy === "mentee")) &&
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
        .filter(
          (a) =>
            a.type === "received" &&
            a.status === "confirmed" &&
            !a.inboxKind,
        )
        .map((a) => ({ date: a.date, time_slot: a.timeSlot })),
    [appointments],
  )

  const upcomingSessions = appointments.filter(
    (a) =>
      a.type === "received" &&
      a.status === "confirmed" &&
      !a.inboxKind &&
      !isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt)
  )

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null)
  const [cancelReasonDraft, setCancelReasonDraft] = useState("")
  const [cancelSubmitting, setCancelSubmitting] = useState(false)

  const [availability, setAvailability] = useState<Record<string, boolean[]>>(() =>
    createEmptyRollingDateAvailability("UTC"),
  )
  const [availabilityLoading, setAvailabilityLoading] = useState(true)
  const [availabilitySaving, setAvailabilitySaving] = useState(false)
  const [availabilityDirty, setAvailabilityDirty] = useState(false)
  const availabilityBaselineRef = useRef<Record<string, boolean[]> | null>(null)
  const [listingTimezone, setListingTimezone] = useState("")

  useEffect(() => {
    if (section !== "availability") return
    const listingId = mentorProfile?.mentorId?.trim()
    if (!listingId) {
      setAvailabilityLoading(false)
      return
    }
    const mentorListingId = listingId
    let mounted = true
    async function loadAvailability() {
      setAvailabilityLoading(true)
      try {
        const url = `/api/onboarding/mentor?mentorProfileId=${encodeURIComponent(mentorListingId)}`
        const res = await fetch(url, { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as {
          availability?: Record<string, boolean[]>
          timezone?: string
        }
        if (!mounted) return
        const tzRaw =
          typeof data.timezone === "string" && data.timezone.trim() !== "" ? data.timezone.trim() : ""
        const tz = tzRaw || getViewerIanaTimezone()

        const normalized =
          data.availability && typeof data.availability === "object"
            ? normalizeAvailabilityFromApi(data.availability, tz)
            : createEmptyRollingDateAvailability(tz)
        setListingTimezone(tz)
        setAvailability(normalized)
        availabilityBaselineRef.current = JSON.parse(JSON.stringify(normalized)) as Record<
          string,
          boolean[]
        >
      } catch {
        /* keep empty grid */
      } finally {
        if (mounted) setAvailabilityLoading(false)
      }
    }
    void loadAvailability()
    return () => {
      mounted = false
    }
  }, [section, mentorProfile?.mentorId])

  useEffect(() => {
    if (!availabilityBaselineRef.current) return
    setAvailabilityDirty(
      !availabilityGridsEqual(availability, availabilityBaselineRef.current),
    )
  }, [availability])

  const handleToggleAvailability = useCallback((calendarDateIso: string, slot: number) => {
    setAvailability((prev) => {
      const updated = { ...prev }
      const row = normalizeRollingDayRow(updated[calendarDateIso])
      row[slot] = !row[slot]
      updated[calendarDateIso] = row
      return updated
    })
  }, [])

  const commitListingTimezone = useCallback(
    async (nextTz: string) => {
      const trimmed = nextTz.trim()
      if (!trimmed || trimmed === listingTimezone) return
      try {
        const patchRes = await fetch("/api/onboarding/mentor", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ timezone: trimmed }),
        })
        const data = (await patchRes.json().catch(() => ({}))) as {
          error?: string
          timezone?: string
          availability?: Record<string, boolean[]>
          availabilityAnchorMs?: number
        }
        if (!patchRes.ok) {
          throw new Error(data.error || "Failed to update timezone.")
        }
        const mergedTz =
          typeof data.timezone === "string" && data.timezone.trim() !== ""
            ? data.timezone.trim()
            : trimmed
        setListingTimezone(mergedTz)
        const anchorMs =
          typeof data.availabilityAnchorMs === "number" && Number.isFinite(data.availabilityAnchorMs)
            ? data.availabilityAnchorMs
            : Date.now()
        const anchorDate = new Date(anchorMs)
        const normalized =
          data.availability && typeof data.availability === "object"
            ? normalizeAvailabilityFromApi(data.availability, mergedTz, anchorDate)
            : createEmptyRollingDateAvailability(mergedTz, anchorDate)
        setAvailability(normalized)
        availabilityBaselineRef.current = JSON.parse(JSON.stringify(normalized)) as Record<
          string,
          boolean[]
        >
        setAvailabilityDirty(false)
        toast.success(
          t(
            "Listing timezone updated. Open hours keep the same real-world times, shown in your new zone.",
            "上架時區已更新；開放時段已換算為同一實際時間，並以新時區顯示。",
          ),
        )
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : t("Could not update timezone.", "無法更新時區。"),
        )
      }
    },
    [listingTimezone, t],
  )

  const handleSaveAvailability = useCallback(async () => {
    setAvailabilitySaving(true)
    try {
      const tz = listingTimezone.trim() || getViewerIanaTimezone()
      const res = await fetch("/api/onboarding/mentor", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          availability,
          timezone: tz,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(data.error || "Save failed.")
      }
      availabilityBaselineRef.current = JSON.parse(JSON.stringify(availability)) as Record<
        string,
        boolean[]
      >
      setAvailabilityDirty(false)
      toast.success(t("Availability saved.", "開放時間已儲存。"))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("Failed to save.", "儲存失敗。"))
    } finally {
      setAvailabilitySaving(false)
    }
  }, [availability, listingTimezone, t])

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
    () =>
      appointments.filter(
        (a) =>
          a.inboxKind === "mentee_cancelled" ||
          a.inboxKind === "thank_you_received" ||
          a.inboxKind === "availability_request" ||
          a.inboxKind === "mentee_pre_session_note" ||
          isMentorNewBookingInboxItem(a),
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
            (isFinishedStatus(a.status) && a.completedBy === "mentee")),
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

  const finishedSectionSessionsMentor = appointments.filter(
    (a) =>
      a.type === "received" &&
      !a.inboxKind &&
      (isFinishedStatus(a.status) ||
        (a.status === "confirmed" &&
          isAppointmentExpired(a.date, a.timeSlot, a.mentorTimezone, a.devExpiresAt))),
  )

  const actuallyCompletedCountMentor = useMemo(
    () =>
      appointments.filter(
        (a) =>
          a.type === "received" &&
          !a.inboxKind &&
          isActuallyCompletedSession(a),
      ).length,
    [appointments],
  )

  const sections = [
    { key: "upcoming" as const, label: t("Upcoming", "即將到來"), count: upcomingSessions.length },
    { key: "inbox" as const, label: t("Inbox", "收件匣"), count: unreadMentorCount > 0 ? unreadMentorCount : inboxNotificationsMentor.length },
    { key: "completed" as const, label: t("Finished", "已結束"), count: finishedSectionSessionsMentor.length },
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
        onConfirmed={(id, note, meta) => {
          setCompletionQueue((q) => q.filter((a) => a.id !== id))
          onSessionCompleted?.(id, note, meta)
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
      {mentorProfile && !mentorProfile.listingActive && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-amber-500/35 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 dark:border-amber-600/40 dark:bg-amber-950/35 dark:text-amber-50"
        >
          <p className="font-medium">
            {t("Listing review in progress", "公開資料審核中")}
          </p>
          <p className="mt-1 text-xs opacity-90 leading-relaxed">
            {t(
              "We’re verifying your LinkedIn profile. Manual review usually finishes within 2–3 business days. Your mentor tools below stay available; Discover goes live after approval.",
              "我們正在依你提供的 LinkedIn 核對身份，人工審核通常於 2–3 個工作天內完成。下方導師功能仍可使用；通過審核後會開放 Discover 公開上架。",
            )}
          </p>
        </div>
      )}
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
       
      </div>

      {/* Stats row */}
      <div className="mb-8 grid grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setSection("upcoming")}
          className="rounded-lg border border-border p-4 text-left transition-colors hover:bg-secondary/40"
        >
          <p className="text-2xl font-semibold tabular-nums text-foreground">{upcomingSessions.length}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Upcoming Sessions", "即將到來的會談")}</p>
        </button>
        <button
          type="button"
          onClick={() => setSection("completed")}
          className="rounded-lg border border-border p-4 text-left transition-colors hover:bg-secondary/40"
        >
          <p className="text-2xl font-semibold tabular-nums text-foreground">{actuallyCompletedCountMentor}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("Completed sessions", "已完成會談")}</p>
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
                  suppressConfirmedStatusBadge
                  onAppointmentsRefresh={onAppointmentsRefresh}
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
                        suppressConfirmedStatusBadge
                        onAppointmentsRefresh={onAppointmentsRefresh}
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
                  "No inbox items yet. Cancellations, thank-you notes, and session-time messages from mentees appear here.",
                  "目前沒有收件匣項目。學員的取消通知、感謝信與會議前後一次性訊息將顯示於此。",
                )}
              </p>
            </div>
          )}
        </div>
      )}

      {section === "completed" && (
        <div className="animate-in fade-in duration-200">
          {finishedSectionSessionsMentor.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-muted-foreground">
                {t(
                  "No finished sessions yet. They’ll appear here once a session time has passed.",
                  "目前還沒有已結束的場次。時間到後會顯示在這裡。",
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {finishedSectionSessionsMentor.map((apt) => {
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
                          {formatAppointmentLocalDate(apt.date, apt.timeSlot, apt.mentorTimezone)} ·{" "}
                          {formatAppointmentTime(apt.date, apt.timeSlot, apt.mentorTimezone)}
                        </p>
                      </div>
                      <MentorFinishedOutcomeBadge apt={apt} />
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
        <div id="mentor-availability" className="animate-in fade-in duration-200">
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
              <div className="mb-6 max-w-xl">
                <MentorTimezoneSetting
                  value={listingTimezone || getViewerIanaTimezone()}
                  onPick={commitListingTimezone}
                  disabled={availabilitySaving}
                />
              </div>
              <AvailabilityGrid
                availability={availability}
                mentorTimezone={listingTimezone || getViewerIanaTimezone()}
                mentorName={mentorProfile?.name || "Mentor"}
                mentorProfileId={mentorProfile?.mentorId}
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
