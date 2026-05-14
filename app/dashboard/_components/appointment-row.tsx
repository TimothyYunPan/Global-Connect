"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { CalendarDays, Clock, ExternalLink, MessageSquareText, Settings2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useI18n } from "@/lib/i18n"
import type { Appointment } from "@/lib/data"
import { requestOpenMentorAvailability } from "@/lib/open-mentor-availability"
import {
  formatAppointmentLocalDate,
  formatAppointmentTime,
  isAppointmentExpired,
  isInSessionWindowMessagePeriod,
} from "@/lib/appointment-time"
import { BookingIntentBadge, StatusBadge } from "@/app/dashboard/_components/appointment-badges"

export function AppointmentRow({
  appointment,
  onCancel,
  mentorCancelBooking,
  onViewed,
  suppressConfirmedStatusBadge = false,
  onAppointmentsRefresh,
}: {
  appointment: Appointment
  onCancel?: (appointmentId: string) => void
  /** Mentor-only: opens cancel flow (reason collected in parent dialog). */
  mentorCancelBooking?: () => void
  /** Called when the detail dialog is opened (marks notification as read). */
  onViewed?: () => void
  /** Upcoming / inbox lists: hide redundant "Confirmed" chip (completed tab uses its own badges). */
  suppressConfirmedStatusBadge?: boolean
  onAppointmentsRefresh?: () => void | Promise<void>
}) {
  const { t } = useI18n()
  const [detailOpen, setDetailOpen] = useState(false)
  const [sessionMsgOpen, setSessionMsgOpen] = useState(false)
  const [sessionMsgDraft, setSessionMsgDraft] = useState("")
  const [sessionLinkDraft, setSessionLinkDraft] = useState("")
  const [sessionSubmitting, setSessionSubmitting] = useState(false)
  const [windowTick, setWindowTick] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => setWindowTick((n) => n + 1), 20_000)
    return () => window.clearInterval(id)
  }, [])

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
  const isAvailabilityRequestNotice = appointment.inboxKind === "availability_request"
  const isMenteePreSessionNote = appointment.inboxKind === "mentee_pre_session_note"
  const isMentorPreSessionNote = appointment.inboxKind === "mentor_pre_session_note"

  void windowTick
  const sessionWindowBaseOk =
    appointment.status === "confirmed" &&
    !appointment.inboxKind &&
    !isAppointmentExpired(
      appointment.date,
      appointment.timeSlot,
      appointment.mentorTimezone,
      appointment.devExpiresAt,
    ) &&
    isInSessionWindowMessagePeriod(
      new Date(),
      appointment.date,
      appointment.timeSlot,
      appointment.mentorTimezone,
    )
  const showSessionWindowComposer =
    sessionWindowBaseOk &&
    ((showMenteeAsCounterparty &&
      appointment.type === "received" &&
      !(appointment.preSessionNoteMentor ?? "").trim()) ||
      (!showMenteeAsCounterparty &&
        appointment.type === "sent" &&
        !(appointment.preSessionNoteMentee ?? "").trim()))

  // Also show the mentor's reason on the original "sent" row so mentees see it without needing to check the Received tab.
  const isMentorCancelledSentRow =
    appointment.type === "sent" &&
    appointment.status === "cancelled" &&
    appointment.cancelledBy === "mentor"

  const showMentorCancelReason = isMenteeMentorCancelNotice || isMentorCancelledSentRow

  const mentorNoticeBody = appointment.cancellationReason?.trim() ?? ""
  const meetingUrl = appointment.meetingLink?.trim() ?? ""
  const showUpcomingMeetingEntry =
    appointment.status === "confirmed" &&
    !appointment.inboxKind &&
    meetingUrl.length > 0 &&
    !isAppointmentExpired(
      appointment.date,
      appointment.timeSlot,
      appointment.mentorTimezone,
      appointment.devExpiresAt,
    )

  const localAppointmentDate = formatAppointmentLocalDate(
    appointment.date,
    appointment.timeSlot,
    appointment.mentorTimezone,
  )

  /** Mentor inbox: view mentee + message only (no accept/decline). */
  const mentorBookingDetail =
    showMenteeAsCounterparty &&
    appointment.type === "received" &&
    !isMentorMenteeCancelNotice &&
    !isThankYouNotice &&
    !isAvailabilityRequestNotice &&
    !isMenteePreSessionNote &&
    !isMentorPreSessionNote

  const dialogTitle = isAvailabilityRequestNotice
    ? t("Availability reminder", "開放時段提醒")
    : isThankYouNotice
      ? t("Thank-you note from mentee", "學員的感謝信")
      : isMenteePreSessionNote
        ? t("Session message from mentee", "學員的時段內訊息")
        : isMentorPreSessionNote
          ? t("Session message from mentor", "導師的時段內訊息")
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

  const preSessionNoteBody = appointment.message?.trim() ?? ""

  const submitSessionWindowMessage = async () => {
    const msg = sessionMsgDraft.trim()
    if (!msg) {
      toast.error(t("Please enter a message.", "請輸入訊息內容。"))
      return
    }
    setSessionSubmitting(true)
    try {
      const link = sessionLinkDraft.trim()
      const res = await fetch(`/api/appointments/${appointment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "session_window_message",
          message: msg,
          ...(link ? { meetingLink: link } : {}),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(data.error || t("Could not send message.", "無法送出訊息。"))
      }
      toast.success(
        t("Your session message was sent (one time only).", "已送出時段內訊息（僅限一次）。"),
      )
      setSessionMsgOpen(false)
      setSessionMsgDraft("")
      setSessionLinkDraft("")
      await onAppointmentsRefresh?.()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("Could not send message.", "無法送出訊息。"))
    } finally {
      setSessionSubmitting(false)
    }
  }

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
              mentorBookingDetail || isAvailabilityRequestNotice ? (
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
            {isAvailabilityRequestNotice ? (
              <Badge variant="outline" className="text-[11px] font-normal border-border text-muted-foreground">
                {t("Reminder", "提醒")}
              </Badge>
            ) : suppressConfirmedStatusBadge && appointment.status === "confirmed" ? null : (
              <StatusBadge status={appointment.status} />
            )}
            <BookingIntentBadge mentorFocus={appointment.mentorFocus} stage={appointment.bookingStage} />
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
            {isAvailabilityRequestNotice ? (
              <span className="flex items-center gap-1 tabular-nums">
                <Clock className="h-3 w-3" />
                {appointment.createdAt && appointment.createdAt.length >= 10
                  ? t(`Sent ${appointment.createdAt.slice(0, 10)}`, `${appointment.createdAt.slice(0, 10)} 送出`)
                  : appointment.date}
              </span>
            ) : (
              <>
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-3 w-3" />
                  {localAppointmentDate}
                </span>
                <span className="flex items-center gap-1" suppressHydrationWarning>
                  <Clock className="h-3 w-3" />
                  {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
                </span>
              </>
            )}
          </div>
          {showUpcomingMeetingEntry ? (
            <div className="mt-2">
              <a
                href={meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {t("Join meeting", "加入會議")}
              </a>
            </div>
          ) : null}
          {showSessionWindowComposer ? (
            <div className="mt-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="text-xs h-8"
                onClick={() => {
                  setSessionMsgDraft("")
                  setSessionLinkDraft("")
                  setSessionMsgOpen(true)
                }}
              >
                {t("Send session message (once)", "傳送時段內訊息（僅一次）")}
              </Button>
              <p className="text-[11px] text-muted-foreground mt-1 max-w-md leading-snug">
                {t(
                  "From 30 minutes before until 30 minutes after the scheduled start you can send one message — for example an updated meeting link or a quick heads-up.",
                  "可在預定開始前 30 分鐘起至開始後 30 分鐘內傳送一次文字訊息，例如更新會議連結或提醒對方上線。",
                )}
              </p>
            </div>
          ) : null}
          {isThankYouNotice ? (
            <button
              type="button"
              onClick={openDetail}
              className="mt-1 w-full max-w-lg text-left rounded-sm outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 hover:underline">
                <MessageSquareText className="h-3 w-3 shrink-0 opacity-70" />
                {t("View thank-you note", "查看感謝信")}
              </span>
            </button>
          ) : isMenteePreSessionNote || isMentorPreSessionNote ? (
            <button
              type="button"
              onClick={openDetail}
              className="mt-1 w-full max-w-lg text-left rounded-sm outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {preSessionNoteBody ? (
                <p className="text-xs text-foreground line-clamp-2">{preSessionNoteBody}</p>
              ) : null}
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-4 hover:underline">
                <MessageSquareText className="h-3 w-3 shrink-0 opacity-70" />
                {t("View session message", "查看時段內訊息")}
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
                  {t("View full msg", "查看完整訊息")}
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
          ) : isAvailabilityRequestNotice ? (
            <div className="mt-1 space-y-2">
              <p className="text-xs text-muted-foreground leading-snug">
                {t(
                  `${t(primaryName, primaryNameZh)} is hoping you can open bookable slots this week or next week.`,
                  `${t(primaryName, primaryNameZh)} 希望你能開放這週或下週的可預約時段。`,
                )}
              </p>
              <a
                href="/dashboard#mentor-availability"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  requestOpenMentorAvailability()
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {t("Open my availability", "前往設定可用時間")}
              </a>
            </div>
          ) : !isMenteePreSessionNote && !isMentorPreSessionNote && appointment.message?.trim() ? (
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
            appointment.status === "confirmed" &&
            !isAvailabilityRequestNotice &&
            !isMenteePreSessionNote &&
            !isMentorPreSessionNote && (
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
            <DialogDescription
              className={isAvailabilityRequestNotice ? "text-sm text-muted-foreground" : "sr-only"}
            >
              {isAvailabilityRequestNotice
                ? t(
                    "A mentee would like you to publish bookable slots for this week or next week.",
                    "有學員希望你能釋出這週或下週的可預約時段。",
                  )
                : showMentorCancelReason
                  ? t("Mentor cancellation note and your booking context.", "導師取消說明與你的預約背景。")
                  : t("Booking request details and message.", "預約請求詳情與留言。")}
            </DialogDescription>
          </DialogHeader>

          {isAvailabilityRequestNotice ? (
            <div className="space-y-4 text-sm">
              <p className="text-foreground leading-relaxed">
                {t(
                  `${t(primaryName, primaryNameZh)} is hoping you can open bookable slots this week or next week.`,
                  `${t(primaryName, primaryNameZh)} 希望你能開放這週或下週的可預約時段，方便對方預約。`,
                )}
              </p>
              <a
                href="/dashboard#mentor-availability"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  requestOpenMentorAvailability(() => setDetailOpen(false))
                }}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-md border border-primary/40 bg-primary/5 px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/10 transition-colors"
              >
                <Settings2 className="h-4 w-4 shrink-0" aria-hidden />
                {t("Open my availability", "前往設定可用時間")}
              </a>
              {appointment.createdAt && appointment.createdAt.length >= 10 ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {t(`Sent ${appointment.createdAt.slice(0, 10)}`, `${appointment.createdAt.slice(0, 10)} 送出`)}
                </p>
              ) : null}
            </div>
          ) : null}

          {isThankYouNotice ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {localAppointmentDate}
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

          {isMenteePreSessionNote || isMentorPreSessionNote ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {localAppointmentDate}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
                </span>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("Message", "訊息")}
                </p>
                <div className="max-h-[min(40vh,320px)] overflow-y-auto rounded-md border border-border bg-secondary/30 px-3 py-2.5 text-sm text-foreground whitespace-pre-wrap">
                  {preSessionNoteBody ||
                    t("No message text was saved.", "沒有儲存訊息內容。")}
                </div>
              </div>
              {meetingUrl ? (
                <div className="pt-1">
                  <a
                    href={meetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("Join meeting", "加入會議")}
                  </a>
                </div>
              ) : null}
            </div>
          ) : null}

          {isMentorMenteeCancelNotice ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {localAppointmentDate}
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
                  {localAppointmentDate}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <BookingIntentBadge mentorFocus={appointment.mentorFocus} stage={appointment.bookingStage} />
              </div>
              {meetingUrl && appointment.status === "confirmed" ? (
                <div className="pt-1">
                  <a
                    href={meetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("Join meeting", "加入會議")}
                  </a>
                </div>
              ) : null}
            </div>
          )}

          {showMentorCancelReason ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {localAppointmentDate}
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
          ) : !isAvailabilityRequestNotice &&
            !isMenteePreSessionNote &&
            !isMentorPreSessionNote ? (
            <div className="space-y-2">
              {!mentorBookingDetail && (
                <p className="text-sm">
                  <span className="text-muted-foreground">{t("With", "對象")}: </span>
                  <span className="font-medium">{t(appointment.mentorName, appointment.mentorNameZh)}</span>
                </p>
              )}
              {!mentorBookingDetail &&
              meetingUrl &&
              appointment.status === "confirmed" &&
              !appointment.inboxKind ? (
                <div className="pb-1">
                  <a
                    href={meetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("Join meeting", "加入會議")}
                  </a>
                </div>
              ) : null}
              <p className="text-xs font-medium text-muted-foreground">{t("Message", "留言")}</p>
              <div className="max-h-[min(40vh,320px)] overflow-y-auto rounded-md border border-border bg-secondary/30 px-3 py-2.5 text-sm text-foreground whitespace-pre-wrap">
                {appointment.message?.trim()
                  ? appointment.message
                  : t("No message provided.", "對方尚未留下文字說明。")}
              </div>
            </div>
          ) : null}

          <DialogFooter className="mt-6 gap-3 border-t border-border pt-6 pb-1 sm:justify-end">
            <Button type="button" variant="outline" size="default" className="min-h-10 px-5" onClick={() => setDetailOpen(false)}>
              {t("Close", "關閉")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={sessionMsgOpen}
        onOpenChange={(open) => {
          setSessionMsgOpen(open)
          if (!open) {
            setSessionMsgDraft("")
            setSessionLinkDraft("")
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>
              {t("Session message (one time)", "時段內訊息（僅限一次）")}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {t(
                "The other person will see this in their notifications and inbox. Optional: paste a new Google Meet or Zoom link to update the meeting URL.",
                "對方會在通知與收件匣看到此訊息。選填：可貼上新的 Google Meet 或 Zoom 連結以更新會議網址。",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="gc-session-msg">
                {t("Message", "訊息")}
              </label>
              <Textarea
                id="gc-session-msg"
                value={sessionMsgDraft}
                onChange={(e) => setSessionMsgDraft(e.target.value)}
                rows={4}
                className="text-sm resize-y min-h-[96px]"
                placeholder={t(
                  "e.g. I do not see you in the call yet…",
                  "例如：我在會議室還沒看到你上線…",
                )}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="gc-session-link">
                {t("New meeting link (optional)", "新會議連結（選填）")}
              </label>
              <Input
                id="gc-session-link"
                type="url"
                value={sessionLinkDraft}
                onChange={(e) => setSessionLinkDraft(e.target.value)}
                className="text-sm"
                placeholder="https://"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSessionMsgOpen(false)}
              disabled={sessionSubmitting}
            >
              {t("Cancel", "取消")}
            </Button>
            <Button type="button" onClick={() => void submitSessionWindowMessage()} disabled={sessionSubmitting}>
              {sessionSubmitting ? t("Sending…", "送出中…") : t("Send", "送出")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
