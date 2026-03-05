"use client"

import { useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Linkedin, ArrowRight, ArrowLeft, Check, Loader2, PenLine } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { PathwayTimeline } from "@/components/pathway-timeline"
import { AvailabilityGrid } from "@/components/availability-grid"
import { useAppContext } from "@/components/app-providers"
import { useI18n } from "@/lib/i18n"
import { ORIGINS, DESTINATIONS } from "@/lib/data"
import type { Milestone } from "@/lib/data"

// -------------------------------------------------------------------
// Simulated LinkedIn profile data
// -------------------------------------------------------------------
const SIMULATED_PROFILE = {
  name: "Alex Liu",
  role: "Product Manager",
  company: "Stripe",
  education: "MBA, UC Berkeley (2020)",
  origin: "Taiwan",
  destination: "USA",
}

function buildMilestones(origin: string, destination: string, education: string): Milestone[] {
  const originEntry = ORIGINS.find((o) => o.label === origin)
  const destEntry = DESTINATIONS.find((d) => d.label === destination)
  return [
    { type: "origin", label: origin, flag: originEntry?.flag },
    { type: "education", label: education || "Education" },
    { type: "destination", label: destination, flag: destEntry?.flag },
    { type: "career", label: "Current Role" },
  ]
}

// -------------------------------------------------------------------
// Step indicator
// -------------------------------------------------------------------
function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
            i <= current ? "bg-foreground" : "bg-border"
          }`}
        />
      ))}
    </div>
  )
}

// -------------------------------------------------------------------
// Step labels (shared between both paths)
// -------------------------------------------------------------------
type OnboardingPath = "choose" | "linkedin" | "manual"

export function BecomeMentorModal() {
  const { mentorModalOpen, setMentorModalOpen, completeMentorSetup } = useAppContext()
  const { t } = useI18n()
  const router = useRouter()

  // The overall step: 0=choose path, 1=profile entry, 2=confirm pathway, 3=availability
  const [step, setStep] = useState(0)
  const [path, setPath] = useState<OnboardingPath>("choose")

  // LinkedIn import state
  const [importing, setImporting] = useState(false)
  const [imported, setImported] = useState(false)

  // Profile state (shared between linkedin + manual)
  const [profile, setProfile] = useState({
    name: "",
    role: "",
    company: "",
    education: "",
    origin: "",
    destination: "",
  })

  const [milestones, setMilestones] = useState<Milestone[]>([])

  // Availability state
  const [availability, setAvailability] = useState<Record<string, boolean[]>>(() => {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    const a: Record<string, boolean[]> = {}
    days.forEach((day) => {
      a[day] = Array.from({ length: 8 }, () => false)
    })
    return a
  })

  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [createdMentorId, setCreatedMentorId] = useState<string | null>(null)

  // -------------------------------------------------------------------
  // LinkedIn import handler
  // -------------------------------------------------------------------
  const handleImportLinkedIn = useCallback(() => {
    setImporting(true)
    setTimeout(() => {
      setProfile({
        name: SIMULATED_PROFILE.name,
        role: SIMULATED_PROFILE.role,
        company: SIMULATED_PROFILE.company,
        education: SIMULATED_PROFILE.education,
        origin: SIMULATED_PROFILE.origin,
        destination: SIMULATED_PROFILE.destination,
      })
      setMilestones(
        buildMilestones(SIMULATED_PROFILE.origin, SIMULATED_PROFILE.destination, SIMULATED_PROFILE.education)
      )
      setImported(true)
      setImporting(false)
    }, 1800)
  }, [])

  // -------------------------------------------------------------------
  // Availability toggle
  // -------------------------------------------------------------------
  const handleToggleAvailability = useCallback((day: string, slot: number) => {
    setAvailability((prev) => {
      const updated = { ...prev }
      updated[day] = [...(updated[day] || [])]
      updated[day][slot] = !updated[day][slot]
      return updated
    })
  }, [])

  // -------------------------------------------------------------------
  // Submit
  // -------------------------------------------------------------------
  const handleSubmit = async () => {
    setSubmitting(true)
    setSubmitError(null)
    try {
      const response = await fetch("/api/onboarding/mentor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.name,
          role: profile.role,
          company: profile.company,
          education: profile.education,
          origin: profile.origin,
          destination: profile.destination,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          milestones,
          availability,
        }),
      })
      if (!response.ok) {
        const errorData = await response.json().catch(() => null)
        throw new Error(errorData?.error || "Failed to create mentor profile.")
      }
      const created = await response.json()
      const mentorId = created?.mentorId as string | undefined
      if (!mentorId) {
        throw new Error("Mentor ID missing from onboarding response.")
      }

      completeMentorSetup({
        mentorId,
        name: profile.name,
        role: profile.role,
        company: profile.company,
        education: profile.education,
        originCountry: profile.origin,
        destinationCountry: profile.destination,
      })
      setCreatedMentorId(mentorId)
      toast.success(t("Profile created successfully.", "资料创建成功。"))
      setSubmitted(true)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Failed to create mentor profile.")
    } finally {
      setSubmitting(false)
    }
  }

  // -------------------------------------------------------------------
  // Close & reset
  // -------------------------------------------------------------------
  const handleClose = (open: boolean) => {
    if (!open) {
      setMentorModalOpen(false)
      setTimeout(() => {
        setStep(0)
        setPath("choose")
        setImporting(false)
        setImported(false)
        setProfile({ name: "", role: "", company: "", education: "", origin: "", destination: "" })
        setMilestones([])
        setSubmitted(false)
        setSubmitting(false)
        setSubmitError(null)
        setCreatedMentorId(null)
        setAvailability(() => {
          const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
          const a: Record<string, boolean[]> = {}
          days.forEach((day) => {
            a[day] = Array.from({ length: 8 }, () => false)
          })
          return a
        })
      }, 300)
    }
  }

  // -------------------------------------------------------------------
  // Helpers for step labels
  // -------------------------------------------------------------------
  const stepTitle = () => {
    if (step === 0) return t("Choose your path", "选择你的方式")
    if (step === 1) {
      return path === "linkedin"
        ? t("Import from LinkedIn", "从 LinkedIn 导入")
        : t("Tell us about yourself", "介绍你自己")
    }
    if (step === 2) return t("Confirm your Pathway", "确认你的路径")
    return t("Set Availability", "设置可用时间")
  }

  const stepSubtitle = () => {
    if (step === 0)
      return t(
        "Start with LinkedIn for a faster setup, or fill out your profile manually.",
        "使用 LinkedIn 快速创建，或手动填写你的资料。"
      )
    if (step === 1 && path === "linkedin")
      return t("Import your profile to get started quickly.", "导入你的资料以快速开始。")
    if (step === 1 && path === "manual")
      return t("Fill in the fields below. You can always edit later.", "填写以下信息，之后可以随时编辑。")
    if (step === 2)
      return t("Review the pathway mapped from your profile.", "查看从你的资料映射的路径。")
    return t("Mark the times you're free for coffee chats.", "标记你有空进行交流的时间。")
  }

  const totalSteps = 4

  // -------------------------------------------------------------------
  // Can proceed to next step?
  // -------------------------------------------------------------------
  const canProceed = () => {
    if (step === 0) return false // handled by path buttons
    if (step === 1) {
      if (path === "linkedin") return imported
      // manual: require name, role, origin, destination at minimum
      return !!(profile.name && profile.role && profile.company && profile.origin && profile.destination)
    }
    return true
  }

  // -------------------------------------------------------------------
  // Going to step 2 from manual: build milestones
  // -------------------------------------------------------------------
  const goNext = () => {
    if (step === 1 && path === "manual") {
      setMilestones(buildMilestones(profile.origin, profile.destination, profile.education))
    }
    setStep(step + 1)
  }

  // -------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------
  return (
    <Dialog open={mentorModalOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg border-border p-0 gap-0 overflow-hidden">
        <DialogTitle className="sr-only">{t("Become a Mentor", "成为导师")}</DialogTitle>

        {submitted ? (
          <div className="px-8 py-16 text-center animate-in fade-in duration-300">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-border">
              <Check className="h-5 w-5 text-foreground" />
            </div>
            <p className="text-lg font-medium text-foreground">
              {t("You're all set", "一切就绪")}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {t(
                "Your mentor profile is live. You've been switched to Mentor Mode.",
                "你的导师资料已上线。已切换到导师模式。"
              )}
            </p>
            <Button
              className="mt-6"
              onClick={() => {
                const nextMentorId = createdMentorId
                handleClose(false)
                if (nextMentorId) {
                  router.push(`/mentor/${nextMentorId}`)
                } else {
                  router.push("/dashboard")
                }
              }}
            >
              {t("View Public Profile", "查看公开资料")}
            </Button>
          </div>
        ) : (
          <div className="animate-in fade-in duration-200">
            {/* Header */}
            <div className="px-8 pt-8 pb-6">
              <StepIndicator current={step} total={totalSteps} />
              <p className="mt-4 text-lg font-medium text-foreground">{stepTitle()}</p>
              <p className="mt-1 text-sm text-muted-foreground">{stepSubtitle()}</p>
            </div>

            {/* Content */}
            <div className="px-8 pb-8">
              {/* ------- Step 0: Choose path ------- */}
              {step === 0 && (
                <div className="space-y-3">
                  <button
                    onClick={() => {
                      setPath("linkedin")
                      setStep(1)
                    }}
                    className="flex w-full items-center gap-4 rounded-lg border border-border p-5 text-left transition-colors hover:bg-secondary"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border">
                      <Linkedin className="h-5 w-5 text-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {t("Import from LinkedIn", "从 LinkedIn 导入")}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t("Fast, verified path. We'll pre-fill your profile.", "快速验证路径。我们会预填你的资料。")}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>

                  <button
                    onClick={() => {
                      setPath("manual")
                      setStep(1)
                    }}
                    className="flex w-full items-center gap-4 rounded-lg border border-border p-5 text-left transition-colors hover:bg-secondary"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border">
                      <PenLine className="h-5 w-5 text-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {t("Fill out Manually", "手动填写")}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t("For those who prefer privacy or don't have LinkedIn.", "适合注重隐私或没有 LinkedIn 的用户。")}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                </div>
              )}

              {/* ------- Step 1: LinkedIn path ------- */}
              {step === 1 && path === "linkedin" && (
                <div className="space-y-6">
                  <button
                    onClick={handleImportLinkedIn}
                    disabled={importing || imported}
                    className="flex w-full items-center justify-center gap-3 rounded-lg border border-border py-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                  >
                    {importing ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Linkedin className="h-5 w-5" />
                    )}
                    {importing
                      ? t("Importing...", "正在导入...")
                      : imported
                        ? t("Imported", "已导入")
                        : t("Import LinkedIn Profile", "导入 LinkedIn 资料")}
                    {imported && <Check className="h-4 w-4" />}
                  </button>

                  {imported && (
                    <div className="space-y-4 pt-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        {t("Review & Edit", "查看并编辑")}
                      </p>
                      <div className="space-y-3">
                        <div>
                          <Label className="text-sm text-muted-foreground">{t("Name", "姓名")}</Label>
                          <Input
                            value={profile.name}
                            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                            className="mt-1 border-border"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <Label className="text-sm text-muted-foreground">{t("Role", "职位")}</Label>
                            <Input
                              value={profile.role}
                              onChange={(e) => setProfile({ ...profile, role: e.target.value })}
                              className="mt-1 border-border"
                            />
                          </div>
                          <div>
                            <Label className="text-sm text-muted-foreground">{t("Company", "公司")}</Label>
                            <Input
                              value={profile.company}
                              onChange={(e) => setProfile({ ...profile, company: e.target.value })}
                              className="mt-1 border-border"
                            />
                          </div>
                        </div>
                        <div>
                          <Label className="text-sm text-muted-foreground">{t("Education", "教育")}</Label>
                          <Input
                            value={profile.education}
                            onChange={(e) => setProfile({ ...profile, education: e.target.value })}
                            className="mt-1 border-border"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ------- Step 1: Manual path ------- */}
              {step === 1 && path === "manual" && (
                <div className="space-y-4">
                  <div>
                    <Label className="text-sm text-muted-foreground">{t("Full Name", "全名")}</Label>
                    <Input
                      value={profile.name}
                      onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                      placeholder={t("e.g. Wei-Lin Chen", "例如 陈伟林")}
                      className="mt-1 border-border"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm text-muted-foreground">{t("Current Role", "当前职位")}</Label>
                      <Input
                        value={profile.role}
                        onChange={(e) => setProfile({ ...profile, role: e.target.value })}
                        placeholder={t("e.g. Software Engineer", "例如 软件工程师")}
                        className="mt-1 border-border"
                      />
                    </div>
                    <div>
                      <Label className="text-sm text-muted-foreground">{t("Company", "公司")}</Label>
                      <Input
                        value={profile.company}
                        onChange={(e) => setProfile({ ...profile, company: e.target.value })}
                        placeholder={t("e.g. Google", "例如 Google")}
                        className="mt-1 border-border"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm text-muted-foreground">{t("Education History", "教育经历")}</Label>
                    <Input
                      value={profile.education}
                      onChange={(e) => setProfile({ ...profile, education: e.target.value })}
                      placeholder={t("e.g. MS CS, Stanford (2015)", "例如 计算机硕士, 斯坦福 (2015)")}
                      className="mt-1 border-border"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm text-muted-foreground">{t("Origin Country", "来源国家")}</Label>
                      <Select
                        value={profile.origin}
                        onValueChange={(val) => setProfile({ ...profile, origin: val })}
                      >
                        <SelectTrigger className="mt-1 border-border">
                          <SelectValue placeholder={t("Select", "选择")} />
                        </SelectTrigger>
                        <SelectContent>
                          {ORIGINS.map((o) => (
                            <SelectItem key={o.label} value={o.label}>
                              {o.flag} {t(o.label, o.labelZh)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-sm text-muted-foreground">{t("Destination Country", "目的地国家")}</Label>
                      <Select
                        value={profile.destination}
                        onValueChange={(val) => setProfile({ ...profile, destination: val })}
                      >
                        <SelectTrigger className="mt-1 border-border">
                          <SelectValue placeholder={t("Select", "选择")} />
                        </SelectTrigger>
                        <SelectContent>
                          {DESTINATIONS.map((d) => (
                            <SelectItem key={d.label} value={d.label}>
                              {d.flag} {t(d.label, d.labelZh)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              {/* ------- Step 2: Confirm Pathway ------- */}
              {step === 2 && (
                <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                  <div className="rounded-lg border border-border p-6">
                    <PathwayTimeline milestones={milestones} variant="horizontal" />
                  </div>
                  <div className="space-y-3">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      {t("Timeline Details", "时间线详情")}
                    </p>
                    {milestones.map((m, i) => (
                      <div key={i} className="flex items-center gap-3 text-sm">
                        <span className="text-muted-foreground">{m.flag || "--"}</span>
                        <span className="text-foreground">{m.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ------- Step 3: Availability ------- */}
              {step === 3 && (
                <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                  <AvailabilityGrid
                    availability={availability}
                    mentorTimezone={Intl.DateTimeFormat().resolvedOptions().timeZone}
                    mentorName={profile.name}
                    mode="edit"
                    onToggle={handleToggleAvailability}
                  />
                </div>
              )}
            </div>

            {/* Footer */}
            {step > 0 && (
              <div className="flex items-center justify-between border-t border-border px-8 py-4">
                <button
                  onClick={() => setStep(step === 1 ? 0 : step - 1)}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {t("Back", "返回")}
                </button>
                {step < 3 ? (
                  <Button
                    onClick={goNext}
                    disabled={!canProceed() || submitting}
                    className="gap-1.5"
                  >
                    {t("Continue", "继续")}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <div className="flex items-center gap-3">
                    {submitError && (
                      <p className="max-w-[260px] text-right text-xs text-destructive">
                        {submitError}
                      </p>
                    )}
                    <Button onClick={handleSubmit} disabled={submitting} className="gap-1.5">
                      {submitting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          {t("Creating...", "创建中...")}
                        </>
                      ) : (
                        <>
                          {t("Create Profile", "创建资料")}
                          <Check className="h-3.5 w-3.5" />
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
