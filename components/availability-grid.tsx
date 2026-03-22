"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Clock } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { useI18n } from "@/lib/i18n"
import { useAppContext } from "@/components/app-providers"
import { cn } from "@/lib/utils"

interface AvailabilityGridProps {
  availability: Record<string, boolean[]>
  mentorTimezone: string
  mentorName: string
  mentorId?: string
  mode?: "view" | "book" | "edit"
  onToggle?: (day: string, slot: number) => void
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const DAYS_ZH = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
const TIME_SLOTS = ["9AM", "10AM", "11AM", "12PM", "1PM", "2PM", "3PM", "4PM"]

export function AvailabilityGrid({
  availability,
  mentorTimezone,
  mentorName,
  mentorId,
  mode = "book",
  onToggle,
}: AvailabilityGridProps) {
  const { t } = useI18n()
  const { authUser, authLoading } = useAppContext()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const [selectedSlot, setSelectedSlot] = useState<{ day: string; slot: number } | null>(null)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [authGateOpen, setAuthGateOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [bookingSuccess, setBookingSuccess] = useState(false)
  const [bookingSubmitting, setBookingSubmitting] = useState(false)
  const [bookingError, setBookingError] = useState<string | null>(null)

  const selectedDate = useMemo(() => {
    if (!selectedSlot) return null
    const today = new Date()
    const targetDayIndex = DAYS.indexOf(selectedSlot.day)
    if (targetDayIndex < 0) return null

    const todayDayIndex = (today.getDay() + 6) % 7
    let daysToAdd = (targetDayIndex - todayDayIndex + 7) % 7
    if (daysToAdd === 0) {
      daysToAdd = 7
    }
    const next = new Date(today)
    next.setDate(today.getDate() + daysToAdd)
    return next
  }, [selectedSlot])

  const nextPathForAuth = useMemo(() => {
    if (!selectedSlot) return pathname
    const params = new URLSearchParams(searchParams.toString())
    params.set("book", "1")
    params.set("day", selectedSlot.day)
    params.set("slot", String(selectedSlot.slot))
    return `${pathname}?${params.toString()}`
  }, [pathname, searchParams, selectedSlot])

  const clearBookingQueryContext = () => {
    const params = new URLSearchParams(searchParams.toString())
    params.delete("book")
    params.delete("day")
    params.delete("slot")
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname)
  }

  const handleSlotClick = (day: string, slotIndex: number) => {
    if (mode === "edit") {
      onToggle?.(day, slotIndex)
      return
    }
    if (!availability[day]?.[slotIndex]) return
    if (mode !== "book") return
    setSelectedSlot({ day, slot: slotIndex })
    setBookingError(null)

    if (authUser) {
      setBookingOpen(true)
      setBookingSuccess(false)
      setMessage("")
      return
    }

    if (!authLoading) {
      setAuthGateOpen(true)
    }
  }

  const handleBook = async () => {
    if (!selectedSlot || !selectedDate || !mentorId) {
      setBookingError(t("Unable to create request.", "无法创建请求。"))
      return
    }

    const dateString = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, "0")}-${String(selectedDate.getDate()).padStart(2, "0")}`
    setBookingSubmitting(true)
    setBookingError(null)

    try {
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mentorId,
          day: selectedSlot.day,
          slotIndex: selectedSlot.slot,
          date: dateString,
          message: message.trim(),
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload?.error || "Failed to send booking request.")
      }

      setBookingSuccess(true)
      toast.success(t("Booking request sent.", "预约请求已发送。"))
      clearBookingQueryContext()
      setTimeout(() => {
        setBookingOpen(false)
        setSelectedSlot(null)
      }, 1800)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to send booking request."
      setBookingError(errorMessage)
      toast.error(errorMessage)
    } finally {
      setBookingSubmitting(false)
    }
  }

  useEffect(() => {
    if (mode !== "book") return
    if (!authUser) return

    const shouldBook = searchParams.get("book") === "1"
    const day = searchParams.get("day")
    const slot = Number(searchParams.get("slot") ?? "-1")
    if (!shouldBook || !day || Number.isNaN(slot) || slot < 0 || slot > 7) return
    if (!availability[day]?.[slot]) return

    setSelectedSlot({ day, slot })
    setBookingOpen(true)
    setAuthGateOpen(false)
    setBookingSuccess(false)
  }, [authUser, availability, mode, searchParams])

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
                  disabled={!message.trim() || bookingSubmitting}
                  className="w-full"
                >
                  {bookingSubmitting ? t("Sending...", "发送中...") : t("Send Request", "发送请求")}
                </Button>
                {bookingError ? (
                  <p className="text-xs text-destructive">{bookingError}</p>
                ) : null}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={authGateOpen} onOpenChange={setAuthGateOpen}>
        <DialogContent className="sm:max-w-md border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-medium">
              {t("Sign in to finalize booking", "登录以完成预约")}
            </DialogTitle>
            <DialogDescription className="text-sm">
              {selectedSlot
                ? t(
                    `You selected ${selectedSlot.day} at ${TIME_SLOTS[selectedSlot.slot]} with ${mentorName}.`,
                    `你已选择与 ${mentorName} 在 ${DAYS_ZH[DAYS.indexOf(selectedSlot.day)]} ${TIME_SLOTS[selectedSlot.slot]} 交流。`
                  )
                : t("Choose a slot first.", "请先选择时间段。")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Button asChild className="w-full">
              <Link href={`/login?next=${encodeURIComponent(nextPathForAuth)}`}>
                {t("Continue to Sign In", "继续登录")}
              </Link>
            </Button>
            <Button variant="outline" className="w-full border-border" onClick={() => setAuthGateOpen(false)}>
              {t("Not now", "稍后")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
