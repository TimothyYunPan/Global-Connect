"use client"

import { Badge } from "@/components/ui/badge"
import { useI18n } from "@/lib/i18n"
import type { Appointment } from "@/lib/data"
import { isAppointmentExpired } from "@/lib/appointment-time"
import { isActuallyCompletedSession } from "@/lib/appointment-status"
import {
  BOOKING_DOMAIN_LABELS,
  BOOKING_STAGE_LABELS,
  inferBookingDomainFromStage,
  isBookingStageId,
  isValidBooking,
  type BookingDomainId,
} from "@/lib/booking-stage"

export function StatusBadge({ status }: { status: Appointment["status"] }) {
  const { t } = useI18n()
  const config: Record<Appointment["status"], { label: string; labelZh: string; className: string }> = {
    pending: { label: "Pending", labelZh: "待處理", className: "border-border text-muted-foreground" },
    confirmed: { label: "Confirmed", labelZh: "已確認", className: "border-foreground text-foreground" },
    finished: { label: "Completed", labelZh: "已完成", className: "border-border text-muted-foreground" },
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

/** Mentor Finished tab: avoid labeling every `finished` row as "Completed" when stats only count mentor-affirmed sessions. */
export function MentorFinishedOutcomeBadge({ apt }: { apt: Appointment }) {
  const { t } = useI18n()
  if (apt.completedBy === "no_show") {
    return (
      <Badge variant="outline" className="text-[11px] font-normal border-border text-muted-foreground/50">
        {t("Didn't happen", "未進行")}
      </Badge>
    )
  }
  if (isActuallyCompletedSession(apt)) {
    return <StatusBadge status={apt.status} />
  }
  if (
    apt.status === "confirmed" &&
    isAppointmentExpired(apt.date, apt.timeSlot, apt.mentorTimezone, apt.devExpiresAt)
  ) {
    return (
      <Badge variant="outline" className="text-[11px] font-normal border-foreground/40 text-foreground">
        {t("Awaiting confirmation", "待確認結案")}
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="text-[11px] font-normal border-border text-muted-foreground">
      {t(
        "Closed without mentor completion — not in your stats",
        "已結案但未由導師確認完成，不計入已完成數",
      )}
    </Badge>
  )
}

export function BookingIntentBadge({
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
