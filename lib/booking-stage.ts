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
export type CareerBookingStageId =
  | "exploring"
  | "career_switch"
  | "applying"
  | "interviewing"
  | "offer_compare"

/** Stored on older appointments before career stages were split. Still labeled, not offered in the picker. */
export type LegacyCareerBookingStageId = "job_search"

export type BookingStageId = StudyBookingStageId | CareerBookingStageId | LegacyCareerBookingStageId

export const BOOKING_STAGES_BY_DOMAIN: Record<BookingDomainId, readonly string[]> = {
  study: ["exploring", "application", "school_choice", "post_admission"],
  career: ["exploring", "career_switch", "applying", "interviewing", "offer_compare"],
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
  if (domain === "career" && stage === "job_search") return true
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
  career_switch: {
    en: "Career switch in progress",
    zh: "正在轉職",
  },
  applying: {
    en: "Applying",
    zh: "投遞履歷中",
  },
  interviewing: {
    en: "Interviewing",
    zh: "面試中",
  },
  offer_compare: {
    en: "Comparing offers",
    zh: "比較 offer",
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
    career_switch: [
      { en: "Current role (title, company, how long): ", zh: "目前職位（職稱、公司、做了多久）: " },
      { en: "Role or industry you want to move into: ", zh: "想轉去的職務或產業: " },
      { en: "Why you’re switching: ", zh: "為什麼想轉: " },
      { en: "Skills or experience you still need: ", zh: "還缺的技能或經歷: " },
      { en: "Timeline for the move: ", zh: "預計轉職的時間: " },
      { en: "Questions for this mentor: ", zh: "想請教導師的具體問題: " },
      { en: "Anything else: ", zh: "其他補充: " },
    ],
    applying: [
      { en: "Target role & seniority: ", zh: "目標職位與年資: " },
      { en: "Location & format (country/city, onsite / hybrid / remote): ", zh: "地點與型態（國家／城市、實體／混合／遠端）: " },
      { en: "Visa / work authorization situation (if relevant): ", zh: "簽證或工作許可狀況（若適用）: " },
      { en: "Resume / portfolio / LinkedIn links: ", zh: "履歷、作品集、LinkedIn 等連結: " },
      { en: "Where you’ve applied, and any responses so far: ", zh: "已經投了哪些、目前有沒有回音: " },
      { en: "Target companies or industries: ", zh: "心儀公司或產業: " },
      { en: "Questions for this mentor: ", zh: "想請教導師的具體問題: " },
      { en: "Anything else: ", zh: "其他補充: " },
    ],
    interviewing: [
      { en: "Company, role, and which round you’re in: ", zh: "公司、職位、目前第幾輪: " },
      { en: "Interview format (coding, system design, behavioral, case…): ", zh: "面試形式（程式、系統設計、行為、案例等）: " },
      { en: "What’s coming up next, and when: ", zh: "下一關是什麼、什麼時候: " },
      { en: "Where you feel least prepared: ", zh: "目前最沒把握的部分: " },
      { en: "Questions for this mentor: ", zh: "想請教導師的具體問題: " },
      { en: "Anything else: ", zh: "其他補充: " },
    ],
    offer_compare: [
      { en: "Offers you’re comparing (company, role, level): ", zh: "正在比較的 offer（公司、職位、職級）: " },
      { en: "Comp and level, if you’re comfortable sharing a range: ", zh: "薪資與職級（若願意填範圍）: " },
      { en: "Location, visa, and start-date constraints: ", zh: "地點、簽證、到職時間的限制: " },
      { en: "The trade-off you’re stuck on: ", zh: "目前最糾結的取捨: " },
      { en: "Decision deadline: ", zh: "必須決定的期限: " },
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
  if (value === "job_search") return true
  const set = new Set<string>([
    ...BOOKING_STAGES_BY_DOMAIN.study,
    ...BOOKING_STAGES_BY_DOMAIN.career,
  ])
  return set.has(value)
}

/** Legacy rows or clients that only send `booking_stage`: map to a domain. */
export function inferBookingDomainFromStage(stage: string): BookingDomainId {
  if (
    stage === "job_search" ||
    stage === "career_switch" ||
    stage === "applying" ||
    stage === "interviewing" ||
    stage === "offer_compare"
  ) {
    return "career"
  }
  return "study"
}
