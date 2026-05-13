"use client"

import { useState } from "react"
import { CheckCircle2, Pencil, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { useI18n } from "@/lib/i18n"
import { buildThankYouTemplate, markAsked } from "@/lib/session-completion"
import { formatAppointmentLocalDate, formatAppointmentTime } from "@/lib/appointment-time"
import type { Appointment } from "@/lib/data"

interface SessionCompletionModalProps {
  appointment: Appointment
  role: "mentee" | "mentor"
  userName: string
  onClose: () => void
  onConfirmed: (
    apptId: string,
    thankYouNote?: string,
    meta?: { outcome?: "no_show"; role: "mentee" | "mentor" },
  ) => void
}

export function SessionCompletionModal({
  appointment,
  role,
  userName,
  onClose,
  onConfirmed,
}: SessionCompletionModalProps) {
  const { t } = useI18n()
  const [step, setStep] = useState<"ask" | "thank_you" | "no_show">("ask")
  const [note, setNote] = useState("")
  const [noShowNote, setNoShowNote] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const counterpartyName =
    role === "mentee"
      ? (appointment.mentorName ?? "your mentor")
      : (appointment.menteeName ?? "your mentee")

  const handleNo = () => {
    setStep("no_show")
  }

  const handleNoShowSubmit = async (skip = false) => {
    setSubmitting(true)
    try {
      const res = await fetch(`/api/appointments/${appointment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "no_show", noShowNote: skip ? "" : noShowNote }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        toast.error((err as { error?: string }).error ?? t("Something went wrong.", "發生錯誤。"))
        return
      }
      markAsked(appointment.id, role)
      onConfirmed(appointment.id, undefined, { outcome: "no_show", role })
      if (role === "mentee") {
        toast.success(
          t("Noted. Session marked as not happened.", "已記錄。此場次已標記為未進行。"),
        )
      } else {
        toast.success(t("Noted. Session marked as not happened.", "已記錄。此場次已標記為未發生。"))
      }
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleMentorYes = async () => {
    setSubmitting(true)
    try {
      const res = await fetch(`/api/appointments/${appointment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete" }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        toast.error((err as { error?: string }).error ?? t("Something went wrong.", "發生錯誤。"))
        return
      }
      markAsked(appointment.id, role)
      onConfirmed(appointment.id, undefined, { role: "mentor" })
      toast.success(t("Great! Session marked as completed.", "太好了！已標記為完成。"))
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleMenteeYes = () => {
    const template = buildThankYouTemplate(counterpartyName, userName)
    setNote(template)
    setStep("thank_you")
  }

  const handleSendThankYou = async (skip = false) => {
    setSubmitting(true)
    try {
      const res = await fetch(`/api/appointments/${appointment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete", thankYouNote: skip ? "" : note }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        toast.error((err as { error?: string }).error ?? t("Something went wrong.", "發生錯誤。"))
        return
      }
      markAsked(appointment.id, role)
      onConfirmed(appointment.id, skip ? undefined : note || undefined, {
        role: "mentee",
      })
      toast.success(
        skip
          ? t("Session marked as completed!", "已標記為完成！")
          : t("Thank-you note sent to your mentor!", "感謝信已送出！")
      )
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) { markAsked(appointment.id, role); onClose() } }}>
      <DialogContent className="sm:max-w-lg" showCloseButton>
        {step === "ask" ? (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-foreground shrink-0" />
                <DialogTitle>
                  {t("How did the session go?", "這次對話進行如何？")}
                </DialogTitle>
              </div>
              <DialogDescription className="pt-1">
                {t(
                  `Did your coffee chat with ${counterpartyName} happen?`,
                  `你與 ${counterpartyName} 的對話有順利進行嗎？`
                )}
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-md border border-border bg-secondary/30 px-4 py-3 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">{counterpartyName}</p>
              <p className="mt-0.5">
                {formatAppointmentLocalDate(appointment.date, appointment.timeSlot, appointment.mentorTimezone)} ·{" "}
                {formatAppointmentTime(appointment.date, appointment.timeSlot, appointment.mentorTimezone)}
              </p>
            </div>

            <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={handleNo} disabled={submitting}>
                {t("No, it didn't happen", "沒有進行")}
              </Button>
              <Button
                type="button"
                onClick={role === "mentee" ? handleMenteeYes : handleMentorYes}
                disabled={submitting}
              >
                {submitting ? t("Saving…", "儲存中…") : t("Yes, it happened!", "有！進行了")}
              </Button>
            </DialogFooter>
          </>
        ) : step === "no_show" ? (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <XCircle className="h-5 w-5 text-foreground shrink-0" />
                <DialogTitle>
                  {t("What happened?", "請描述狀況")}
                </DialogTitle>
              </div>
              <DialogDescription className="pt-1">
                {t(
                  "Optional: briefly describe what happened so the record is clear.",
                  "可選填：簡單描述一下狀況，讓紀錄更清楚。"
                )}
              </DialogDescription>
            </DialogHeader>

            <Textarea
              value={noShowNote}
              onChange={(e) => setNoShowNote(e.target.value)}
              placeholder={t(
                "e.g. We couldn't connect, need to reschedule…",
                "例如：無法連線，需要重新安排…"
              )}
              rows={4}
              className="resize-none text-sm"
            />
            <Button type="button" onClick={() => handleNoShowSubmit(false)} disabled={submitting} >
              {submitting ? t("Saving…", "儲存中…") : t("Submit", "送出")}
            </Button>
          </>
        ) : (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-foreground shrink-0" />
                <DialogTitle>
                  {t("Send a thank-you note", "寄感謝信給你的導師")}
                </DialogTitle>
              </div>
              <DialogDescription className="pt-1">
                {t(
                  "A personal note goes a long way. The template below is a starting point — make it yours by filling in the bracketed parts with specifics from your conversation.",
                  "一封真誠的感謝信意義深遠。以下是模板，請把括號裡的內容換成你們對話的細節，讓它更有溫度。"
                )}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={12}
                className="resize-none text-sm font-mono leading-relaxed"
              />
              <p className="text-xs text-muted-foreground">
                {t(
                  "Tip: the more specific you are about what you learned, the more it will mean to your mentor.",
                  "小提示：越具體描述你學到了什麼，對導師的意義就越大。"
                )}
              </p>
            </div>

            <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
              <Button
                type="button"
                variant="ghost"
                onClick={() => handleSendThankYou(true)}
                disabled={submitting}
                className="sm:mr-auto text-muted-foreground"
              >
                {t("Skip for now", "先跳過")}
              </Button>
              <Button
                type="button"
                onClick={() => handleSendThankYou(false)}
                disabled={submitting || !note.trim()}
              >
                {submitting ? t("Sending…", "傳送中…") : t("Send to mentor", "傳送給導師")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
