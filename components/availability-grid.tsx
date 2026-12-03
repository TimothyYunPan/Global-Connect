"use client"

import { useState, useCallback, useEffect, useLayoutEffect, useMemo } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { MentorFocus } from "@/lib/data"
import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  Clock,
  Moon,
  Sunrise,
  Sun,
  Sunset,
} from "lucide-react"
import { toast } from "sonner"
import { runDevMockLogin } from "@/lib/dev-mock-login-client"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useI18n } from "@/lib/i18n"
import { useAppContext } from "@/components/app-providers"
import { cn } from "@/lib/utils"
import {
  BOOKING_DOMAIN_LABELS,
  BOOKING_STAGE_LABELS,
  BOOKING_STAGES_BY_DOMAIN,
  defaultBookingStageForDomain,
  getTemplateLines,
  type BookingDomainId,
  type BookingStageId,
} from "@/lib/booking-stage"
import { credentialLinesForListingFocus, multilineToListItems } from "@/lib/mentor-profile-display"
import { formatInTimeZone } from "date-fns-tz"
import {
  type BookedSlotOccupancy,
  type ScheduleColumn,
  GRID_DAY_NAMES,
  GRID_TIME_SLOTS,
  dateIsoToGridDayName,
  isSlotOccupiedByDate,
  isSlotStartInFuture,
  nextFourteenScheduleColumns,
  slotStartInstantUtc,
  translateWallClockSlotToTimezone,
} from "@/lib/mentor-availability-slot"
import { normalizeAvailabilityFromApi } from "@/lib/mentor-availability-grid"
import { formatIanaTimezoneLabel, getViewerIanaTimezone } from "@/lib/timezone-display"

interface AvailabilityGridProps {
  availability: Record<string, boolean[]>
  mentorTimezone: string
  mentorName: string
  /** Mentor row id (`mentor_profiles.id`); required to persist bookings to the API. */
  mentorProfileId?: string
  /** Which Discover listing this is — sets booking intake templates (`mentor_profiles.mentor_focus`). */
  mentorFocus?: MentorFocus
  /** Optional creds for booking preview (same `mentor_profiles` row as this Discover link). */
  identityStatus?: string | null
  credentialSchools?: string | null
  credentialCompanies?: string | null
  mentorPreferredMeetingPlatform?: "google_meet" | "zoom" | "both" | null
  /** Session fee in USD cents. Null or omitted means the mentor has not set one. */
  sessionPriceCents?: number | null
  /** When true, visiting user owns this mentor profile — booking is disabled. */
  blockSelfBooking?: boolean
  /** When true with `blockSelfBooking`, slots stay disabled but the explanatory banner is hidden (e.g. own public profile). */
  hideSelfBookingBanner?: boolean
  /**
   * When false, mentor paused this listing for new bookings (row kept).
   * Ignored in `mode="edit"`. Defaults to true when omitted.
   */
  listingAcceptsBookings?: boolean
  /** Confirmed bookings for this listing (`date` + `time_slot`); blocks booking and shows on the grid. */
  bookedOccupancy?: BookedSlotOccupancy[]
  /** Called after a mentee successfully books (parent can refetch occupancy). */
  onBookingConfirmed?: () => void
  /** When no bookable slots, mentee may send “open availability” reminder (public profile book mode). */
  availabilityRequestEligible?: boolean
  /** After a successful availability reminder POST (e.g. parent refetches mentor). */
  onAvailabilityRequestSent?: () => void
  mode?: "view" | "book" | "edit"
  /** Edit mode: toggle one calendar column (`yyyy-MM-dd`) + slot index. */
  onToggle?: (calendarDateIso: string, slot: number) => void
}

const DAYS_ZH_MAP: Record<(typeof GRID_DAY_NAMES)[number], string> = {
  Mon: "周一",
  Tue: "周二",
  Wed: "周三",
  Thu: "周四",
  Fri: "周五",
  Sat: "周六",
  Sun: "周日",
}
const TIME_SLOTS = [...GRID_TIME_SLOTS]

const DAYS_PER_WEEK_PAGE = 7

function sectionDividerIcon(slotIndex: number) {
  if (slotIndex === 0) return Moon
  if (slotIndex === 6) return Sunrise
  if (slotIndex === 12) return Sun
  if (slotIndex === 18) return Sunset
  return null
}

function formatUsdFromCents(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100)
}

function shortDateLabel(dateIso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso)
  if (!m) return dateIso
  return `${m[2]}/${m[3]}`
}

/** Human-readable slot moment for meeting-link hint. Omit timezone names for mentee UI. */
function meetingLinkHintWhen(
  dateIso: string,
  slotIndex: number,
  slotWallClockTz: string,
  includeTimezoneLabel: boolean,
  viewerTz: string,
): { en: string; zh: string } {
  const timeLabel = TIME_SLOTS[slotIndex] ?? ""
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso)
  const zhDateTime =
    m != null ? `${Number(m[2])}月${Number(m[3])}日 ${timeLabel}` : `${dateIso} ${timeLabel}`
  const enDateTime =
    m != null ? `${Number(m[2])}/${Number(m[3])}/${m[1]} at ${timeLabel}` : `${dateIso} at ${timeLabel}`
  if (!includeTimezoneLabel) {
    const inst = slotStartInstantUtc(dateIso, slotIndex, slotWallClockTz)
    const en = inst.toLocaleString("en-US", {
      timeZone: viewerTz,
      weekday: "short",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })
    const zh = inst.toLocaleString("zh-TW", {
      timeZone: viewerTz,
      weekday: "short",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })
    return { en, zh }
  }
  const wd = dateIsoToGridDayName(dateIso, slotWallClockTz)
  const tzLabelEn = formatIanaTimezoneLabel(slotWallClockTz, "en")
  const tzLabelZh = formatIanaTimezoneLabel(slotWallClockTz, "zh")
  return {
    en: `${enDateTime} (${wd} · ${tzLabelEn})`,
    zh: `${zhDateTime}（${DAYS_ZH_MAP[wd]} · ${tzLabelZh}）`,
  }
}

function isAcceptableMeetingLink(
  link: string,
  platform: "google_meet" | "zoom" | "both",
): boolean {
  const value = link.trim()
  const isZoom = /^https?:\/\/([a-z0-9-]+\.)?zoom\.us\/.+/i.test(value)
  const isMeet = /^https?:\/\/meet\.google\.com\/.+/i.test(value)
  if (platform === "zoom") return isZoom
  if (platform === "google_meet") return isMeet
  return isZoom || isMeet
}

export function AvailabilityGrid({
  availability,
  mentorTimezone,
  mentorName,
  mentorProfileId,
  mentorFocus = "study",
  identityStatus,
  credentialSchools,
  credentialCompanies,
  mentorPreferredMeetingPlatform = "google_meet",
  sessionPriceCents = null,
  blockSelfBooking = false,
  hideSelfBookingBanner = false,
  listingAcceptsBookings = true,
  bookedOccupancy = [],
  onBookingConfirmed,
  availabilityRequestEligible = false,
  onAvailabilityRequestSent,
  mode = "book",
  onToggle,
}: AvailabilityGridProps) {
  const { t, locale } = useI18n()
  const pathname = usePathname()
  const { authUser, authLoading } = useAppContext()
  const loginHref = `/login?next=${encodeURIComponent(pathname || "/")}`
  const lane: BookingDomainId = mentorFocus === "career" ? "career" : "study"
  const identityLines = multilineToListItems(identityStatus)
  const { schoolLines, companyLines } = credentialLinesForListingFocus(
    mentorFocus,
    credentialSchools,
    credentialCompanies
  )
  const showBookingCredPreview =
    mode === "book" &&
    (identityLines.length > 0 || schoolLines.length > 0 || companyLines.length > 0)
  const viewerIanaTz = getViewerIanaTimezone()
  /** Interprets stored availability rows / booking API (`calendarDate` + slot index). */
  const listingTz = mentorTimezone.trim() !== "" ? mentorTimezone.trim() : viewerIanaTz
  /** Rolling columns + row labels: mentors edit in listing zone; mentees always see device-local wall clock. */
  const columnTz = mode === "edit" ? listingTz : viewerIanaTz
  const scheduleUsesLocalDevice = mode !== "edit"

  const listingTzLabel = formatIanaTimezoneLabel(listingTz, locale)
  const viewerTzLabel = formatIanaTimezoneLabel(viewerIanaTz, locale)

  const bookingBlocked = mode === "book" && blockSelfBooking
  const listingPausedForBook =
    mode === "book" && listingAcceptsBookings === false
  const menteeBookActionsDisabled = bookingBlocked || listingPausedForBook

  /** Null until mount — avoids SSR vs browser clock skew breaking `disabled` / grid columns on hydrate. */
  const [clockMs, setClockMs] = useState<number | null>(null)
  useLayoutEffect(() => {
    setClockMs(Date.now())
    const id = window.setInterval(() => setClockMs(Date.now()), 15_000)
    return () => window.clearInterval(id)
  }, [])

  /** Anchor for rolling 14-day keys + normalization (ticks with clockMs). */
  const gridAnchorNow = useMemo(() => new Date(clockMs ?? Date.now()), [clockMs])

  const scheduleColumns = useMemo(
    () => nextFourteenScheduleColumns(columnTz, gridAnchorNow),
    [columnTz, gridAnchorNow],
  )

  const weekPageCount = Math.max(1, Math.ceil(scheduleColumns.length / DAYS_PER_WEEK_PAGE))
  const [weekPage, setWeekPage] = useState(0)

  useEffect(() => {
    setWeekPage((p) => Math.min(p, weekPageCount - 1))
  }, [weekPageCount])

  const visibleColumns = useMemo(
    () =>
      scheduleColumns.slice(
        weekPage * DAYS_PER_WEEK_PAGE,
        weekPage * DAYS_PER_WEEK_PAGE + DAYS_PER_WEEK_PAGE,
      ),
    [scheduleColumns, weekPage],
  )

  const visibleWeekRangeLabel = useMemo(() => {
    if (!visibleColumns.length) return ""
    if (scheduleUsesLocalDevice) {
      if (clockMs === null) return ""
      const startAnchor = slotStartInstantUtc(visibleColumns[0].dateIso, 12, columnTz)
      const endAnchor = slotStartInstantUtc(
        visibleColumns[visibleColumns.length - 1].dateIso,
        12,
        columnTz,
      )
      return `${formatInTimeZone(startAnchor, viewerIanaTz, "MM/dd")} – ${formatInTimeZone(endAnchor, viewerIanaTz, "MM/dd")}`
    }
    const start = visibleColumns[0].dateIso
    const end = visibleColumns[visibleColumns.length - 1].dateIso
    return `${shortDateLabel(start)} – ${shortDateLabel(end)}`
  }, [visibleColumns, scheduleUsesLocalDevice, columnTz, viewerIanaTz, clockMs])

  const normalizedAvailability = useMemo(
    () => normalizeAvailabilityFromApi(availability, listingTz, gridAnchorNow),
    [availability, listingTz, gridAnchorNow],
  )

  const slotEvalMs = clockMs ?? Date.now()
  const slotEvaluationNow = new Date(slotEvalMs)

  let hasFutureBookableSlot = true
  if (clockMs !== null) {
    hasFutureBookableSlot = false
    const now = slotEvaluationNow
    outer: for (const col of scheduleColumns) {
      for (let slotIndex = 0; slotIndex < TIME_SLOTS.length; slotIndex += 1) {
        const { dateIso: md, slotIndex: ms } =
          mode === "edit"
            ? { dateIso: col.dateIso, slotIndex }
            : translateWallClockSlotToTimezone(col.dateIso, slotIndex, columnTz, listingTz)
        if (!normalizedAvailability[md]?.[ms]) continue
        if (!isSlotStartInFuture(col.dateIso, slotIndex, columnTz, now)) continue
        if (isSlotOccupiedByDate(md, ms, bookedOccupancy)) continue
        hasFutureBookableSlot = true
        break outer
      }
    }
  }

  const [availabilityRequestSubmitting, setAvailabilityRequestSubmitting] = useState(false)
  const [availabilityRequestSentLocal, setAvailabilityRequestSentLocal] = useState(false)

  const [selectedSlot, setSelectedSlot] = useState<{ dateIso: string; slot: number } | null>(null)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [bookingStep, setBookingStep] = useState<"details" | "pay">("details")
  const [loginPromptOpen, setLoginPromptOpen] = useState(false)
  const [devMockLoginLoading, setDevMockLoginLoading] = useState(false)
  const showDevMockLogin = process.env.NODE_ENV === "development"
  const [message, setMessage] = useState("")
  const [bookingStage, setBookingStage] = useState<BookingStageId>(
    () => defaultBookingStageForDomain(lane) as BookingStageId
  )

  useEffect(() => {
    setBookingStage(defaultBookingStageForDomain(lane) as BookingStageId)
  }, [lane])
  const [bookingSuccess, setBookingSuccess] = useState(false)
  const [bookingSubmitting, setBookingSubmitting] = useState(false)
  const [meetingLink, setMeetingLink] = useState("")
  const [meetingLinkWarningOpen, setMeetingLinkWarningOpen] = useState(false)

  const preferredPlatformResolved: "google_meet" | "zoom" | "both" =
    mentorPreferredMeetingPlatform === "zoom"
      ? "zoom"
      : mentorPreferredMeetingPlatform === "both"
        ? "both"
        : "google_meet"

  const fillTemplateOutline = useCallback(() => {
    const label = BOOKING_STAGE_LABELS[bookingStage]
    const title = t(label.en, label.zh)
    const lines = getTemplateLines(lane, bookingStage).map((line) => t(line.en, line.zh))
    const footer = t(
      "Type right after each colon. Remove any row you don’t need.",
      "請在每一行冒號後直接填寫；不需要的整行可刪除。"
    )
    setMessage([`【${title}】`, "", ...lines, "", footer].join("\n"))
  }, [lane, bookingStage, t])

  const handleSlotClick = (col: ScheduleColumn, slotIndex: number) => {
    const now = new Date()
    const mentorCell =
      mode === "edit"
        ? { dateIso: col.dateIso, slotIndex }
        : translateWallClockSlotToTimezone(col.dateIso, slotIndex, columnTz, listingTz)
    const isPast = !isSlotStartInFuture(col.dateIso, slotIndex, columnTz, now)
    if (isPast) {
      if (mode === "book") {
        toast.error(t("Only future times can be booked.", "只能預約未來的時間。"))
      }
      return
    }
    if (isSlotOccupiedByDate(mentorCell.dateIso, mentorCell.slotIndex, bookedOccupancy)) {
      if (mode === "book") {
        toast.error(t("This slot is already booked.", "此時段已被預約。"))
      }
      return
    }
    if (mode === "edit") {
      onToggle?.(col.dateIso, slotIndex)
      return
    }
    if (mode === "book" && (blockSelfBooking || listingAcceptsBookings === false)) return
    if (!normalizedAvailability[mentorCell.dateIso]?.[mentorCell.slotIndex]) return
    if (mode !== "book") return
    if (!authLoading && !authUser) {
      setLoginPromptOpen(true)
      return
    }
    setSelectedSlot({ dateIso: col.dateIso, slot: slotIndex })
    setBookingOpen(true)
    setBookingStep("details")
    setBookingSuccess(false)
    setMessage("")
    setMeetingLink("")
    setMeetingLinkWarningOpen(false)
    setBookingStage(defaultBookingStageForDomain(lane) as BookingStageId)
  }

  const handleDevMockLogin = async () => {
    setDevMockLoginLoading(true)
    try {
      const result = await runDevMockLogin()
      if (!result.ok) {
        toast.error(result.error)
      }
    } finally {
      setDevMockLoginLoading(false)
    }
  }

  const handleDevBook = async () => {
    if (!mentorProfileId) return
    setBookingSubmitting(true)
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mentorProfileId, devMode: true }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(data.error || "Dev booking failed.")
        return
      }
      setBookingSuccess(true)
      onBookingConfirmed?.()
      setTimeout(() => {
        setBookingOpen(false)
        setSelectedSlot(null)
        setBookingSuccess(false)
      }, 2000)
    } finally {
      setBookingSubmitting(false)
    }
  }

  const handleBook = async () => {
    if (!selectedSlot || !message.trim()) return

    if (!mentorProfileId) {
      toast.error(
        t(
          "This mentor cannot be booked from here. Open a profile from Discover.",
          "無法在此預約此導師，請從探索頁開啟導師資料。"
        )
      )
      return
    }

    setBookingSubmitting(true)
    try {
      const bookMapped = translateWallClockSlotToTimezone(
        selectedSlot.dateIso,
        selectedSlot.slot,
        columnTz,
        listingTz,
      )
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mentorProfileId,
          calendarDate: bookMapped.dateIso,
          slotIndex: bookMapped.slotIndex,
          message: message.trim(),
          meetingLink: meetingLink.trim(),
          bookingStage,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        if (res.status === 401) {
          setBookingOpen(false)
          setLoginPromptOpen(true)
          return
        }
        if (res.status === 403) {
          toast.error(
            data.error ||
            t("You cannot book your own mentor profile.", "無法預約自己的導師檔案。")
          )
          return
        }
        if (res.status === 409) {
          toast.error(
            data.error || t("This time slot is already booked.", "此時段已被預約。"),
          )
          return
        }
        if (res.status === 400 && data.error) {
          toast.error(data.error)
          return
        }
        toast.error(data.error || t("Could not send request.", "無法送出請求。"))
        return
      }
      setBookingSuccess(true)
      onBookingConfirmed?.()
      setTimeout(() => {
        setBookingOpen(false)
        setSelectedSlot(null)
        setBookingSuccess(false)
      }, 2000)
    } finally {
      setBookingSubmitting(false)
    }
  }

  const handleRequestAvailabilityReminder = useCallback(async () => {
    if (!mentorProfileId || availabilityRequestSubmitting || availabilityRequestSentLocal) return
    setAvailabilityRequestSubmitting(true)
    try {
      const message = t(
        `Hi ${mentorName}, when you have a chance, would you be open to sharing any available times this week or next week? Thank you so much!`,
        `嗨 ${mentorName}，若您方便的話，想禮貌詢問是否可以開放這週或下週可預約時段？非常感謝您！`,
      )
      const res = await fetch("/api/mentor-availability-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mentorProfileId, message }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        if (res.status === 401) {
          setLoginPromptOpen(true)
          return
        }
        if (res.status === 429) {
          toast.error(
            t(
              "You already sent a recent reminder to this mentor.",
              "你最近已經提醒過這位 mentor 了，先等等對方回覆喔。",
            ),
          )
          return
        }
        if (res.status === 409) {
          toast.error(
            t(
              "This mentor already has open slots now.",
              "這位 mentor 目前已經開放可預約時段囉。",
            ),
          )
          onAvailabilityRequestSent?.()
          return
        }
        toast.error(
          data.error || t("Failed to send request.", "送出提醒失敗，請稍後再試。"),
        )
        return
      }
      setAvailabilityRequestSentLocal(true)
      toast.success(
        t(
          "Request sent. Your mentor will receive a polite reminder.",
          "已送出提醒，mentor 會收到你禮貌的開時段請求。",
        ),
      )
      onAvailabilityRequestSent?.()
    } catch {
      toast.error(t("Failed to send request.", "送出提醒失敗，請稍後再試。"))
    } finally {
      setAvailabilityRequestSubmitting(false)
    }
  }, [
    mentorProfileId,
    mentorName,
    availabilityRequestSubmitting,
    availabilityRequestSentLocal,
    t,
    onAvailabilityRequestSent,
  ])

  const hideBookSchedule =
    mode === "book" &&
    !bookingBlocked &&
    !listingPausedForBook &&
    !hasFutureBookableSlot
  const showScheduleTable =
    mode === "edit" || bookingBlocked || listingPausedForBook || hasFutureBookableSlot
  /** Mentee schedule waits for mount so device TZ + “past” match the browser. */
  const viewerLocalGridReady = mode === "edit" || clockMs !== null

  return (
    <div>
      {bookingBlocked && !hideSelfBookingBanner && (
        <p className="mb-4 rounded-sm border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
          {t(
            "You can’t book a session with your own mentor profile.",
            "您無法向自己的導師檔案發起預約。"
          )}
        </p>
      )}
      {listingPausedForBook && (
        <p className="mb-4 rounded-sm border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
          {t(
            "This mentor has paused new bookings for this listing. Your existing sessions are unchanged.",
            "此導師暫停此類型的新預約；既有會話不受影響。",
          )}
        </p>
      )}
      {mode === "book" && !bookingBlocked && !listingPausedForBook && (
        typeof sessionPriceCents === "number" ? (
          <div className="mb-3 flex items-baseline justify-between gap-3 rounded-md border border-border px-3 py-2.5">
            <span className="text-sm text-muted-foreground">{t("Session rate", "會談收費")}</span>
            <span className="text-base font-medium text-foreground">{formatUsdFromCents(sessionPriceCents)}</span>
          </div>
        ) : (
          <p className="mb-3 text-sm text-muted-foreground">
            {t("Session rate not set yet", "尚未設定會談收費")}
          </p>
        )
      )}
      {showScheduleTable && (
        <div className="mb-4 space-y-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5" />
            <span>
              {mode === "edit"
                ? t(
                  `Next 14 days · rows are 00:00–23:00 in your listing timezone (${listingTzLabel}). Colored cells are open; use Previous / Next for weeks.`,
                  `未來兩週 · 橫列為你上架設定的時區（${listingTzLabel}）之 00:00–23:00；有顏色為開放時段。請用上一週／下一週切換。`,
                )
                : t(
                  `Next 14 days · rows are 00:00–23:00 in your device timezone (${viewerTzLabel}). Colored cells are bookable; use Previous / Next for weeks.`,
                  `未來兩週 · 橫列為你裝置時區的 00:00–23:00（${viewerTzLabel}）；有顏色為可預約時段。請用上一週／下一週切換。`,
                )}
            </span>
          </div>
          <p className="pl-6 text-[11px] opacity-90">
            {t(
              "Only upcoming slots within this window can be booked.",
              "僅開放預約此範圍內尚未過去的時段。",
            )}
          </p>
          {mode === "book" ? (
            <p className="pl-6 text-[11px] font-medium text-foreground/85 leading-snug">
              {t(
                "Pick the highlighted cell for the local day and hour on your device, then paste a meeting link for that same moment.",
                "請點選你裝置當地日曆與小時的格子，並提供同一個時間點的會議連結。",
              )}
            </p>
          ) : null}
        </div>
      )}

      {hideBookSchedule && (
        <div className="mb-4">
          {availabilityRequestEligible && mentorProfileId ? (
            <div className="rounded-md bg-secondary/40 px-4 py-4">
              <p className="text-sm text-foreground">
                {t(
                  "This mentor currently has no open bookable slots in the next two weeks.",
                  "這位導師在未來兩週內暫無可預約時段。",
                )}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t(
                  "You can send a polite reminder and ask whether they might open times this week or next week.",
                  "你可以禮貌提醒對方，詢問是否方便開放這週或下週可預約時段。",
                )}
              </p>
              <Button
                type="button"
                className="mt-3 gap-1.5"
                variant="outline"
                disabled={
                  availabilityRequestSubmitting || availabilityRequestSentLocal
                }
                onClick={() => void handleRequestAvailabilityReminder()}
              >
                <BellRing className="h-3.5 w-3.5" />
                {availabilityRequestSentLocal
                  ? t("Reminder sent", "已送出提醒")
                  : availabilityRequestSubmitting
                    ? t("Sending...", "送出中…")
                    : t(
                      "Kindly ask for this- or next-week availability",
                      "禮貌詢問這週或下週可預約時段",
                    )}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t(
                "No bookable slots in the next two weeks.",
                "未來兩週內暫無可預約時段。",
              )}
            </p>
          )}
        </div>
      )}

      {showScheduleTable && !viewerLocalGridReady && scheduleUsesLocalDevice ? (
        <p className="mb-4 text-xs text-muted-foreground">
          {t("Loading schedule…", "載入時段…")}
        </p>
      ) : null}

      {showScheduleTable && viewerLocalGridReady && (
        <>
          {/* Week pager + matrix + legend — no outer card frame */}
          <div
            className="space-y-0"
            data-book-ui="device-wall-clock"
            data-grid-mode={mode}
            data-viewer-tz={viewerIanaTz}
            data-listing-tz={listingTz}
            data-column-tz={columnTz}
          >
            <div className="mb-3 flex items-center justify-between gap-3 px-0.5 py-1 sm:px-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 shrink-0 gap-1 px-3"
                disabled={weekPage <= 0}
                onClick={() => setWeekPage((p) => Math.max(0, p - 1))}
                aria-label={t("Previous week", "上一週")}
              >
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{t("Prev", "上一週")}</span>
              </Button>
              <p className="min-w-0 flex-1 px-1 text-center text-xs leading-snug text-muted-foreground">
                <span className="font-medium text-foreground">
                  {t(`Week ${weekPage + 1} of ${weekPageCount}`, `第 ${weekPage + 1}／${weekPageCount} 週`)}
                </span>
                {visibleWeekRangeLabel ? (
                  <>
                    {" "}
                    <span className="tabular-nums text-muted-foreground">
                      · {visibleWeekRangeLabel}
                    </span>
                  </>
                ) : null}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 shrink-0 gap-1 px-3"
                disabled={weekPage >= weekPageCount - 1}
                onClick={() => setWeekPage((p) => Math.min(weekPageCount - 1, p + 1))}
                aria-label={t("Next week", "下一週")}
              >
                <span className="hidden sm:inline">{t("Next", "下一週")}</span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Button>
            </div>

            {/* Grid — 1px gap lines read as a calendar matrix */}
            <div className="rounded-md bg-muted/20">
              <div className="overflow-x-auto">
                <div className="min-w-[min(100%,560px)] p-2 sm:p-2.5">
                  {/* Header row */}
                  <div
                    className="mb-px grid gap-px rounded-t-md bg-border/55 p-px shadow-sm"
                    style={{
                      gridTemplateColumns: `56px repeat(${visibleColumns.length}, minmax(40px, 1fr))`,
                    }}
                  >
                    <div className="min-h-10 bg-muted/40" aria-hidden />
                    {visibleColumns.map((col) => {
                      const anchor = slotStartInstantUtc(col.dateIso, 12, columnTz)
                      const dateLine = scheduleUsesLocalDevice
                        ? formatInTimeZone(anchor, viewerIanaTz, "MM/dd")
                        : shortDateLabel(col.dateIso)
                      const dowLabel = scheduleUsesLocalDevice
                        ? anchor.toLocaleString(locale === "zh" ? "zh-TW" : "en-US", {
                          weekday: "short",
                          timeZone: viewerIanaTz,
                        })
                        : t(col.weekdayKey, DAYS_ZH_MAP[col.weekdayKey])
                      return (
                        <div
                          key={col.dateIso}
                          className="flex min-h-10 flex-col items-center justify-center gap-0.5 bg-background px-0.5 py-1 text-center"
                        >
                          <span className="text-[11px] font-semibold tabular-nums text-foreground leading-tight">
                            {dateLine}
                          </span>
                          <span className="text-[10px] font-medium text-muted-foreground leading-tight">
                            {dowLabel}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  {/* Time rows */}
                  {TIME_SLOTS.flatMap((time, rowIdx) => {
                    const rowLabel = time
                    const sectionLabel =
                      rowIdx === 0 ? t("Night", "深夜")
                        : rowIdx === 6 ? t("Morning", "早上")
                          : rowIdx === 12 ? t("Afternoon", "下午")
                            : rowIdx === 18 ? t("Evening", "晚上")
                              : null
                    const SectionIcon = sectionDividerIcon(rowIdx)
                    const rows = []
                    if (sectionLabel && SectionIcon) {
                      rows.push(
                        <div
                          key={`section-${rowIdx}`}
                          className="my-2 flex items-center gap-2 border-y border-border/60 bg-muted/35 px-2 py-1.5"
                        >
                          <SectionIcon className="h-3.5 w-3.5 shrink-0 text-foreground/70" aria-hidden />
                          <span className="text-[10px] font-semibold tracking-wide text-foreground">
                            {sectionLabel}
                          </span>
                        </div>,
                      )
                    }
                    rows.push(
                      <div
                        key={time}
                        className="mb-px grid gap-px bg-border/55 p-px"
                        style={{
                          gridTemplateColumns: `56px repeat(${visibleColumns.length}, minmax(40px, 1fr))`,
                        }}
                      >
                        <div className="flex min-h-8 items-center justify-end bg-muted/30 pr-1.5 text-[11px] tabular-nums text-muted-foreground">
                          {rowLabel}
                        </div>
                        {visibleColumns.map((col) => {
                          const slotIndex = rowIdx
                          const mentorCell =
                            mode === "edit"
                              ? { dateIso: col.dateIso, slotIndex }
                              : translateWallClockSlotToTimezone(
                                col.dateIso,
                                slotIndex,
                                columnTz,
                                listingTz,
                              )
                          const isPast = !isSlotStartInFuture(
                            col.dateIso,
                            slotIndex,
                            columnTz,
                            slotEvaluationNow,
                          )
                          const isAvailable =
                            normalizedAvailability[mentorCell.dateIso]?.[mentorCell.slotIndex] ??
                            false
                          const isBooked = isSlotOccupiedByDate(
                            mentorCell.dateIso,
                            mentorCell.slotIndex,
                            bookedOccupancy,
                          )
                          const isSelected =
                            mode === "book" &&
                            selectedSlot?.dateIso === col.dateIso &&
                            selectedSlot?.slot === slotIndex

                          const editDisabled = isBooked || isPast
                          const bookDisabled =
                            menteeBookActionsDisabled || !isAvailable || isBooked || isPast
                          const disabled =
                            mode === "edit"
                              ? editDisabled
                              : mode === "book"
                                ? bookDisabled
                                : true

                          const bookTitle =
                            mode === "book"
                              ? formatInTimeZone(
                                slotStartInstantUtc(col.dateIso, slotIndex, columnTz),
                                viewerIanaTz,
                                "yyyy-MM-dd HH:mm",
                              )
                              : undefined

                          return (
                            <button
                              key={`${col.dateIso}-${slotIndex}`}
                              type="button"
                              title={bookTitle}
                              onClick={() => handleSlotClick(col, slotIndex)}
                              disabled={disabled}
                              className={cn(
                                "min-h-8 w-full rounded-none border-0 text-[10px] font-medium transition-colors focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]",
                                isBooked
                                  ? "border border-dashed border-foreground/30 bg-foreground/12 text-foreground cursor-not-allowed"
                                  : isPast
                                    ? "bg-muted/50 text-muted-foreground/45 cursor-not-allowed line-through decoration-muted-foreground/40"
                                    : mode === "book" && menteeBookActionsDisabled
                                      ? isAvailable
                                        ? "bg-muted text-muted-foreground/50 cursor-not-allowed"
                                        : "bg-background text-muted-foreground/25 cursor-not-allowed"
                                      : mode === "edit"
                                        ? isAvailable
                                          ? "bg-foreground/[0.18] text-foreground hover:bg-foreground/[0.24]"
                                          : "bg-background text-muted-foreground/35 hover:bg-muted/40"
                                        : isAvailable
                                          ? isSelected
                                            ? "bg-foreground text-background ring-1 ring-inset ring-foreground/20"
                                            : "bg-foreground/14 text-foreground/90 hover:bg-foreground/22 cursor-pointer"
                                          : "bg-background text-muted-foreground/25 cursor-default",
                              )}
                            >
                              {isBooked
                                ? t("Booked", "已約")
                                : isPast
                                  ? "—"
                                  : mode === "book"
                                    ? isSelected
                                      ? t("Pick", "選")
                                      : ""
                                    : ""}
                            </button>
                          )
                        })}
                      </div>,
                    )
                    return rows
                  })}
                </div>
              </div>
            </div>

            {/* Legend */}
            {(mode !== "edit" || bookedOccupancy.length > 0) && (
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 px-0.5 py-2 text-[11px] text-muted-foreground sm:px-1">
                {mode !== "edit" && (
                  <>
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-sm bg-foreground/14" />
                      {t("Available", "可預約")}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-sm bg-background border border-border" />
                      {t("Unavailable", "不可用")}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-sm bg-muted/40 line-through decoration-muted-foreground/50" />
                      {t("Past (not bookable)", "已過（無法預約）")}
                    </div>
                  </>
                )}
                {bookedOccupancy.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <div className="h-2.5 w-2.5 rounded-sm border border-dashed border-foreground/30 bg-foreground/15" />
                    {t("Booked", "已預約")}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Dev: instant 1-min test booking */}
      {process.env.NODE_ENV === "development" && mode === "book" && mentorProfileId && (
        <div className="mt-4 flex items-center gap-2 rounded-sm border border-dashed border-border px-3 py-2">
          <span className="text-[10px] font-mono text-muted-foreground">DEV</span>
          <button
            type="button"
            disabled={bookingSubmitting || menteeBookActionsDisabled}
            onClick={() => void handleDevBook()}
            className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors disabled:opacity-50"
          >
            Book 1-min test session (expires ~1 min)
          </button>
        </div>
      )}

      {/* Booking Dialog */}
      <Dialog
        open={bookingOpen}
        onOpenChange={(open) => {
          setBookingOpen(open)
          if (!open) setBookingStep("details")
        }}
      >
        <DialogContent className="sm:max-w-lg border-border max-h-[90vh] overflow-y-auto">
          {bookingSuccess ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-border">
                <svg className="h-5 w-5 text-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="text-sm font-medium text-foreground">{t("Booking confirmed", "預約已完成")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  `Your session with ${mentorName} is booked. You’ll see it in your dashboard.`,
                  `您與 ${mentorName} 的會談已成功預約，可在控制台查看。`,
                )}
              </p>
            </div>
          ) : bookingStep === "pay" ? (
            <>
              <DialogHeader className="gap-3">
                <DialogTitle className="text-base font-medium">{t("Payment", "付款")}</DialogTitle>
                <DialogDescription className="text-left text-sm leading-relaxed">
                  {t(
                    "The request is sent only after you pay. No card is charged yet.",
                    "按下付款後，這筆預約才會送出。目前不會真的扣款。",
                  )}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <dl className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 border-t border-border pt-3 text-sm leading-5">
                  <dt className="text-muted-foreground">{t("With", "對象")}</dt>
                  <dd className="font-medium text-foreground">{mentorName}</dd>
                  <dt className="text-muted-foreground">{t("When", "時間")}</dt>
                  <dd className="text-foreground">
                    {selectedSlot
                      ? (() => {
                          const inst = slotStartInstantUtc(selectedSlot.dateIso, selectedSlot.slot, columnTz)
                          const en = inst.toLocaleString("en-US", {
                            timeZone: viewerIanaTz,
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })
                          const zh = inst.toLocaleString("zh-TW", {
                            timeZone: viewerIanaTz,
                            weekday: "short",
                            month: "numeric",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })
                          return t(en, zh)
                        })()
                      : "—"}
                  </dd>
                  <dt className="text-muted-foreground">{t("Rate", "收費")}</dt>
                  <dd className="text-foreground">
                    {typeof sessionPriceCents === "number"
                      ? formatUsdFromCents(sessionPriceCents)
                      : t("Not set", "尚未設定")}
                  </dd>
                </dl>
                <div className="rounded-md border border-border px-4 py-4">
                  <p className="text-xs text-muted-foreground">{t("Amount due", "應付金額")}</p>
                  <p className="mt-1 text-2xl font-medium tracking-tight text-foreground">
                    {typeof sessionPriceCents === "number" ? formatUsdFromCents(sessionPriceCents) : "—"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="border-border"
                    disabled={bookingSubmitting}
                    onClick={() => setBookingStep("details")}
                  >
                    {t("Back", "返回")}
                  </Button>
                  <Button
                    type="button"
                    className="flex-1"
                    disabled={bookingSubmitting}
                    onClick={() => {
                      if (!isAcceptableMeetingLink(meetingLink, preferredPlatformResolved)) {
                        setMeetingLinkWarningOpen(true)
                        return
                      }
                      void handleBook()
                    }}
                  >
                    {bookingSubmitting
                      ? t("Paying...", "付款中…")
                      : typeof sessionPriceCents === "number"
                        ? t(`Pay ${formatUsdFromCents(sessionPriceCents)}`, `付款 ${formatUsdFromCents(sessionPriceCents)}`)
                        : t("Confirm request", "確認預約")}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <DialogHeader className="gap-3">
                <DialogTitle className="text-base font-medium">{t("Request Booking", "請求預約")}</DialogTitle>
                {selectedSlot &&
                  (() => {
                    const inst = slotStartInstantUtc(
                      selectedSlot.dateIso,
                      selectedSlot.slot,
                      columnTz,
                    )
                    const dateOpts: Intl.DateTimeFormatOptions = {
                      timeZone: viewerIanaTz,
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    }
                    const timeOpts: Intl.DateTimeFormatOptions = {
                      timeZone: viewerIanaTz,
                      hour: "numeric",
                      minute: "2-digit",
                    }
                    const enDate = inst.toLocaleDateString("en-US", dateOpts)
                    const enTime = inst.toLocaleTimeString("en-US", timeOpts)
                    const zhDate = inst.toLocaleDateString("zh-TW", dateOpts)
                    const zhTime = inst.toLocaleTimeString("zh-TW", timeOpts)
                    const listing = t(
                      BOOKING_DOMAIN_LABELS[lane].en,
                      BOOKING_DOMAIN_LABELS[lane].zh,
                    )
                    return (
                      <>
                        <DialogDescription className="sr-only">
                          {t(
                            `With ${mentorName} on ${enDate} at ${enTime}, your local time. Listing: ${BOOKING_DOMAIN_LABELS[lane].en}.`,
                            `與 ${mentorName} 預約：${zhDate} ${zhTime}，你的裝置時間。公開檔：${BOOKING_DOMAIN_LABELS[lane].zh}。`,
                          )}
                        </DialogDescription>
                        <dl className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 border-t border-border pt-3 text-sm leading-5">
                          <dt className="text-muted-foreground">{t("With", "對象")}</dt>
                          <dd className="font-medium text-foreground">{mentorName}</dd>
                          <dt className="text-muted-foreground">{t("When", "時間")}</dt>
                          <dd className="text-foreground">
                            {t(`${enDate} · ${enTime}`, `${zhDate} · ${zhTime}`)}
                            <span className="text-muted-foreground">
                              {" "}
                              · {t("your local time", "你的裝置時間")}
                            </span>
                          </dd>
                          <dt className="text-muted-foreground">{t("Listing", "公開檔")}</dt>
                          <dd className="text-foreground">{listing}</dd>
                        </dl>
                      </>
                    )
                  })()}
              </DialogHeader>
              <div className="space-y-4">

                {showBookingCredPreview && (
                  <div className="space-y-2.5 rounded-md bg-muted/25 px-3 py-2.5">
                    <p className="text-[11px] font-medium text-foreground">
                      {t("Mentor background (this listing only)", "導師背景（本公開檔）")}
                    </p>
                    {identityLines.length > 0 && (
                      <div>
                        <p className="text-[10px] font-medium text-muted-foreground">
                          {t("Citizenship & visa context", "身分／公民與簽證")}
                        </p>
                        <ul className="mt-1 ml-3 list-disc space-y-0.5 text-[10px] text-foreground marker:text-muted-foreground">
                          {identityLines.map((line, i) => (
                            <li key={`book-id-${i}`}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {schoolLines.length > 0 && (
                      <div>
                        <p className="text-[10px] font-medium text-muted-foreground">
                          {t("School admits & programs (study)", "學校錄取與選項（升學）")}
                        </p>
                        <ul className="mt-1 ml-3 list-disc space-y-0.5 text-[10px] text-foreground marker:text-muted-foreground">
                          {schoolLines.map((line, i) => (
                            <li key={`book-sch-${i}`}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {companyLines.length > 0 && (
                      <div>
                        <p className="text-[10px] font-medium text-muted-foreground">
                          {t("Company offers & roles (career)", "公司錄取與職缺（求職）")}
                        </p>
                        <ul className="mt-1 ml-3 list-disc space-y-0.5 text-[10px] text-foreground marker:text-muted-foreground">
                          {companyLines.map((line, i) => (
                            <li key={`book-co-${i}`}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label className="text-sm">{t("Your current stage", "你目前的階段")}</Label>
                  <Select
                    value={bookingStage}
                    onValueChange={(v) => setBookingStage(v as BookingStageId)}
                  >
                    <SelectTrigger className="border-border w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BOOKING_STAGES_BY_DOMAIN[lane].map((id) => {
                        const sid = id as BookingStageId
                        const L = BOOKING_STAGE_LABELS[sid]
                        return (
                          <SelectItem key={`${lane}-${id}`} value={id}>
                            {t(L.en, L.zh)}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {t(
                      "Choosing a stage shows a suggested checklist so your mentor gets the right context. You can still write freely below.",
                      "選擇階段後會顯示建議填寫項目，減少與導師的資訊差；下方仍可自由撰寫。"
                    )}
                  </p>
                </div>

                <div className="rounded-md bg-secondary/40 px-3 py-2.5">
                  <p className="text-[11px] font-medium text-foreground mb-1.5">
                    {t("Fill-in fields (type after the colon)", "填空項目（於冒號後填寫）")}
                  </p>
                  <ul className="space-y-1.5 text-[11px] text-muted-foreground leading-snug">
                    {getTemplateLines(lane, bookingStage).map((line, i) => (
                      <li key={i} className="text-[10px] sm:text-[11px] break-words">
                        {t(line.en, line.zh)}
                      </li>
                    ))}
                  </ul>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 w-full border-border text-xs h-8"
                    onClick={fillTemplateOutline}
                  >
                    {t("Insert outline into message", "將大綱插入留言")}
                  </Button>
                </div>

                <div>
                  <Label className="text-sm">
                    {t(
                      preferredPlatformResolved === "both"
                        ? "Google Meet or Zoom link"
                        : preferredPlatformResolved === "zoom"
                          ? "Zoom link"
                          : "Google Meet link",
                      preferredPlatformResolved === "both"
                        ? "Google Meet 或 Zoom 連結"
                        : preferredPlatformResolved === "zoom"
                          ? "Zoom 連結"
                          : "Google Meet 連結",
                    )}
                  </Label>
                  <Input
                    className="mt-1.5 border-border text-sm"
                    placeholder={
                      preferredPlatformResolved === "both"
                        ? "https://meet.google.com/... OR https://zoom.us/j/..."
                        : preferredPlatformResolved === "zoom"
                          ? "https://zoom.us/j/..."
                          : "https://meet.google.com/..."
                    }
                    value={meetingLink}
                    onChange={(e) => setMeetingLink(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {selectedSlot
                      ? (() => {
                        const when = meetingLinkHintWhen(
                          selectedSlot.dateIso,
                          selectedSlot.slot,
                          columnTz,
                          false,
                          viewerIanaTz,
                        )
                        if (preferredPlatformResolved === "both") {
                          return t(
                            `This mentor accepts Google Meet or Zoom. Paste one valid link for the session time you selected — same window as ${when.en}.`,
                            `這位導師接受 Google Meet 或 Zoom；請貼上與「${when.zh}」同一時段的有效連結（與你選的裝置當地時間一致）。`,
                          )
                        }
                        const plat =
                          preferredPlatformResolved === "zoom" ? "Zoom" : "Google Meet"
                        return t(
                          `This mentor prefers ${plat}. Please share that platform link for this session: ${when.en}.`,
                          `這位 mentor 偏好使用 ${plat}，請提供 ${when.zh} 的會議連結。`,
                        )
                      })()
                      : preferredPlatformResolved === "both"
                        ? t(
                          "This mentor accepts Google Meet or Zoom. Share one valid link for the slot you book (your device time above).",
                          "這位導師接受 Google Meet 或 Zoom；請提供與你選的裝置當地時段一致的有效連結。",
                        )
                        : (() => {
                          const plat =
                            preferredPlatformResolved === "zoom" ? "Zoom" : "Google Meet"
                          return t(
                            `This mentor prefers ${plat}. Please share that platform link for this time slot.`,
                            `這位 mentor 偏好使用 ${plat}，請提供該平台在此時段的會議連結。`,
                          )
                        })()}
                  </p>
                </div>
                <div>
                  <Label className="text-sm">{t("Message", "留言")}</Label>
                  <Textarea
                    className="mt-1.5 border-border text-sm min-h-[120px]"
                    placeholder={t(
                      "Introduce yourself and what you'd like to discuss...",
                      "介绍你自己和你想讨论的话题..."
                    )}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t(
                      "Tip: For resumes or portfolios, paste a cloud link (Google Drive, Notion, etc.).",
                      "提示：履歷或作品集可貼上雲端連結（Google Drive、Notion 等）。"
                    )}
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    if (!isAcceptableMeetingLink(meetingLink, preferredPlatformResolved)) {
                      setMeetingLinkWarningOpen(true)
                      return
                    }
                    setBookingStep("pay")
                  }}
                  disabled={!message.trim() || bookingSubmitting}
                  className="w-full"
                >
                  {typeof sessionPriceCents === "number"
                    ? t(
                        `Continue to payment · ${formatUsdFromCents(sessionPriceCents)}`,
                        `前往付款 · ${formatUsdFromCents(sessionPriceCents)}`,
                      )
                    : t("Continue to payment", "前往付款")}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={meetingLinkWarningOpen} onOpenChange={setMeetingLinkWarningOpen}>
        <AlertDialogContent className="border-border sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(
                preferredPlatformResolved === "both"
                  ? "Add a meeting link"
                  : preferredPlatformResolved === "zoom"
                    ? "Add a Zoom link"
                    : "Add a Google Meet link",
                preferredPlatformResolved === "both"
                  ? "請先填會議連結"
                  : preferredPlatformResolved === "zoom"
                    ? "請先填 Zoom 連結"
                    : "請先填 Google Meet 連結",
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                preferredPlatformResolved === "both"
                  ? "Add a Google Meet or Zoom link before you pay."
                  : preferredPlatformResolved === "zoom"
                    ? "Add a Zoom link before you pay."
                    : "Add a Google Meet link before you pay.",
                preferredPlatformResolved === "both"
                  ? "付款前請先貼上 Google Meet 或 Zoom 連結。"
                  : preferredPlatformResolved === "zoom"
                    ? "付款前請先貼上 Zoom 連結。"
                    : "付款前請先貼上 Google Meet 連結。",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => {
                setMeetingLinkWarningOpen(false)
                setBookingStep("details")
              }}
            >
              {t("OK", "知道了")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={loginPromptOpen} onOpenChange={setLoginPromptOpen}>
        <DialogContent className="border-border sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>{t("Sign in to book", "登入後即可預約")}</DialogTitle>
            <DialogDescription className="text-left leading-relaxed">
              {t(
                "You need an account to request a session with this mentor. Sign in or create one to continue.",
                "預約導師會談需要先登入帳號。請登入或註冊後繼續。",
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
            {showDevMockLogin && (
              <Button
                type="button"
                variant="secondary"
                disabled={devMockLoginLoading}
                onClick={handleDevMockLogin}
              >
                {devMockLoginLoading
                  ? t("Signing in…", "登入中…")
                  : t("Dev: Mock sign in (local)", "開發：Mock 登入（本機）")}
              </Button>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setLoginPromptOpen(false)}>
                {t("Not now", "稍後")}
              </Button>
              <Button type="button" asChild>
                <Link href={loginHref}>{t("Go to Login", "前往登入")}</Link>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
