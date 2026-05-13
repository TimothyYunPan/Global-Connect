"use client"

import { useState } from "react"
import Link from "next/link"
import { CalendarDays, Clock, ExternalLink, MessageSquareText, Settings2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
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
} from "@/lib/appointment-time"
import { BookingIntentBadge, StatusBadge } from "@/app/dashboard/_components/appointment-badges"

export function AppointmentRow({
  appointment,
  onCancel,
  mentorCancelBooking,
  onViewed,
  suppressConfirmedStatusBadge = false,
}: {
  appointment: Appointment
  onCancel?: (appointmentId: string) => void
  /** Mentor-only: opens cancel flow (reason collected in parent dialog). */
  mentorCancelBooking?: () => void
  /** Called when the detail dialog is opened (marks notification as read). */
  onViewed?: () => void
  /** Upcoming / inbox lists: hide redundant "Confirmed" chip (completed tab uses its own badges). */
  suppressConfirmedStatusBadge?: boolean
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
  const isAvailabilityRequestNotice = appointment.inboxKind === "availability_request"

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
    !isAvailabilityRequestNotice

  const dialogTitle = isAvailabilityRequestNotice
    ? t("Availability reminder", "開放時段提醒")
    : isThankYouNotice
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
            appointment.status === "confirmed" &&
            !isAvailabilityRequestNotice && (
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
          ) : !isAvailabilityRequestNotice ? (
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
    </>
  )
}
