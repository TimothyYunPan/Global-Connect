/** Two booking tracks: study (升學) vs career (求職). Shared availability grid; domain + stage drive templates. */

export type BookingDomainId = "study" | "career"

export const BOOKING_DOMAIN_IDS: BookingDomainId[] = ["study", "career"]

export const BOOKING_DOMAIN_LABELS: Record<BookingDomainId, { en: string; zh: string }> = {
  study: {
    en: "Study abroad / admissions",
    zh: "升學／留學諮詢",
  },
  career: {
    en: "Job search / career",
    zh: "求職／職涯諮詢",
  },
}

export type StudyBookingStageId = "exploring" | "application" | "school_choice" | "post_admission"
export type CareerBookingStageId = "exploring" | "job_search"

export type BookingStageId = StudyBookingStageId | CareerBookingStageId

export const BOOKING_STAGES_BY_DOMAIN: Record<BookingDomainId, readonly string[]> = {
  study: ["exploring", "application", "school_choice", "post_admission"],
  career: ["exploring", "job_search"],
}

export function defaultBookingDomain(): BookingDomainId {
  return "study"
}

export function defaultBookingStageForDomain(domain: BookingDomainId): string {
  return BOOKING_STAGES_BY_DOMAIN[domain][0]
}

export function isBookingDomain(value: string): value is BookingDomainId {
  return value === "study" || value === "career"
}

export function isValidBooking(domain: BookingDomainId, stage: string): boolean {
  return (BOOKING_STAGES_BY_DOMAIN[domain] as readonly string[]).includes(stage)
}

/** Labels for stages (exploring appears in both domains but same label). */
export const BOOKING_STAGE_LABELS: Record<
  BookingStageId,
  { en: string; zh: string }
> = {
  exploring: {
    en: "Exploring — not sure yet",
    zh: "初步了解／尚在探索",
  },
  application: {
    en: "Application phase",
    zh: "申請階段",
  },
  school_choice: {
    en: "School shortlist phase",
    zh: "選校階段",
  },
  post_admission: {
    en: "After admission — pre-departure",
    zh: "錄取後／出國前準備",
  },
  job_search: {
    en: "Active job search",
    zh: "求職進行中",
  },
}

type Line = { en: string; zh: string }

/** Fill-in lines; each `en` / `zh` ends with colon + space for typing. */
export const BOOKING_TEMPLATES: {
  study: Record<StudyBookingStageId, Line[]>
  career: Record<CareerBookingStageId, Line[]>
} = {
  study: {
    exploring: [
      { en: "Current situation (school / job / gap year / other): ", zh: "目前狀態（就學／在職／Gap／其他）: " },
      { en: "Countries or regions you’re considering: ", zh: "正在考慮的國家或地區: " },
      { en: "Rough timeline (e.g. target intake year, application cycle): ", zh: "大致時間軸（例如目標入學年、申請季）: " },
      { en: "What you want from this chat (top 1–3 questions): ", zh: "希望這次對談協助什麼（最想問的 1–3 件事）: " },
      { en: "Biggest uncertainty or anxiety right now: ", zh: "目前最卡或最擔心的一點: " },
      { en: "Anything else (links, constraints): ", zh: "其他補充（連結、限制條件等）: " },
    ],
    application: [
      { en: "Highest degree (school / major / degree / grad or expected): ", zh: "最高學歷（學校／科系／學位／已畢業或預計畢業）: " },
      { en: "GPA and grading scale you use (e.g. 3.7/4.0): ", zh: "GPA 或成績說明（例：3.7/4.0）: " },
      { en: "TOEFL / IELTS score: ", zh: "托福／雅思分數: " },
      { en: "GRE / GMAT score: ", zh: "GRE／GMAT 分數: " },
      { en: "Work / internship (company, title): ", zh: "工作／實習（公司、職稱）: " },
      { en: "Standout experience: ", zh: "亮點經歷: " },
      { en: "Program type you’re applying to (e.g. CS MS, MBA, PhD area): ", zh: "申請方向或學位類型（例：CS 碩士、MBA、博士領域）: " },
      { en: "Resume / CV link (Google Drive, Notion, etc.): ", zh: "履歷或 CV 連結（Google Drive、Notion 等）: " },
      { en: "Other materials link (portfolio, writing sample if any): ", zh: "其他檔案連結（作品集、Writing sample 等，若適用）: " },
      { en: "Anything else we should know: ", zh: "其他希望導師知道的背景: " },
    ],
    school_choice: [
      { en: "Programs or schools on your shortlist (name + link if possible): ", zh: "目前清單上的校系／項目（名稱＋連結若可）: " },
      { en: "Criteria you care about most (rank, location, cost, cohort, visa…): ", zh: "選校時最在乎的條件（排名、地點、花費、班型、簽證等）: " },
      { en: "Programs you already ruled out and why: ", zh: "已經排除的選項與原因: " },
      { en: "Trade-off you’re stuck on (pick one dilemma): ", zh: "目前最糾結的取捨（寫一組兩難即可）: " },
      { en: "Scholarship / funding needs (if any): ", zh: "獎學金或預算需求（若有的話）: " },
      { en: "Deadline or decision timeline you’re facing: ", zh: "必須做決定的時間點或截止日: " },
      { en: "Anything else: ", zh: "其他補充: " },
    ],
    post_admission: [
      { en: "School & program you’ll attend: ", zh: "即將入學的學校與項目: " },
      { en: "Course planning questions (credits, tracks, electives): ", zh: "選課或修課規劃上的問題: " },
      { en: "Housing plan (on-campus / off-campus / undecided): ", zh: "住宿規劃（校內／校外／尚未決定）: " },
      { en: "Visa timeline or concerns: ", zh: "簽證時程或疑慮: " },
      { en: "Insurance, banking, phone — what you still need to sort: ", zh: "保險、開戶、電話卡等尚未處理的項目: " },
      { en: "What you want to prioritize before departure: ", zh: "出發前最想先完成的幾件事: " },
      { en: "Anything else: ", zh: "其他補充: " },
    ],
  },
  career: {
    exploring: [
      { en: "Current role or student status: ", zh: "目前身分（在職／應屆／就學中等）: " },
      { en: "Roles or industries you’re curious about: ", zh: "想了解的職務類型或產業方向: " },
      { en: "Geography (countries/cities, remote preference): ", zh: "期望地點（國家／城市、可否遠端）: " },
      { en: "Timeline (when you hope to move jobs or graduate): ", zh: "時間軸（預計轉職／畢業後多久內）: " },
      { en: "What you want from this chat (top 1–3 questions): ", zh: "希望這次對談協助什麼（最想問的 1–3 件事）: " },
      { en: "Biggest uncertainty right now: ", zh: "目前最想釐清的一點: " },
      { en: "Anything else: ", zh: "其他補充: " },
    ],
    job_search: [
      { en: "Target role & seniority (e.g. new grad SWE, 3yr PM): ", zh: "目標職位與年資（例：應屆 SWE、資深 PM）: " },
      { en: "Location & format (country/city, onsite / hybrid / remote): ", zh: "地點與型態（國家／城市、實體／混合／遠端）: " },
      { en: "Visa / work authorization situation (if relevant): ", zh: "簽證或工作許可狀況（若適用）: " },
      { en: "Where you are in the funnel (CV, applying, OA, interviews, offers): ", zh: "求職進度（履歷、投遞、測驗、面試、offer 階段）: " },
      { en: "Resume / portfolio / LinkedIn links: ", zh: "履歷、作品集、LinkedIn 等連結: " },
      { en: "Target companies or industries (dream + realistic): ", zh: "心儀公司或產業（夢幻清單＋務實清單）: " },
      { en: "Salary / level expectation (range if comfortable): ", zh: "期望薪資或職級（若願意填範圍）: " },
      { en: "Blockers (referrals, interviews, negotiation, etc.): ", zh: "目前卡關（內推、面試、談薪等）: " },
      { en: "Questions for this mentor: ", zh: "想請教導師的具體問題: " },
      { en: "Anything else: ", zh: "其他補充: " },
    ],
  },
}

export function getTemplateLines(domain: BookingDomainId, stage: string): Line[] {
  if (!isValidBooking(domain, stage)) return []
  if (domain === "study") {
    return BOOKING_TEMPLATES.study[stage as StudyBookingStageId] ?? []
  }
  return BOOKING_TEMPLATES.career[stage as CareerBookingStageId] ?? []
}

/** @deprecated use isValidBooking + domain; kept for loose checks */
export function isBookingStageId(value: string): value is BookingStageId {
  const set = new Set<string>([
    ...BOOKING_STAGES_BY_DOMAIN.study,
    ...BOOKING_STAGES_BY_DOMAIN.career,
  ])
  return set.has(value)
}

/** Legacy rows or clients that only send `booking_stage`: map to a domain. */
export function inferBookingDomainFromStage(stage: string): BookingDomainId {
  return stage === "job_search" ? "career" : "study"
}
