"use client"

import { useCallback, useEffect, useState } from "react"
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DialogTitle } from "@/components/ui/dialog"
import { PathwayTimeline } from "@/components/pathway-timeline"
import {
  ExperienceRowsFields,
  FormSection,
  EducationHistoryFields,
  ListingModeCheckboxes,
  OptionalProfileExtras,
  PreferredMeetingPlatformFields,
  RequiredStar,
  StepIndicator,
  type EducationEntry,
  type ExperienceRow,
} from "@/components/mentor-onboarding-fields"
import { useI18n } from "@/lib/i18n"
import {
  createEmptyRollingDateAvailability,
  normalizeAvailabilityFromApi,
} from "@/lib/mentor-availability-grid"
import { pathwayRegionByFlag, pathwayRegionByLabel, type MentorFocus, type Milestone } from "@/lib/data"
import {
  legacyYearToStartMonth,
  milestoneEndSortKey,
  milestoneTimelineSortKey,
  monthRangeValid,
  isValidMonthField,
} from "@/lib/milestone-time"
import { AvailabilityGrid } from "@/components/availability-grid"
import { MentorTimezoneSetting } from "@/components/mentor-timezone-setting"
import { getViewerIanaTimezone } from "@/lib/timezone-display"

function joinEducationLines(entries: EducationEntry[]): string {
  return entries.map((e) => e.text.trim()).filter(Boolean).join("\n")
}

function splitEducationToLines(raw: string): EducationEntry[] {
  const parts = raw.split("\n").map((l) => l.trim()).filter(Boolean)
  return parts.length > 0
    ? parts.map((text) => ({ text, startMonth: "", endMonth: "", country: "" }))
    : [{ text: "", startMonth: "", endMonth: "", country: "" }]
}

function parseCareerFromLabel(label: string): { role: string; company: string } {
  const idx = label.indexOf(" @ ")
  if (idx === -1) return { role: "", company: label.trim() }
  return { role: label.slice(0, idx).trim(), company: label.slice(idx + 3).trim() }
}

function milestonesToProfileEntries(ms: Milestone[]): {
  educationLines: EducationEntry[]
  experienceRows: ExperienceRow[]
} | null {
  const edu = ms.filter((m) => m.type === "education")
  const car = ms.filter((m) => m.type === "career")
  if (edu.length === 0 && car.length === 0) return null
  return {
    educationLines:
      edu.length > 0
        ? edu.map((m) => ({
          text: m.label,
          startMonth: (m.startMonth ?? legacyYearToStartMonth(m.year)).trim(),
          endMonth: (m.endMonth ?? "").trim(),
          country: pathwayRegionByFlag(m.flag)?.label ?? "",
        }))
        : [{ text: "", startMonth: "", endMonth: "", country: "" }],
    experienceRows:
      car.length > 0
        ? car.map((m) => ({
          ...parseCareerFromLabel(m.label),
          startMonth: (m.startMonth ?? legacyYearToStartMonth(m.year)).trim(),
          endMonth: (m.endMonth ?? "").trim(),
          country: pathwayRegionByFlag(m.flag)?.label ?? "",
        }))
        : [{ company: "", role: "", startMonth: "", endMonth: "", country: "" }],
  }
}

function deriveOriginDestination(profile: {
  educationLines: EducationEntry[]
  experienceRows: ExperienceRow[]
}): { origin: string; destination: string } {
  type Row = { start: number; end: number; ord: number; country: string }
  const rows: Row[] = []
  let ord = 0
  for (const e of profile.educationLines) {
    if (!e.text.trim() || !e.country.trim()) continue
    const sm = e.startMonth.trim()
    rows.push({
      start: milestoneTimelineSortKey(sm),
      end: milestoneEndSortKey(sm, e.endMonth),
      ord: ord++,
      country: e.country.trim(),
    })
  }
  for (const r of profile.experienceRows) {
    if ((!r.role.trim() && !r.company.trim()) || !r.country.trim()) continue
    const sm = r.startMonth.trim()
    rows.push({
      start: milestoneTimelineSortKey(sm),
      end: milestoneEndSortKey(sm, r.endMonth),
      ord: ord++,
      country: r.country.trim(),
    })
  }
  if (rows.length === 0) return { origin: "", destination: "" }
  const byStart = [...rows].sort((a, b) => (a.start !== b.start ? a.start - b.start : a.ord - b.ord))
  const byEnd = [...rows].sort((a, b) => (a.end !== b.end ? a.end - b.end : a.ord - b.ord))
  return { origin: byStart[0].country, destination: byEnd[byEnd.length - 1].country }
}

function primaryExperienceForApi(rows: ExperienceRow[]): { role: string; company: string } {
  const both = rows.find((r) => r.role.trim() && r.company.trim())
  if (both) {
    return { role: both.role.trim(), company: both.company.trim() }
  }
  const partial = rows.find((r) => r.role.trim() || r.company.trim())
  if (partial) {
    return { role: partial.role.trim(), company: partial.company.trim() }
  }
  return { role: "", company: "" }
}

function hasExperienceEntry(rows: ExperienceRow[]): boolean {
  return rows.some((r) => r.role.trim() || r.company.trim())
}

function milestonesFromProfile(profile: {
  educationLines: EducationEntry[]
  experienceRows: ExperienceRow[]
}): Milestone[] {
  const raw: Milestone[] = []
  for (const e of profile.educationLines) {
    if (!e.text.trim()) continue
    const region = pathwayRegionByLabel(e.country)
    const sm = e.startMonth.trim()
    raw.push({
      type: "education",
      label: e.text.trim(),
      startMonth: sm || undefined,
      endMonth: e.endMonth.trim() || undefined,
      year: sm || undefined,
      flag: region?.flag,
    })
  }
  for (const r of profile.experienceRows) {
    if (!r.role.trim() && !r.company.trim()) continue
    const line = [r.role.trim(), r.company.trim()].filter(Boolean).join(" @ ")
    const region = pathwayRegionByLabel(r.country)
    const sm = r.startMonth.trim()
    raw.push({
      type: "career",
      label: line || "Experience",
      startMonth: sm || undefined,
      endMonth: r.endMonth.trim() || undefined,
      year: sm || undefined,
      flag: region?.flag,
    })
  }
  return raw
    .map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const ka = milestoneTimelineSortKey(a.m.startMonth ?? a.m.year)
      const kb = milestoneTimelineSortKey(b.m.startMonth ?? b.m.year)
      return ka !== kb ? ka - kb : a.i - b.i
    })
    .map(({ m }) => m)
}

function parseStoredIdentity(raw: string): { citizen: boolean; details: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { citizen: false, details: "" }
  const parts = trimmed.split(/\s*·\s*/)
  if (parts[0] === "Citizen") {
    return { citizen: true, details: parts.slice(1).join(" · ").trim() }
  }
  return { citizen: false, details: trimmed }
}

function composeIdentityStatus(citizen: boolean, details: string): string {
  const d = details.trim()
  const segments: string[] = []
  if (citizen) segments.push("Citizen")
  if (d) segments.push(d)
  return segments.join(" · ")
}

export type MentorPathwayEditPanelProps = {
  mentorProfileId: string
  /** Standalone modal (header with 2 dots) vs embedded in public-profile wizard (parent shows 3-dot header). */
  variant: "modal" | "wizard"
  /** Wizard: 1 = form, 2 = pathway review, 3 = schedule */
  wizardStep?: 1 | 2 | 3
  onWizardStepChange?: (step: 1 | 2 | 3) => void
  /**
   * When `variant="wizard"` and false, step 3 (availability grid) is omitted; mentors edit slots on the public profile instead.
   * Modal onboarding flow still uses all three steps when true (default).
   */
  embedScheduleStep?: boolean
  /** Step 1 back: modal closes via parent; wizard goes to public step */
  onBackToPublic: () => void
  onSaved: () => void
  /** Public-profile wizard: optional fields merged into the single POST (avoids a separate PATCH that can fail first). */
  wizardPublicBundle?: {
    headline: string
    bio: string
    tags: string[]
    industry: string
    languages: string[]
  }
  /** @deprecated Prefer wizardPublicBundle; kept for callers that still PATCH before POST. */
  preSave?: () => Promise<void>
}

export function MentorPathwayEditPanel({
  mentorProfileId,
  variant,
  wizardStep,
  onWizardStepChange,
  onBackToPublic,
  onSaved,
  wizardPublicBundle,
  preSave,
  embedScheduleStep = true,
}: MentorPathwayEditPanelProps) {
  const { t } = useI18n()
  const [innerStep, setInnerStep] = useState<1 | 2 | 3>(1)
  const activeStep = variant === "wizard" && wizardStep != null ? wizardStep : innerStep
  const showScheduleStep = embedScheduleStep || variant === "modal"

  function setActiveStep(s: 1 | 2 | 3) {
    if (variant === "wizard" && onWizardStepChange) {
      onWizardStepChange(s)
    } else {
      setInnerStep(s)
    }
  }

  const [profile, setProfile] = useState({
    name: "",
    experienceRows: [{ company: "", role: "", startMonth: "", endMonth: "", country: "" }] as ExperienceRow[],
    educationLines: [{ text: "", startMonth: "", endMonth: "", country: "" }] as EducationEntry[],
    timezone: "",
    identityCitizen: false,
    identityDetails: "",
    credentialSchools: "",
    credentialCompanies: "",
    preferredMeetingPlatform: "google_meet" as "google_meet" | "zoom" | "both",
    sessionPriceDollars: "",
  })

  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [availability, setAvailability] = useState<Record<string, boolean[]>>(() =>
    createEmptyRollingDateAvailability("UTC"),
  )

  const [editLoading, setEditLoading] = useState(false)
  const [editLoadError, setEditLoadError] = useState<string | null>(null)
  const [wantStudy, setWantStudy] = useState(true)
  const [wantCareer, setWantCareer] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [listingFocusForAvailability, setListingFocusForAvailability] =
    useState<MentorFocus>("study")

  const showSchoolOfferFields = wantStudy
  const showCompanyOfferFields = wantCareer

  useEffect(() => {
    let cancelled = false
    setEditLoading(true)
    setEditLoadError(null)

    ;(async () => {
      try {
        const url = `/api/onboarding/mentor?mentorProfileId=${encodeURIComponent(mentorProfileId)}`
        const res = await fetch(url)
        const payload = await res.json().catch(() => null)
        if (!res.ok) {
          const err = payload as { error?: string } | null
          throw new Error(typeof err?.error === "string" ? err.error : "Failed to load mentor profile.")
        }
        const row = payload as Record<string, unknown>
        if (cancelled) return

        const tzAvail =
          typeof row.timezone === "string" && row.timezone.trim() !== ""
            ? row.timezone.trim()
            : getViewerIanaTimezone()
        const loadedFocus = row.mentorFocus === "career" ? "career" : "study"
        setListingFocusForAvailability(loadedFocus)
        const os = row.offersStudy
        const oc = row.offersCareer
        // Require both flags so we never zero out career when the API omits `offersCareer`.
        if (typeof os === "boolean" && typeof oc === "boolean") {
          setWantStudy(os)
          setWantCareer(oc)
        } else {
          const mf = row.mentorFocus === "career" ? "career" : "study"
          setWantStudy(mf === "study")
          setWantCareer(mf === "career")
        }
        setProfile(() => {
          const idRaw = typeof row.identityStatus === "string" ? row.identityStatus : ""
          const parsed = parseStoredIdentity(idRaw)
          const eduRaw = typeof row.education === "string" ? row.education : ""
          const roleRaw = typeof row.role === "string" ? row.role : ""
          const companyRaw = typeof row.company === "string" ? row.company : ""
          const ms = Array.isArray(row.milestones) ? (row.milestones as Milestone[]) : []
          const fromMs = milestonesToProfileEntries(ms)
          const base = {
            name: typeof row.name === "string" ? row.name : "",
            timezone: tzAvail,
            identityCitizen: parsed.citizen,
            identityDetails: parsed.details,
            credentialSchools: typeof row.credentialSchools === "string" ? row.credentialSchools : "",
            credentialCompanies: typeof row.credentialCompanies === "string" ? row.credentialCompanies : "",
            preferredMeetingPlatform: (row.preferredMeetingPlatform === "zoom"
              ? "zoom"
              : row.preferredMeetingPlatform === "both"
                ? "both"
                : "google_meet") as "google_meet" | "zoom" | "both",
            sessionPriceDollars:
              typeof row.sessionPriceCents === "number" && Number.isFinite(row.sessionPriceCents)
                ? String(row.sessionPriceCents / 100)
                : "",
          }
          if (fromMs) {
            return {
              ...base,
              experienceRows: fromMs.experienceRows,
              educationLines: fromMs.educationLines,
            }
          }
          return {
            ...base,
            experienceRows: [
              {
                company: companyRaw,
                role: roleRaw,
                startMonth: "",
                endMonth: "",
                country: "",
              },
            ] as ExperienceRow[],
            educationLines: splitEducationToLines(eduRaw),
          }
        })
        setMilestones(Array.isArray(row.milestones) ? (row.milestones as Milestone[]) : [])
        setAvailability(
          row.availability && typeof row.availability === "object"
            ? normalizeAvailabilityFromApi(row.availability as Record<string, boolean[]>, tzAvail)
            : createEmptyRollingDateAvailability(tzAvail),
        )
      } catch (e) {
        if (!cancelled) {
          setEditLoadError(e instanceof Error ? e.message : "Failed to load.")
        }
      } finally {
        if (!cancelled) setEditLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [mentorProfileId])

  const handleTimezonePick = useCallback(
    async (tz: string) => {
      const trimmed = tz.trim()
      if (!trimmed) return
      setProfile((prev) => ({ ...prev, timezone: trimmed }))
      try {
        const patchRes = await fetch("/api/onboarding/mentor", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ timezone: trimmed }),
        })
        const payload = (await patchRes.json().catch(() => ({}))) as {
          error?: string
          timezone?: string
          availability?: Record<string, boolean[]>
        }
        if (!patchRes.ok) {
          toast.error(payload.error || t("Could not update timezone.", "無法更新時區。"))
          return
        }
        const tzMerged =
          typeof payload.timezone === "string" && payload.timezone.trim() !== ""
            ? payload.timezone.trim()
            : trimmed
        setProfile((prev) => ({ ...prev, timezone: tzMerged }))
        setAvailability(
          payload.availability && typeof payload.availability === "object"
            ? normalizeAvailabilityFromApi(payload.availability, tzMerged)
            : createEmptyRollingDateAvailability(tzMerged),
        )
        toast.success(
          t(
            "Listing timezone updated. Open hours keep the same real-world times, shown in your new zone.",
            "上架時區已更新；開放時段已換算為同一實際時間，並以新時區顯示。",
          ),
        )
      } catch {
        toast.error(t("Could not update timezone.", "無法更新時區。"))
      }
    },
    [t],
  )

  const handleToggleAvailabilitySlot = useCallback((calendarDateIso: string, slot: number) => {
    setAvailability((prev) => {
      const updated = { ...prev }
      const prevDay = updated[calendarDateIso] ?? Array.from({ length: 8 }, () => false)
      updated[calendarDateIso] = [...prevDay]
      updated[calendarDateIso][slot] = !updated[calendarDateIso][slot]
      return updated
    })
  }, [])

  function canProceedForm(): boolean {
    const hasEducation = profile.educationLines.some((e) => e.text.trim())
    const hasExperience = hasExperienceEntry(profile.experienceRows)
    const monthsOk =
      profile.educationLines.every(
        (e) => !e.text.trim() || (isValidMonthField(e.startMonth) && monthRangeValid(e.startMonth, e.endMonth))
      ) &&
      profile.experienceRows.every(
        (r) =>
          (!r.role.trim() && !r.company.trim()) ||
          (isValidMonthField(r.startMonth) && monthRangeValid(r.startMonth, r.endMonth))
      )
    const rowCountriesOk =
      profile.educationLines.every((e) => !e.text.trim() || e.country.trim()) &&
      profile.experienceRows.every((r) => (!r.role.trim() && !r.company.trim()) || r.country.trim())
    const profileBasicsOk = hasEducation && hasExperience && monthsOk && rowCountriesOk
    const modesOk = wantStudy || wantCareer
    return !!(profile.name?.trim() && profileBasicsOk && modesOk)
  }

  function goToConfirm() {
    setMilestones(milestonesFromProfile(profile))
    setActiveStep(2)
  }

  async function handleSubmit() {
    setSubmitting(true)
    setSubmitError(null)
    try {
      const timezone = profile.timezone.trim() || getViewerIanaTimezone()

      if (!wantStudy && !wantCareer) {
        toast.error(
          t(
            "Choose at least one: Study or Career mentoring.",
            "請至少勾選「升學諮詢」或「求職諮詢」其一。",
          ),
        )
        setSubmitting(false)
        return
      }

      if (!profile.educationLines.some((e) => e.text.trim())) {
        toast.error(t("Add at least one education entry.", "請至少填寫一筆學歷。"))
        setSubmitting(false)
        return
      }

      if (!hasExperienceEntry(profile.experienceRows)) {
        toast.error(t("Add at least one experience entry.", "請至少填寫一筆經歷。"))
        setSubmitting(false)
        return
      }

      for (const e of profile.educationLines) {
        if (e.text.trim() && !isValidMonthField(e.startMonth)) {
          toast.error(
            t(
              "Choose a start month (YYYY-MM) for each education line.",
              "每筆學歷請選擇開始月份（YYYY-MM）。"
            )
          )
          setSubmitting(false)
          return
        }
        if (e.text.trim() && !monthRangeValid(e.startMonth, e.endMonth)) {
          toast.error(
            t(
              "Education end month must be the same or after the start month.",
              "學歷的結束月份須晚於或等於開始月份。"
            )
          )
          setSubmitting(false)
          return
        }
      }
      for (const r of profile.experienceRows) {
        if ((r.role.trim() || r.company.trim()) && !isValidMonthField(r.startMonth)) {
          toast.error(
            t(
              "Choose a start month (YYYY-MM) for each experience row.",
              "每筆經歷請選擇開始月份（YYYY-MM）。"
            )
          )
          setSubmitting(false)
          return
        }
        if ((r.role.trim() || r.company.trim()) && !monthRangeValid(r.startMonth, r.endMonth)) {
          toast.error(
            t(
              "Experience end month must be the same or after the start month.",
              "經歷的結束月份須晚於或等於開始月份。"
            )
          )
          setSubmitting(false)
          return
        }
      }

      for (const e of profile.educationLines) {
        if (e.text.trim() && !e.country.trim()) {
          toast.error(t("Select a country for each education entry.", "每筆學歷請選擇國家／地區。"))
          setSubmitting(false)
          return
        }
      }
      for (const r of profile.experienceRows) {
        if ((r.role.trim() || r.company.trim()) && !r.country.trim()) {
          toast.error(t("Select a country for each experience entry.", "每筆經歷請選擇國家／地區。"))
          setSubmitting(false)
          return
        }
      }

      const { origin, destination } = deriveOriginDestination(profile)
      if (!origin || !destination) {
        toast.error(
          t(
            "Could not determine pathway start/end from your entries. Add country and start month on each line.",
            "無法從你的填寫推算路徑起迄；請確認每筆學歷／經歷都有國家與開始月份。"
          )
        )
        setSubmitting(false)
        return
      }

      const { role: roleOut, company: companyOut } = primaryExperienceForApi(profile.experienceRows)
      const milestonesPayload = milestonesFromProfile(profile)
      const educationJoined = joinEducationLines(profile.educationLines)

      if (preSave && !wizardPublicBundle) {
        await preSave()
      }

      const mentorFociForSave: ("study" | "career")[] = []
      if (wantStudy) mentorFociForSave.push("study")
      if (wantCareer) mentorFociForSave.push("career")

      const priceRaw = profile.sessionPriceDollars.trim()
      let sessionPriceCents: number | null = null
      if (priceRaw) {
        const dollars = Number(priceRaw)
        if (!Number.isFinite(dollars) || dollars < 0 || dollars > 10000) {
          toast.error(t("Enter a session price between 0 and 10,000 USD.", "請輸入 0 到 10,000 美元之間的費用。"))
          setSubmitting(false)
          return
        }
        sessionPriceCents = Math.round(dollars * 100)
      }

      const body: Record<string, unknown> = {
        name: profile.name,
        role: roleOut,
        company: companyOut,
        education: educationJoined,
        origin,
        destination,
        timezone,
        milestones: milestonesPayload,
        availability,
        identityStatus: composeIdentityStatus(profile.identityCitizen, profile.identityDetails),
        credentialSchools: profile.credentialSchools,
        credentialCompanies: profile.credentialCompanies,
        preferredMeetingPlatform: profile.preferredMeetingPlatform,
        mentorFoci: mentorFociForSave,
        sessionPriceCents,
      }

      if (wizardPublicBundle) {
        body.headlineEn = wizardPublicBundle.headline.trim()
        body.headlineZh = wizardPublicBundle.headline.trim()
        body.bio = wizardPublicBundle.bio.trim()
        body.bioZh = wizardPublicBundle.bio.trim()
        body.industry = wizardPublicBundle.industry.trim() || "Tech"
        body.mentorLanguages = wizardPublicBundle.languages
        body.mentorTags = wizardPublicBundle.tags.map((tag) => ({
          tag,
          tagZh: null as string | null,
        }))
      }

      const response = await fetch("/api/onboarding/mentor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        const errorData = await response.json().catch(() => null)
        throw new Error(errorData?.error || "Failed to save mentor profile.")
      }
      const saved = (await response.json().catch(() => null)) as {
        missingRequestedFoci?: unknown
        warnings?: unknown
      } | null
      const missing = Array.isArray(saved?.missingRequestedFoci)
        ? (saved!.missingRequestedFoci as string[])
        : []
      if (missing.includes("career")) {
        toast.warning(
          t(
            "Career mentoring was not saved on the server (no career listing row). Check DB migration for mentor_focus, or server logs.",
            "求職諮詢未能寫入伺服器（缺少 career 公開檔列）。請確認資料庫已套用 mentor_focus 相關 migration，或查看伺服器記錄。"
          )
        )
      } else if (missing.includes("study")) {
        toast.warning(
          t(
            "Study mentoring was not saved on the server (no study listing row). Check DB migration for mentor_focus.",
            "升學諮詢未能寫入伺服器（缺少 study 公開檔列）。請確認資料庫已套用 mentor_focus 相關 migration。"
          )
        )
      }
      const warnList = Array.isArray(saved?.warnings) ? (saved!.warnings as string[]) : []
      if (warnList.length > 0 && missing.length === 0) {
        toast.warning(warnList[0]!)
      }
      toast.success(t("Profile updated.", "資料已更新。"))
      onSaved()
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Failed to save mentor profile.")
    } finally {
      setSubmitting(false)
    }
  }

  const hideChrome = variant === "wizard"

  const stepTitle =
    activeStep === 1
      ? t("Your profile", "你的資料")
      : activeStep === 2
        ? t("Your pathway", "你的路徑")
        : t("Schedule", "可預約時段")
  const stepSubtitle =
    activeStep === 1
      ? t("Update how you appear to mentees.", "更新你向學員顯示的資訊。")
      : activeStep === 2
        ? showScheduleStep
          ? t("Review your pathway milestones.", "檢視你的路徑里程碑。")
          : t(
              "Review milestones, then save. Edit open times on your public profile under Schedule a Session.",
              "確認路徑後儲存。開放時段請在公開頁「預約會談」區編輯。"
            )
        : t(
            "Toggle slots when you’re open for mentee requests. Saved with Save changes.",
            "切換願意接受預約的時段；於「儲存變更」時一併寫入。"
          )

  if (editLoading) {
    return (
      <div className="flex flex-col items-center justify-center px-8 py-24">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="mt-4 text-sm text-muted-foreground">{t("Loading your profile...", "載入你的資料…")}</p>
      </div>
    )
  }

  if (editLoadError) {
    return (
      <div className="px-8 py-12 text-center">
        <p className="text-sm text-destructive">{editLoadError}</p>
        <Button type="button" variant="outline" className="mt-6 border-border" onClick={() => onBackToPublic()}>
          {t("Close", "關閉")}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 animate-in fade-in flex-col duration-200">
      {!hideChrome && (
        <>
          <DialogTitle className="sr-only">{t("Edit mentor profile", "編輯導師資料")}</DialogTitle>
          <div className="shrink-0 border-b border-border/60 pl-8 pr-14 pt-6 pb-4">
            <StepIndicator current={Math.max(0, activeStep - 1)} total={3} />
            <p className="mt-4 text-lg font-medium text-foreground">{stepTitle}</p>
            <p className="mt-1 text-sm text-muted-foreground">{stepSubtitle}</p>
          </div>
        </>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-8 py-5">
        {activeStep === 1 && (
          <div className="space-y-5">
            <FormSection stepNumber={1} titleEn="Basic Information" titleZh="基本資訊" t={t}>
              <div>
                <Label className="text-sm text-muted-foreground">
                  {t("Preferred name", "慣用名稱")}
                  <RequiredStar />
                </Label>
                <Input
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  placeholder={t("e.g. Alex", "例：Alex")}
                  className="mt-1 border-border"
                />
              </div>
            </FormSection>

            <FormSection stepNumber={2} titleEn="Education" titleZh="學歷" star t={t}>
              <EducationHistoryFields
                lines={profile.educationLines}
                onChange={(educationLines) => setProfile({ ...profile, educationLines })}
                omitDuplicateLabel
                t={t}
              />
            </FormSection>

            <FormSection stepNumber={3} titleEn="Experience" titleZh="工作與就讀／實習經歷" star t={t}>
              <ExperienceRowsFields
                rows={profile.experienceRows}
                onChange={(experienceRows) => setProfile({ ...profile, experienceRows })}
                omitDuplicateLabel
                t={t}
              />
            </FormSection>

            <FormSection stepNumber={4} titleEn="Mentoring" titleZh="導師服務" t={t}>
              <ListingModeCheckboxes
                wantStudy={wantStudy}
                wantCareer={wantCareer}
                onStudyChange={setWantStudy}
                onCareerChange={setWantCareer}
                selectionRequired
                t={t}
              />
              <div className="mt-4 space-y-4">
                <PreferredMeetingPlatformFields
                  value={profile.preferredMeetingPlatform}
                  onChange={(preferredMeetingPlatform) =>
                    setProfile((prev) => ({ ...prev, preferredMeetingPlatform }))
                  }
                  t={t}
                />
                <div>
                  <Label className="text-sm text-muted-foreground">
                    {t("Session price (USD)", "單次會談費用（美元）")}
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="decimal"
                    value={profile.sessionPriceDollars}
                    onChange={(e) =>
                      setProfile((prev) => ({ ...prev, sessionPriceDollars: e.target.value }))
                    }
                    placeholder={t("e.g. 40", "例：40")}
                    className="mt-1 max-w-[12rem] border-border"
                  />
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    {t(
                      "Mentees see this amount and confirm payment before the request is sent. No charge is processed yet.",
                      "學員會先看到這個金額，按下付款後預約才會送出。目前不會真的扣款。",
                    )}
                  </p>
                </div>
                <OptionalProfileExtras
                  showSchoolOffers={showSchoolOfferFields}
                  showCompanyOffers={showCompanyOfferFields}
                  identityCitizen={profile.identityCitizen}
                  identityDetails={profile.identityDetails}
                  credentialSchools={profile.credentialSchools}
                  credentialCompanies={profile.credentialCompanies}
                  onPatch={(patch) =>
                    setProfile((prev) => ({
                      ...prev,
                      ...patch,
                    }))
                  }
                  t={t}
                />
              </div>
            </FormSection>
          </div>
        )}

        {activeStep === 2 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="min-w-0 rounded-lg border border-border p-4 sm:p-5">
              <PathwayTimeline milestones={milestones} variant="horizontal" />
            </div>
          </div>
        )}

        {showScheduleStep && activeStep === 3 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <p className="text-xs text-muted-foreground leading-relaxed">
              {t(
                "Toggle slots when you’re open for mentee requests. Saved together with pathway when you tap Save changes.",
                "切換願意接受預約的時段；與路徑資料在按下「儲存變更」時一併寫入。"
              )}
            </p>
            <div className="max-w-xl">
              <MentorTimezoneSetting
                value={profile.timezone.trim() || getViewerIanaTimezone()}
                onPick={handleTimezonePick}
                disabled={submitting}
              />
            </div>
            <AvailabilityGrid
              availability={availability}
              mentorTimezone={profile.timezone.trim() || getViewerIanaTimezone()}
              mentorName={profile.name.trim() || t("You", "您")}
              mentorProfileId={mentorProfileId}
              mentorFocus={listingFocusForAvailability}
              identityStatus={
                profile.identityCitizen || profile.identityDetails.trim()
                  ? composeIdentityStatus(profile.identityCitizen, profile.identityDetails)
                  : ""
              }
              credentialSchools={profile.credentialSchools}
              credentialCompanies={profile.credentialCompanies}
              mode="edit"
              onToggle={handleToggleAvailabilitySlot}
            />
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {t(
                "Tip: You can also edit availability on your public profile under Schedule a Session.",
                "提示：也可在公開頁「預約會談／Schedule a Session」區塊調整開放時段。"
              )}
            </p>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-border bg-background px-8 py-4">
        <button
          type="button"
          onClick={() => {
            if (activeStep === 1) {
              onBackToPublic()
              return
            }
            setActiveStep((activeStep === 3 ? 2 : 1) as 1 | 2 | 3)
          }}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("Back", "返回")}
        </button>
        {activeStep === 1 ? (
          <Button onClick={goToConfirm} disabled={!canProceedForm() || submitting} className="gap-1.5">
            {t("Continue", "继续")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        ) : activeStep === 2 ? (
          showScheduleStep ? (
            <Button onClick={() => setActiveStep(3)} disabled={submitting} className="gap-1.5">
              {t("Continue", "继续")}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <div className="flex items-center gap-3">
              {submitError && (
                <p className="max-w-[260px] text-right text-xs text-destructive">{submitError}</p>
              )}
              <Button onClick={() => void handleSubmit()} disabled={submitting} className="gap-1.5">
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("Saving...", "儲存中…")}
                  </>
                ) : (
                  <>
                    {t("Save changes", "儲存變更")}
                    <Check className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            </div>
          )
        ) : (
          <div className="flex items-center gap-3">
            {submitError && (
              <p className="max-w-[260px] text-right text-xs text-destructive">{submitError}</p>
            )}
            <Button onClick={() => void handleSubmit()} disabled={submitting} className="gap-1.5">
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t("Saving...", "儲存中…")}
                </>
              ) : (
                <>
                  {t("Save changes", "儲存變更")}
                  <Check className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
