"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { StepIndicator } from "@/components/mentor-onboarding-fields"
import { MentorPathwayEditPanel } from "@/components/mentor-pathway-edit-panel"
import {
  INDUSTRIES,
  INDUSTRIES_ZH,
  LANGUAGES,
  LANGUAGES_ZH,
  type Mentor,
} from "@/lib/data"
import { useI18n } from "@/lib/i18n"

function headlineDraftFromMentor(m: Mentor): string {
  const title = ((m.title ?? "").trim() || (m.titleZh ?? "").trim()).trim()
  return title
}

export type MentorProfileEditDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mentorProfileId: string
  mentor: Mentor | null
  onSaved: () => void | Promise<void>
}

export function MentorProfileEditDialog({
  open,
  onOpenChange,
  mentorProfileId,
  mentor,
  onSaved,
}: MentorProfileEditDialogProps) {
  const { t } = useI18n()
  /** 0 = public listing fields, 1–2 = pathway editor (same sub-steps as standalone pathway panel). */
  const [wizardStep, setWizardStep] = useState(0)
  const [headline, setHeadline] = useState("")
  const [bio, setBio] = useState("")
  const [tagsInput, setTagsInput] = useState("")
  const [industry, setIndustry] = useState(INDUSTRIES[0])
  const [langs, setLangs] = useState<string[]>([])
  const [preferredMeetingPlatform, setPreferredMeetingPlatform] = useState<
    "google_meet" | "zoom"
  >("google_meet")

  useEffect(() => {
    if (!open) return
    setWizardStep(0)
  }, [open])

  useEffect(() => {
    if (!open || !mentor) return
    setHeadline(headlineDraftFromMentor(mentor))
    const aboutSingle = mentor.bio?.trim() || mentor.bioZh?.trim() || ""
    setBio(aboutSingle)
    const mergedTags = Array.from(new Set([...mentor.tags, ...mentor.tagsZh].filter(Boolean)))
    setTagsInput(mergedTags.join(", "))
    const ind = mentor.industry?.trim()
    setIndustry(ind && ind.length > 0 ? ind : INDUSTRIES[0])
    const known = mentor.languages.filter((l) => LANGUAGES.includes(l))
    setLangs(known)
    setPreferredMeetingPlatform(
      mentor.preferredMeetingPlatform === "zoom" ? "zoom" : "google_meet"
    )
  }, [open, mentor])

  const industryOptions = useMemo(() => {
    const out = [...INDUSTRIES]
    const fromMentor = mentor?.industry?.trim()
    if (fromMentor && !out.includes(fromMentor)) out.push(fromMentor)
    const cur = industry.trim()
    if (cur && !out.includes(cur)) out.push(cur)
    return out
  }, [mentor?.industry, industry])

  function toggleLang(lang: string) {
    setLangs((prev) =>
      prev.includes(lang) ? prev.filter((x) => x !== lang) : [...prev, lang]
    )
  }

  const headerTitle =
    wizardStep === 0
      ? t("Public profile", "公開資料")
      : wizardStep === 1
        ? t("Your profile", "你的資料")
        : t("Your pathway", "你的路徑")

  const headerSubtitle =
    wizardStep === 0
      ? t(
          "Headline, about, expertise, industry, and languages are saved with your pathway on the last step.",
          "抬頭、介紹、專長、產業與語言將與路徑在最後一步一併儲存；開放時段請到公開頁「預約會談」編輯。"
        )
      : wizardStep === 1
        ? t("Update education and experience for your pathway.", "更新學歷與經歷以組成路徑。")
        : t(
            "Review milestones, then tap Save changes. Edit open times on your public profile under Schedule a Session.",
            "確認路徑里程碑後按「儲存變更」。開放時段請在公開頁「預約會談」區調整。"
          )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-border/60 px-6 pt-6 pb-4">
          <DialogTitle className="sr-only">{t("Edit profile", "編輯個人資料")}</DialogTitle>
          <StepIndicator current={wizardStep} total={3} />
          <p className="mt-4 text-lg font-medium text-foreground">{headerTitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">{headerSubtitle}</p>
        </DialogHeader>

        {wizardStep === 0 && (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-headline">{t("Headline", "抬頭／一句話介紹")}</Label>
                  <Input
                    id="wiz-headline"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={t(
                      "e.g. Product Manager @ Stripe — visa & hiring",
                      "例：產品經理 @ Stripe — 簽證與求職"
                    )}
                    className="border-border text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-about">{t("About", "關於")}</Label>
                  <Textarea
                    id="wiz-about"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={5}
                    className="border-border text-sm leading-relaxed"
                    placeholder={t("Tell mentees what you offer…", "告訴學員你能提供什麼協助…")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-tags">{t("Expertise", "專長")}</Label>
                  <Input
                    id="wiz-tags"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    className="border-border text-sm"
                    placeholder={t(
                      "admissions, visa, PM — comma-separated",
                      "申請、簽證、產品 — 請用逗號分隔"
                    )}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("Industry", "行業")}</Label>
                  <Select value={industry} onValueChange={setIndustry}>
                    <SelectTrigger className="w-full border-border text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {industryOptions.map((opt) => {
                        const i = INDUSTRIES.indexOf(opt)
                        const label = i >= 0 ? t(opt, INDUSTRIES_ZH[i]!) : opt
                        return (
                          <SelectItem key={opt} value={opt}>
                            {label}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("Preferred languages", "偏好語言")}</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {LANGUAGES.map((lang, idx) => (
                      <label
                        key={lang}
                        className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
                      >
                        <Checkbox
                          checked={langs.includes(lang)}
                          onCheckedChange={() => toggleLang(lang)}
                        />
                        <span>{t(lang, LANGUAGES_ZH[idx]!)}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>{t("Preferred meeting platform", "偏好會議平台")}</Label>
                  <Select
                    value={preferredMeetingPlatform}
                    onValueChange={(value) =>
                      setPreferredMeetingPlatform(
                        value === "zoom" ? "zoom" : "google_meet"
                      )
                    }
                  >
                    <SelectTrigger className="w-full border-border text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="google_meet">
                        {t("Google Meet", "Google Meet")}
                      </SelectItem>
                      <SelectItem value="zoom">{t("Zoom", "Zoom")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <DialogFooter className="shrink-0 gap-2 border-t border-border/60 px-6 py-4 sm:gap-0">
              <Button
                type="button"
                variant="ghost"
                className="font-normal"
                onClick={() => onOpenChange(false)}
              >
                {t("Cancel", "取消")}
              </Button>
              <Button type="button" onClick={() => setWizardStep(1)}>
                {t("Continue", "繼續")}
              </Button>
            </DialogFooter>
          </>
        )}

        {wizardStep >= 1 && (
          <MentorPathwayEditPanel
            mentorProfileId={mentorProfileId}
            variant="wizard"
            embedScheduleStep={false}
            wizardStep={wizardStep === 1 ? 1 : 2}
            onWizardStepChange={(s) => setWizardStep(s)}
            onBackToPublic={() => setWizardStep(0)}
            wizardPublicBundle={{
              headline,
              bio,
              tags: tagsInput
                .split(",")
                .map((s) => s.trim())
                .filter((s) => s.length > 0),
              industry,
              languages: langs,
              preferredMeetingPlatform,
            }}
            onSaved={async () => {
              await onSaved()
              onOpenChange(false)
              setWizardStep(0)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
