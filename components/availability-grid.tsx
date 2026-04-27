"use client"

import { useState, useCallback, useEffect, useMemo } from "react"
import type { MentorFocus } from "@/lib/data"
import { Clock } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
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
import {
  type BookedSlotOccupancy,
  type ScheduleColumn,
  GRID_DAY_NAMES,
  GRID_TIME_SLOTS,
  dateIsoToGridDayName,
  isSlotOccupiedByDate,
  isSlotStartInFuture,
  nextFourteenScheduleColumns,
} from "@/lib/mentor-availability-slot"
import { normalizeAvailabilityFromApi } from "@/lib/mentor-availability-grid"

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
  mentorPreferredMeetingPlatform?: "google_meet" | "zoom" | null
  /** When true, visiting user owns this mentor profile — booking is disabled. */
  blockSelfBooking?: boolean
  /** When true with `blockSelfBooking`, slots stay disabled but the explanatory banner is hidden (e.g. own public profile). */
  hideSelfBookingBanner?: boolean
  /** Confirmed bookings for this listing (`date` + `time_slot`); blocks booking and shows on the grid. */
  bookedOccupancy?: BookedSlotOccupancy[]
  /** Called after a mentee successfully books (parent can refetch occupancy). */
  onBookingConfirmed?: () => void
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

function shortDateLabel(dateIso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso)
  if (!m) return dateIso
  return `${m[2]}/${m[3]}`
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
  blockSelfBooking = false,
  hideSelfBookingBanner = false,
  bookedOccupancy = [],
  onBookingConfirmed,
  mode = "book",
  onToggle,
}: AvailabilityGridProps) {
  const { t } = useI18n()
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
  const tzResolved = mentorTimezone.trim() !== "" ? mentorTimezone.trim() : "UTC"

  const [scheduleNow, setScheduleNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setScheduleNow(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const scheduleColumns = useMemo(
    () => nextFourteenScheduleColumns(tzResolved, new Date(scheduleNow)),
    [tzResolved, scheduleNow],
  )

  const normalizedAvailability = useMemo(
    () => normalizeAvailabilityFromApi(availability, tzResolved, new Date(scheduleNow)),
    [availability, tzResolved, scheduleNow],
  )

  const [selectedSlot, setSelectedSlot] = useState<{ dateIso: string; slot: number } | null>(null)
  const [bookingOpen, setBookingOpen] = useState(false)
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

  const preferredPlatform = mentorPreferredMeetingPlatform === "zoom" ? "zoom" : "google_meet"
  const platformLabel = preferredPlatform === "zoom" ? "Zoom" : "Google Meet"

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
    const isPast = !isSlotStartInFuture(col.dateIso, slotIndex, tzResolved, now)
    if (isPast) {
      if (mode === "book") {
        toast.error(t("Only future times can be booked.", "只能預約未來的時間。"))
      }
      return
    }
    if (isSlotOccupiedByDate(col.dateIso, slotIndex, bookedOccupancy)) {
      if (mode === "book") {
        toast.error(t("This slot is already booked.", "此時段已被預約。"))
      }
      return
    }
    if (mode === "edit") {
      onToggle?.(col.dateIso, slotIndex)
      return
    }
    if (mode === "book" && blockSelfBooking) return
    if (!normalizedAvailability[col.dateIso]?.[slotIndex]) return
    if (mode !== "book") return
    setSelectedSlot({ dateIso: col.dateIso, slot: slotIndex })
    setBookingOpen(true)
    setBookingSuccess(false)
    setMessage("")
    setMeetingLink("")
    setBookingStage(defaultBookingStageForDomain(lane) as BookingStageId)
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
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mentorProfileId,
          calendarDate: selectedSlot.dateIso,
          slotIndex: selectedSlot.slot,
          message: message.trim(),
          meetingLink: meetingLink.trim(),
          bookingStage,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        if (res.status === 401) {
          toast.error(
            t("Please sign in to book a session.", "請先登入以預約會話。")
          )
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

  const bookingBlocked = mode === "book" && blockSelfBooking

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
      {mode !== "edit" && (
        <div className="mb-4 space-y-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5" />
            <span>
              {t(
                `Next 14 days · times in ${mentorTimezone || "UTC"}`,
                `未來兩週 · 時間以 ${mentorTimezone || "UTC"} 顯示`,
              )}
            </span>
          </div>
          <p className="pl-6 text-[11px] opacity-90">
            {t(
              "Only upcoming slots within this window can be booked.",
              "僅開放預約此範圍內尚未過去的時段。",
            )}
          </p>
        </div>
      )}

      {/* Grid */}
      <div className="overflow-x-auto">
        <div className={`min-w-[840px]`}>
          {/* Header row */}
          <div
            className="mb-2 gap-1"
            style={{
              display: "grid",
              gridTemplateColumns: `48px repeat(${scheduleColumns.length}, minmax(48px, 1fr))`,
            }}
          >
            <div />
            {scheduleColumns.map((col) => (
              <div key={col.dateIso} className="flex flex-col items-center gap-0.5 text-center">
                <span className="text-[11px] font-semibold tabular-nums text-foreground leading-tight">
                  {shortDateLabel(col.dateIso)}
                </span>
                <span className="text-[10px] font-medium text-muted-foreground leading-tight">
                  {t(col.weekdayKey, DAYS_ZH_MAP[col.weekdayKey])}
                </span>
              </div>
            ))}
          </div>

          {/* Time rows */}
          {TIME_SLOTS.flatMap((time, slotIndex) => {
            const sectionLabel =
              slotIndex === 0 ? t("Night", "深夜")
              : slotIndex === 6 ? t("Morning", "早上")
              : slotIndex === 12 ? t("Afternoon", "下午")
              : slotIndex === 18 ? t("Evening", "晚上")
              : null
            const rows = []
            if (sectionLabel) {
              rows.push(
                <div
                  key={`section-${slotIndex}`}
                  className="mt-3 mb-1 pl-1 text-[10px] font-semibold text-muted-foreground tracking-wide"
                >
                  {sectionLabel}
                </div>
              )
            }
            rows.push(
            <div
              key={time}
              className="mb-1 gap-1"
              style={{
                display: "grid",
                gridTemplateColumns: `48px repeat(${scheduleColumns.length}, minmax(48px, 1fr))`,
              }}
            >
              <div className="flex items-center text-[11px] text-muted-foreground">{time}</div>
              {scheduleColumns.map((col) => {
                const now = new Date()
                const isPast = !isSlotStartInFuture(col.dateIso, slotIndex, tzResolved, now)
                const isAvailable = normalizedAvailability[col.dateIso]?.[slotIndex] ?? false
                const isBooked = isSlotOccupiedByDate(col.dateIso, slotIndex, bookedOccupancy)
                const isSelected =
                  selectedSlot?.dateIso === col.dateIso && selectedSlot?.slot === slotIndex
                const bookDisabled =
                  bookingBlocked || !isAvailable || isBooked || isPast
                const editDisabled = isBooked || isPast
                return (
                  <button
                    key={`${col.dateIso}-${slotIndex}`}
                    type="button"
                    onClick={() => handleSlotClick(col, slotIndex)}
                    disabled={
                      mode === "book" ? bookDisabled : mode === "edit" ? editDisabled : false
                    }
                    className={cn(
                      "h-7 rounded-sm text-[10px] font-medium transition-colors",
                      isPast
                        ? "bg-muted/40 text-muted-foreground/40 cursor-not-allowed line-through decoration-muted-foreground/40"
                        : isBooked
                          ? "border border-dashed border-foreground/25 bg-foreground/15 text-foreground cursor-not-allowed"
                          : mode === "edit"
                            ? isAvailable
                              ? "bg-foreground/10 text-foreground"
                              : "bg-secondary text-muted-foreground/30 hover:bg-foreground/5"
                            : bookingBlocked
                              ? isAvailable
                                ? "bg-secondary/60 text-muted-foreground/40 cursor-not-allowed"
                                : "bg-background text-muted-foreground/20 cursor-not-allowed"
                              : isAvailable
                                ? isSelected
                                  ? "bg-foreground text-background"
                                  : "bg-secondary text-muted-foreground hover:bg-foreground/10 cursor-pointer"
                                : "bg-background text-muted-foreground/20 cursor-default",
                    )}
                  >
                    {isPast
                      ? "—"
                      : isBooked
                        ? t("Booked", "已約")
                        : mode === "book" && isSelected
                          ? t("Pick", "選")
                          : ""}
                  </button>
                )
              })}
            </div>
            )
            return rows
          })}
        </div>
      </div>

      {/* Legend */}
      {(mode !== "edit" || bookedOccupancy.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
          {mode !== "edit" && (
            <>
              <div className="flex items-center gap-1.5">
                <div className="h-2.5 w-2.5 rounded-sm bg-secondary" />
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

      {/* Dev: instant 1-min test booking */}
      {process.env.NODE_ENV === "development" && mode === "book" && mentorProfileId && (
        <div className="mt-4 flex items-center gap-2 rounded-sm border border-dashed border-border px-3 py-2">
          <span className="text-[10px] font-mono text-muted-foreground">DEV</span>
          <button
            type="button"
            disabled={bookingSubmitting}
            onClick={() => void handleDevBook()}
            className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors disabled:opacity-50"
          >
            Book 1-min test session (expires ~1 min)
          </button>
        </div>
      )}

      {/* Booking Dialog */}
      <Dialog open={bookingOpen} onOpenChange={setBookingOpen}>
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
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-medium">{t("Request Booking", "请求预约")}</DialogTitle>
                <DialogDescription className="text-sm">
                  {selectedSlot &&
                    (() => {
                      const wd = dateIsoToGridDayName(selectedSlot.dateIso, tzResolved)
                      const datePart = shortDateLabel(selectedSlot.dateIso)
                      return t(
                        `With ${mentorName} on ${selectedSlot.dateIso} (${wd}) at ${TIME_SLOTS[selectedSlot.slot]} · ${tzResolved}`,
                        `與 ${mentorName} 預約 ${datePart}（${DAYS_ZH_MAP[wd]}）${TIME_SLOTS[selectedSlot.slot]} · ${tzResolved}`,
                      )
                    })()}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <p className="rounded-md border border-border bg-secondary/40 px-3 py-2 text-[11px] text-muted-foreground leading-relaxed">
                  <span className="font-medium text-foreground">{t("Listing", "公開檔")}: </span>
                  {t(BOOKING_DOMAIN_LABELS[lane].en, BOOKING_DOMAIN_LABELS[lane].zh)}
                </p>

                {showBookingCredPreview && (
                  <div className="space-y-2.5 rounded-md border border-border bg-muted/25 px-3 py-2.5">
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

                <div className="rounded-md border border-border bg-secondary/40 px-3 py-2.5">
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
                      `${platformLabel} link (optional)`,
                      `${platformLabel} 連結（選填）`,
                    )}
                  </Label>
                  <Input
                    className="mt-1.5 border-border text-sm"
                    placeholder={
                      preferredPlatform === "zoom"
                        ? "https://zoom.us/j/..."
                        : "https://meet.google.com/..."
                    }
                    value={meetingLink}
                    onChange={(e) => setMeetingLink(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t(
                      `This mentor prefers ${platformLabel}. Please share that platform link for this time slot.`,
                      `這位 mentor 偏好使用 ${platformLabel}，請提供該平台在此時段的會議連結。`,
                    )}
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
                  onClick={() => void handleBook()}
                  disabled={!message.trim() || bookingSubmitting}
                  className="w-full"
                >
                  {bookingSubmitting
                    ? t("Sending...", "發送中…")
                    : t("Send Request", "发送请求")}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
