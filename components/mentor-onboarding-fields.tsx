"use client"

import { useId, type ReactNode } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { PATHWAY_REGIONS } from "@/lib/data"

export type EducationEntry = { text: string; startMonth: string; endMonth: string; country: string }

export type ExperienceRow = {
  company: string
  role: string
  startMonth: string
  endMonth: string
  country: string
}

export function RequiredStar() {
  return (
    <span className="text-muted-foreground" aria-hidden>
      {" "}
      *
    </span>
  )
}

/** Required — shown before optional creds so it isn’t grouped under “Optional”. */
export function PreferredMeetingPlatformFields(props: {
  value: "google_meet" | "zoom" | "both"
  onChange: (v: "google_meet" | "zoom" | "both") => void
  t: (en: string, zh: string) => string
}) {
  const { value, onChange, t } = props
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">
        {t("Preferred meeting platform", "偏好會議平台")}
        <RequiredStar />
      </Label>
      <Select
        value={value}
        onValueChange={(v) =>
          onChange(v === "zoom" ? "zoom" : v === "both" ? "both" : "google_meet")
        }
      >
        <SelectTrigger className="border-border w-full min-w-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="google_meet">{t("Google Meet", "Google Meet")}</SelectItem>
          <SelectItem value="zoom">{t("Zoom", "Zoom")}</SelectItem>
          <SelectItem value="both">
            {t("Either — Google Meet or Zoom", "皆可（Google Meet 或 Zoom，擇一）")}
          </SelectItem>
        </SelectContent>
      </Select>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        {value === "both"
          ? t(
              "Mentees may submit either a Google Meet or a Zoom link when booking.",
              "學員預約時可擇一提供 Google Meet 或 Zoom 的有效連結。",
            )
          : t(
              "Mentees will be required to provide a valid link for this platform when booking.",
              "學員預約時會被要求提供此平台的有效連結。",
            )}
      </p>
    </div>
  )
}

export function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= current ? "bg-foreground" : "bg-border"
            }`}
        />
      ))}
    </div>
  )
}

export function ListingModeCheckboxes(props: {
  wantStudy: boolean
  wantCareer: boolean
  onStudyChange: (v: boolean) => void
  onCareerChange: (v: boolean) => void
  /** Show required asterisk — at least one of Study / Career must be selected to save. */
  selectionRequired?: boolean
  t: (en: string, zh: string) => string
}) {
  const { wantStudy, wantCareer, onStudyChange, onCareerChange, selectionRequired, t } = props
  const uid = useId()
  const studyId = `${uid}-want-study`
  const careerId = `${uid}-want-career`
  return (
    <div className="space-y-3 rounded-md border border-border bg-secondary/20 p-3">
      <Label className="text-sm font-medium text-foreground">
        {t(
          "Services you’re open to offering (pick at least one; you can choose both)",
          "願意提供的服務（至少選一項；可複選升學與求職）",
        )}
        {selectionRequired ? <RequiredStar /> : null}
      </Label>
      <p className="text-xs text-muted-foreground leading-relaxed">
        {t(
          "Unchecked means you are not offering that track on Discover.",
          "未勾選表示不提供該類諮詢／不在 Discover 上架該項目。",
        )}
      </p>
      <div className="space-y-2.5">
        <div className="flex items-center gap-2.5">
          <Checkbox
            id={studyId}
            checked={wantStudy}
            onCheckedChange={(v) => onStudyChange(v === true)}
          />
          <Label htmlFor={studyId} className="cursor-pointer text-sm font-normal leading-snug">
            {t("Study / admissions mentoring", "升學／留學諮詢")}
          </Label>
        </div>
        <div className="flex items-center gap-2.5">
          <Checkbox
            id={careerId}
            checked={wantCareer}
            onCheckedChange={(v) => onCareerChange(v === true)}
          />
          <Label htmlFor={careerId} className="cursor-pointer text-sm font-normal leading-snug">
            {t("Career / job search mentoring", "求職／職涯諮詢")}
          </Label>
        </div>
      </div>
    </div>
  )
}

export function FormSection(props: {
  stepNumber: 1 | 2 | 3 | 4
  titleEn: string
  titleZh: string
  children: ReactNode
  t: (en: string, zh: string) => string
  /** Required field indicator — gray asterisk only. */
  star?: boolean
}) {
  const { stepNumber, titleEn, titleZh, children, t, star } = props
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">
        <span className="text-muted-foreground">{stepNumber}</span>
        {" · "}
        <span>{t(titleEn, titleZh)}</span>
        {star && (
          <span className="text-muted-foreground" aria-hidden>
            {" "}
            *
          </span>
        )}
      </h3>
      <div className="space-y-2">{children}</div>
    </section>
  )
}

export function EducationHistoryFields(props: {
  lines: EducationEntry[]
  onChange: (lines: EducationEntry[]) => void
  /** When parent shows a section title (e.g. “2 Education”), hide the duplicate field label. */
  omitDuplicateLabel?: boolean
  t: (en: string, zh: string) => string
}) {
  const { lines, onChange, omitDuplicateLabel, t } = props
  const patchRow = (index: number, patch: Partial<EducationEntry>) => {
    const next = lines.map((row, i) => (i === index ? { ...row, ...patch } : row))
    onChange(next)
  }
  return (
    <div className="space-y-2">
      {!omitDuplicateLabel && (
        <Label className="text-sm text-muted-foreground">
          {t("Education history", "學歷／教育經歷")}
          <RequiredStar />
        </Label>
      )}
      <p className="text-[10px] text-muted-foreground leading-relaxed">
        {t(
          "Each row: school / program, start month (and optional end month), and location. Pathway order follows start month; flags appear when the country changes.",
          "每一列：學校／項目、開始月份（可填結束月）、所在地；路徑依開始月份排序，國旗僅在國家／地區變更時顯示。"
        )}
      </p>
      <div className="space-y-4">
        {lines.map((line, i) => (
          <div
            key={i}
            className="space-y-3 rounded-lg border border-border/60 bg-secondary/10 p-3 sm:p-4"
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <Label className="text-xs text-muted-foreground">{t("School / program", "學校／項目")}</Label>
                <Input
                  value={line.text}
                  onChange={(e) => patchRow(i, { text: e.target.value })}
                  placeholder={t(
                    "e.g. Meng CS, Cornell Tech",
                    "例：Cornell Tech 資工碩士"
                  )}
                  className="border-border w-full min-w-0"
                />
              </div>
              {lines.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-muted-foreground"
                  onClick={() => onChange(lines.filter((_, j) => j !== i))}
                  aria-label={t("Remove row", "移除此列")}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">{t("Start month", "開始月份")}</Label>
                <Input
                  type="month"
                  value={line.startMonth}
                  onChange={(e) => patchRow(i, { startMonth: e.target.value })}
                  className="border-border w-full tabular-nums"
                  aria-label={t("Start month", "開始月份")}
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">{t("End month (optional)", "結束月份（選填）")}</Label>
                <Input
                  type="month"
                  value={line.endMonth}
                  onChange={(e) => patchRow(i, { endMonth: e.target.value })}
                  className="border-border w-full tabular-nums"
                  aria-label={t("End month", "結束月份")}
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">{t("Country / region", "國家／地區")}</Label>
                <Select
                  value={line.country || undefined}
                  onValueChange={(val) => patchRow(i, { country: val })}
                >
                  <SelectTrigger className="border-border w-full min-w-0">
                    <SelectValue
                      placeholder={t(
                        "Choose where you studied (e.g. Taiwan)",
                        "選擇就讀國家／地區（例：台灣）"
                      )}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {PATHWAY_REGIONS.map((r) => (
                      <SelectItem key={r.label} value={r.label}>
                        {r.flag} {t(r.label, r.labelZh)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="border-border"
        onClick={() => onChange([...lines, { text: "", startMonth: "", endMonth: "", country: "" }])}
      >
        <Plus className="mr-1.5 h-3.5 w-3.5" />
        {t("Add education", "新增學歷")}
      </Button>
    </div>
  )
}

export function ExperienceRowsFields(props: {
  rows: ExperienceRow[]
  onChange: (rows: ExperienceRow[]) => void
  omitDuplicateLabel?: boolean
  t: (en: string, zh: string) => string
}) {
  const { rows, onChange, omitDuplicateLabel, t } = props
  const patchRow = (index: number, patch: Partial<ExperienceRow>) => {
    const next = rows.map((row, i) => (i === index ? { ...row, ...patch } : row))
    onChange(next)
  }
  return (
    <div className="space-y-2">
      {!omitDuplicateLabel && (
        <Label className="text-sm text-muted-foreground">
          {t("Work & study experience", "工作與就讀／實習")}
          <RequiredStar />
        </Label>
      )}
      <p className="text-[10px] text-muted-foreground leading-relaxed">
        {t(
          "Each row: employer or school, your title, start month of this stretch (optional end month), and country. Pathway order follows start month.",
          "每一列：任職或就讀單位、職稱、此段經歷開始月份（可填結束月）、所在地；路徑依開始月份排序。"
        )}
      </p>
      <div className="space-y-4">
        {rows.map((row, i) => (
          <div
            key={i}
            className="space-y-3 rounded-lg border border-border/60 bg-secondary/10 p-3 sm:p-4"
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">{t("Company / school", "公司／學校")}</Label>
                  <Input
                    value={row.company}
                    onChange={(e) => patchRow(i, { company: e.target.value })}
                    placeholder={t(
                      "e.g. Google",
                      "例：Google"
                    )}
                    className="border-border w-full min-w-0"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">{t("Role", "職稱／身分")}</Label>
                  <Input
                    value={row.role}
                    onChange={(e) => patchRow(i, { role: e.target.value })}
                    placeholder={t(
                      "e.g. Software Engineer",
                      "例：軟體工程師"
                    )}
                    className="border-border w-full min-w-0"
                  />
                </div>
              </div>
              {rows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-1 shrink-0 text-muted-foreground"
                  onClick={() => onChange(rows.filter((_, j) => j !== i))}
                  aria-label={t("Remove row", "移除此列")}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">{t("Start month", "開始月份")}</Label>
                <Input
                  type="month"
                  value={row.startMonth}
                  onChange={(e) => patchRow(i, { startMonth: e.target.value })}
                  className="border-border w-full tabular-nums"
                  aria-label={t("Start month for this entry", "此筆經歷開始月份")}
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">{t("End month (optional)", "結束月份（選填）")}</Label>
                <Input
                  type="month"
                  value={row.endMonth}
                  onChange={(e) => patchRow(i, { endMonth: e.target.value })}
                  className="border-border w-full tabular-nums"
                  aria-label={t("End month for this entry", "此筆經歷結束月份")}
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">{t("Country / region", "國家／地區")}</Label>
                <Select
                  value={row.country || undefined}
                  onValueChange={(val) => patchRow(i, { country: val })}
                >
                  <SelectTrigger className="border-border w-full min-w-0">
                    <SelectValue
                      placeholder={t(
                        "Choose country for this role (e.g. USA)",
                        "選擇此段經歷所在地（例：美國）"
                      )}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {PATHWAY_REGIONS.map((r) => (
                      <SelectItem key={r.label} value={r.label}>
                        {r.flag} {t(r.label, r.labelZh)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="border-border"
        onClick={() => onChange([...rows, { company: "", role: "", startMonth: "", endMonth: "", country: "" }])}
      >
        <Plus className="mr-1.5 h-3.5 w-3.5" />
        {t("Add experience", "新增經歷")}
      </Button>
    </div>
  )
}

export function OptionalProfileExtras(props: {
  showSchoolOffers: boolean
  showCompanyOffers: boolean
  identityCitizen: boolean
  identityDetails: string
  credentialSchools: string
  credentialCompanies: string
  onPatch: (
    patch: Partial<{
      identityCitizen: boolean
      identityDetails: string
      credentialSchools: string
      credentialCompanies: string
    }>
  ) => void
  t: (en: string, zh: string) => string
}) {
  const {
    showSchoolOffers,
    showCompanyOffers,
    identityCitizen,
    identityDetails,
    credentialSchools,
    credentialCompanies,
    onPatch,
    t,
  } = props
  const uid = useId()
  const citizenId = `${uid}-citizen`

  return (
    <div className="rounded-md border border-border bg-secondary/30 px-3 py-3 space-y-3">
      <p className="text-[11px] font-medium text-foreground">
        {t("Optional — helps mentees facing similar choices", "選填 — 幫助遇到類似抉擇的學員")}
      </p>
      <p className="text-[10px] text-muted-foreground leading-relaxed">
        {t(
          "Share admits or job offers you weighed; mentees preparing for similar forks can ask smarter questions.",
          "可寫你曾拿到的入學錄取、工作 offer 或猶豫過的選項；正在面對類似情境的人能更快對症提問。"
        )}
      </p>

      <div className="space-y-1.5">
        <div className="flex items-start gap-2.5">
          <Checkbox
            id={citizenId}
            checked={identityCitizen}
            onCheckedChange={(v) => onPatch({ identityCitizen: v === true })}
            className="mt-0.5"
          />
          <Label htmlFor={citizenId} className="cursor-pointer text-xs font-normal leading-snug">
            {t(
              "I am a citizen of my destination country (or equivalent)",
              "我是目的地國公民（或同等身分）"
            )}
          </Label>
        </div>
        <Label className="text-[10px] text-muted-foreground">
          {t("Optional — visa, work authorization, other context", "選填 — 簽證、工作許可或其他補充")}
        </Label>
        <Textarea
          value={identityDetails}
          onChange={(e) => onPatch({ identityDetails: e.target.value })}
          placeholder={t(
            "e.g. H-1B; STEM OPT; green card pending…",
            "例：H-1B、STEM OPT、綠卡申請中等…"
          )}
          className="border-border min-h-[64px] text-sm"
          rows={2}
        />
      </div>

      {showSchoolOffers && (
        <div>
          <Label className="text-xs text-muted-foreground">
            {t(
              "School admits & programs you weighed (study)",
              "曾錄取／考慮過的學校或入學選項（升學）"
            )}
          </Label>
          <Textarea
            value={credentialSchools}
            onChange={(e) => onPatch({ credentialSchools: e.target.value })}
            placeholder={t(
              "Offers you received, programs you chose between…",
              "拿到的錄取、曾猶豫的志願組合…"
            )}
            className="mt-1 border-border min-h-[64px] text-sm"
            rows={2}
          />
        </div>
      )}

      {showCompanyOffers && (
        <div>
          <Label className="text-xs text-muted-foreground">
            {t(
              "Company offers & roles you weighed (career)",
              "曾拿到的 offer 或考慮過的職缺（求職）"
            )}
          </Label>
          <Textarea
            value={credentialCompanies}
            onChange={(e) => onPatch({ credentialCompanies: e.target.value })}
            placeholder={t(
              "Offers, competing packages, teams you chose between…",
              "拿到的 offer、比較過的 package 或團隊…"
            )}
            className="mt-1 border-border min-h-[64px] text-sm"
            rows={2}
          />
        </div>
      )}
    </div>
  )
}
