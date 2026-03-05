"use client"

import { useState } from "react"
import { Clock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"

interface AvailabilityGridProps {
  availability: Record<string, boolean[]>
  mentorTimezone: string
  mentorName: string
  mode?: "view" | "book" | "edit"
  onToggle?: (day: string, slot: number) => void
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const DAYS_ZH = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
const TIME_SLOTS = ["9AM", "10AM", "11AM", "12PM", "1PM", "2PM", "3PM", "4PM"]

export function AvailabilityGrid({ availability, mentorTimezone, mentorName, mode = "book", onToggle }: AvailabilityGridProps) {
  const { t } = useI18n()
  const [selectedSlot, setSelectedSlot] = useState<{ day: string; slot: number } | null>(null)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [bookingSuccess, setBookingSuccess] = useState(false)

  const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone

  const handleSlotClick = (day: string, slotIndex: number) => {
    if (mode === "edit") {
      onToggle?.(day, slotIndex)
      return
    }
    if (!availability[day]?.[slotIndex]) return
    if (mode !== "book") return
    setSelectedSlot({ day, slot: slotIndex })
    setBookingOpen(true)
    setBookingSuccess(false)
    setMessage("")
  }

  const handleBook = () => {
    setBookingSuccess(true)
    setTimeout(() => {
      setBookingOpen(false)
      setSelectedSlot(null)
    }, 2000)
  }

  return (
    <div>
      {mode !== "edit" && (
        <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5" />
          <span>{t(`Showing times in ${mentorTimezone}`, `时间显示为 ${mentorTimezone}`)}</span>
        </div>
      )}

      {/* Grid */}
      <div className="overflow-x-auto">
        <div className="min-w-[500px]">
          {/* Header row */}
          <div className="mb-2 grid grid-cols-[48px_repeat(7,1fr)] gap-1">
            <div />
            {DAYS.map((day, i) => (
              <div
                key={day}
                className="text-center text-[11px] font-medium text-muted-foreground"
              >
                {t(day, DAYS_ZH[i])}
              </div>
            ))}
          </div>

          {/* Time rows */}
          {TIME_SLOTS.map((time, slotIndex) => (
            <div key={time} className="mb-1 grid grid-cols-[48px_repeat(7,1fr)] gap-1">
              <div className="flex items-center text-[11px] text-muted-foreground">
                {time}
              </div>
              {DAYS.map((day) => {
                const isAvailable = availability[day]?.[slotIndex] ?? false
                const isSelected = selectedSlot?.day === day && selectedSlot?.slot === slotIndex
                return (
                  <button
                    key={`${day}-${slotIndex}`}
                    onClick={() => handleSlotClick(day, slotIndex)}
                    disabled={mode === "book" && !isAvailable}
                    className={cn(
                      "h-7 rounded-sm text-[10px] font-medium transition-colors",
                      mode === "edit"
                        ? isAvailable
                          ? "bg-foreground/10 text-foreground"
                          : "bg-secondary text-muted-foreground/30 hover:bg-foreground/5"
                        : isAvailable
                          ? isSelected
                            ? "bg-foreground text-background"
                            : "bg-secondary text-muted-foreground hover:bg-foreground/10 cursor-pointer"
                          : "bg-background text-muted-foreground/20 cursor-default"
                    )}
                  >
                    {mode === "book" && isAvailable && !isSelected ? "" : ""}
                    {mode === "book" && isSelected ? t("Pick", "选") : ""}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      {mode !== "edit" && (
        <div className="mt-3 flex items-center gap-4 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <div className="h-2.5 w-2.5 rounded-sm bg-secondary" />
            {t("Available", "可预约")}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-2.5 w-2.5 rounded-sm bg-background border border-border" />
            {t("Unavailable", "不可用")}
          </div>
        </div>
      )}

      {/* Booking Dialog */}
      <Dialog open={bookingOpen} onOpenChange={setBookingOpen}>
        <DialogContent className="sm:max-w-md border-border">
          {bookingSuccess ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-border">
                <svg className="h-5 w-5 text-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="text-sm font-medium text-foreground">{t("Request Sent", "请求已发送")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  `Your booking request to ${mentorName} has been sent.`,
                  `您对 ${mentorName} 的预约请求已发送。`
                )}
              </p>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-medium">{t("Request Booking", "请求预约")}</DialogTitle>
                <DialogDescription className="text-sm">
                  {selectedSlot &&
                    t(
                      `With ${mentorName} on ${selectedSlot.day} at ${TIME_SLOTS[selectedSlot.slot]}`,
                      `与 ${mentorName} 预约 ${DAYS_ZH[DAYS.indexOf(selectedSlot.day)]} ${TIME_SLOTS[selectedSlot.slot]}`
                    )}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div>
                  <Label className="text-sm">{t("Message", "留言")}</Label>
                  <Textarea
                    className="mt-1.5 border-border"
                    placeholder={t(
                      "Introduce yourself and what you'd like to discuss...",
                      "介绍你自己和你想讨论的话题..."
                    )}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={4}
                  />
                </div>
                <Button
                  onClick={handleBook}
                  disabled={!message.trim()}
                  className="w-full"
                >
                  {t("Send Request", "发送请求")}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
