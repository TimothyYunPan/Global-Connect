import { usaDemoMentors } from "./demo-usa-mentors.mjs"

export interface Milestone {
  type: "origin" | "education" | "destination" | "career"
  label: string
  flag?: string
  /** Legacy single field; prefer `startMonth` when present. */
  year?: string
  /** Timeline start month `YYYY-MM` (sort / pathway order). */
  startMonth?: string
  /** Optional end month `YYYY-MM` (inclusive). */
  endMonth?: string
}

/** Discover listing: admissions vs career mentoring (separate `mentor_profiles` rows). */
export type MentorFocus = "study" | "career"

export interface Mentor {
  id: string
  /** Account that owns this listing. Study and career rows share one id. */
  profileId?: string
  name: string
  nameZh: string
  avatar: string
  title: string
  titleZh: string
  company: string
  bio: string
  bioZh: string
  origin: string
  originFlag: string
  destination: string
  destinationFlag: string
  industry: string
  languages: string[]
  tags: string[]
  tagsZh: string[]
  milestones: Milestone[]
  /** Rolling 2-week grid: keys are `yyyy-MM-dd` (mentor TZ); or legacy demo data keyed by weekday. */
  availability: Record<string, boolean[]>
  timezone: string
  rating: number
  sessions: number
  active: boolean
  verified: boolean
  mentorFocus: MentorFocus
  /** Optional background for mentee questions (from DB). */
  identityStatus?: string | null
  credentialSchools?: string | null
  credentialCompanies?: string | null
  /**
   * Public profile only: merged from the study listing row (Discover / Explore → Study).
   * When set, the mentor page shows school credentials regardless of URL listing id.
   */
  publicStudyCredentialSchools?: string | null
  /**
   * Public profile only: merged from the career listing row (Discover / Explore → Job).
   */
  publicCareerCredentialCompanies?: string | null
  /** Mentor's preferred meeting platform for booking links (`both` = either Meet or Zoom). */
  preferredMeetingPlatform?: "google_meet" | "zoom" | "both" | null
  /**
   * When false, mentor paused this listing for new bookings (row kept; appointments unchanged).
   * Omitted / true = accepting requests for this study/career listing.
   */
  servicesOffered?: boolean
  /** Mentor-set session fee in USD cents. Null or omitted means not set. */
  sessionPriceCents?: number | null
}

export const INDUSTRIES = ["Tech", "Finance", "Design", "Healthcare", "Education", "Consulting"]
export const INDUSTRIES_ZH = ["科技", "金融", "設計", "醫療", "教育", "諮詢"]

export const ORIGINS = [
  { label: "Taiwan", labelZh: "台灣", flag: "\u{1F1F9}\u{1F1FC}" },
  { label: "Mainland China", labelZh: "中國大陸", flag: "\u{1F1E8}\u{1F1F3}" },
  { label: "Hong Kong", labelZh: "香港", flag: "\u{1F1ED}\u{1F1F0}" },
  { label: "Japan", labelZh: "日本", flag: "\u{1F1EF}\u{1F1F5}" },
  { label: "South Korea", labelZh: "韓國", flag: "\u{1F1F0}\u{1F1F7}" },
  { label: "Singapore", labelZh: "新加坡", flag: "\u{1F1F8}\u{1F1EC}" },
  { label: "Malaysia", labelZh: "馬來西亞", flag: "\u{1F1F2}\u{1F1FE}" },
  { label: "India", labelZh: "印度", flag: "\u{1F1EE}\u{1F1F3}" },
]

export const DESTINATIONS = [
  { label: "USA", labelZh: "美國", flag: "\u{1F1FA}\u{1F1F8}" },
  { label: "UK", labelZh: "英國", flag: "\u{1F1EC}\u{1F1E7}" },
  { label: "Japan", labelZh: "日本", flag: "\u{1F1EF}\u{1F1F5}" },
  { label: "Canada", labelZh: "加拿大", flag: "\u{1F1E8}\u{1F1E6}" },
  { label: "Australia", labelZh: "澳洲", flag: "\u{1F1E6}\u{1F1FA}" },
  { label: "Germany", labelZh: "德國", flag: "\u{1F1E9}\u{1F1EA}" },
]

/** Unified list for pathway rows (education / experience location). Deduped by label. */
export const PATHWAY_REGIONS = (() => {
  const seen = new Set<string>()
  const out: { label: string; labelZh: string; flag: string }[] = []
  for (const x of [...ORIGINS, ...DESTINATIONS]) {
    if (!seen.has(x.label)) {
      seen.add(x.label)
      out.push(x)
    }
  }
  return out
})()

/** Resolve a region by English label (covers both legacy origin-only and destination-only lists). */
export function pathwayRegionByLabel(label: string | undefined | null) {
  if (!label?.trim()) return undefined
  return PATHWAY_REGIONS.find((r) => r.label === label)
}

export function pathwayRegionByFlag(flag: string | undefined | null) {
  if (!flag?.trim()) return undefined
  return PATHWAY_REGIONS.find((r) => r.flag === flag)
}

export const LANGUAGES = ["Mandarin", "Cantonese", "English", "Japanese", "Korean"]
export const LANGUAGES_ZH = ["華語", "粵語", "英語", "日語", "韓語"]

const generateAvailability = (): Record<string, boolean[]> => ({})

const demoMentors: Mentor[] = [
  {
    id: "1",
    name: "Wei-Lin Chen",
    nameZh: "陳偉林",
    avatar: "",
    title: "Senior Software Engineer",
    titleZh: "資深軟體工程師",
    company: "Google",
    bio: "I moved from Taipei to the Bay Area in 2015 after completing my MS at Stanford. I've navigated H-1B sponsorship, green card processes, and career pivots. I love helping others who are on a similar journey.",
    bioZh: "我於 2015 年從台北搬到灣區，在史丹佛大學完成碩士學位。我走過 H-1B 簽證申請、綠卡流程和職涯轉換。我很樂意幫助正在經歷相似旅程的人。",
    origin: "Taiwan",
    originFlag: "\u{1F1F9}\u{1F1FC}",
    destination: "USA",
    destinationFlag: "\u{1F1FA}\u{1F1F8}",
    industry: "Tech",
    languages: ["Mandarin", "English"],
    tags: ["H-1B Expert", "Career Switcher", "FAANG"],
    tagsZh: ["H-1B 專家", "職涯轉換", "大型科技公司經驗"],
    milestones: [
      { type: "origin", label: "Taipei, Taiwan", flag: "\u{1F1F9}\u{1F1FC}", year: "2013" },
      { type: "education", label: "MS CS, Stanford", year: "2015" },
      { type: "destination", label: "San Francisco, USA", flag: "\u{1F1FA}\u{1F1F8}", year: "2015" },
      { type: "career", label: "Sr. SWE @ Google", year: "2020" },
    ],
    availability: generateAvailability(),
    timezone: "America/Los_Angeles",
    rating: 4.9,
    sessions: 128,
    sessionPriceCents: 4500,
    active: true,
    verified: true,
    mentorFocus: "study",
  },
  {
    id: "2",
    name: "Mei-Ling Zhang",
    nameZh: "張美玲",
    avatar: "",
    title: "Product Designer",
    titleZh: "產品設計師",
    company: "Figma",
    bio: "Born in Shanghai, studied at the Royal College of Art in London, now designing the future of collaborative tools at Figma. Happy to mentor aspiring designers looking to break into the Western design industry.",
    bioZh: "出生於上海，在倫敦皇家藝術學院學習，現在於 Figma 設計協作工具。很高興指導想進入西方設計產業的人。",
    origin: "Mainland China",
    originFlag: "\u{1F1E8}\u{1F1F3}",
    destination: "UK",
    destinationFlag: "\u{1F1EC}\u{1F1E7}",
    industry: "Design",
    languages: ["Mandarin", "English"],
    tags: ["UX/UI Design", "Portfolio Review", "UK Visa"],
    tagsZh: ["UX/UI 設計", "作品集審查", "英國簽證"],
    milestones: [
      { type: "origin", label: "Shanghai, China", flag: "\u{1F1E8}\u{1F1F3}", year: "2016" },
      { type: "education", label: "MA Design, RCA London", year: "2018" },
      { type: "destination", label: "London, UK", flag: "\u{1F1EC}\u{1F1E7}", year: "2018" },
      { type: "career", label: "Product Designer @ Figma", year: "2021" },
    ],
    availability: generateAvailability(),
    timezone: "Europe/London",
    rating: 4.8,
    sessions: 92,
    sessionPriceCents: 4000,
    active: true,
    verified: true,
    mentorFocus: "career",
  },
  {
    id: "3",
    name: "Jun-Kai Li",
    nameZh: "李俊凱",
    avatar: "",
    title: "Investment Analyst",
    titleZh: "投資分析師",
    company: "Goldman Sachs",
    bio: "From Hong Kong to Wall Street. I completed my MBA at Wharton and transitioned from engineering to finance. I can help you understand the IB recruiting process and cultural adaptation.",
    bioZh: "從香港到華爾街。我在華頓商學院完成 MBA，從工程轉到金融。我可以幫忙說明投行招聘流程和文化適應。",
    origin: "Hong Kong",
    originFlag: "\u{1F1ED}\u{1F1F0}",
    destination: "USA",
    destinationFlag: "\u{1F1FA}\u{1F1F8}",
    industry: "Finance",
    languages: ["Cantonese", "Mandarin", "English"],
    tags: ["MBA Admissions", "Career Switcher", "Finance"],
    tagsZh: ["MBA 申請", "職涯轉換", "金融"],
    milestones: [
      { type: "origin", label: "Hong Kong", flag: "\u{1F1ED}\u{1F1F0}", year: "2014" },
      { type: "education", label: "MBA, Wharton", year: "2016" },
      { type: "destination", label: "New York, USA", flag: "\u{1F1FA}\u{1F1F8}", year: "2016" },
      { type: "career", label: "Analyst @ Goldman Sachs", year: "2019" },
    ],
    availability: generateAvailability(),
    timezone: "America/New_York",
    rating: 4.7,
    sessions: 65,
    sessionPriceCents: 6000,
    active: true,
    verified: false,
    mentorFocus: "study",
  },
  {
    id: "4",
    name: "Yuki Tanaka-Wang",
    nameZh: "田中王優紀",
    avatar: "",
    title: "AI Research Scientist",
    titleZh: "AI 研究科學家",
    company: "Sony AI",
    bio: "Half-Taiwanese, half-Japanese. Grew up in Taipei, studied at Todai (University of Tokyo), now researching computer vision at Sony AI. I specialize in helping those who want to break into the Japanese tech industry.",
    bioZh: "台日混血。在台北長大，就讀東京大學，現在於 Sony AI 研究電腦視覺。我專門幫助想進入日本科技業的人。",
    origin: "Taiwan",
    originFlag: "\u{1F1F9}\u{1F1FC}",
    destination: "Japan",
    destinationFlag: "\u{1F1EF}\u{1F1F5}",
    industry: "Tech",
    languages: ["Mandarin", "Japanese", "English"],
    tags: ["AI/ML", "Japan Life", "Research"],
    tagsZh: ["AI/ML", "日本生活", "學術研究"],
    milestones: [
      { type: "origin", label: "Taipei, Taiwan", flag: "\u{1F1F9}\u{1F1FC}", year: "2012" },
      { type: "education", label: "PhD CS, University of Tokyo", year: "2017" },
      { type: "destination", label: "Tokyo, Japan", flag: "\u{1F1EF}\u{1F1F5}", year: "2017" },
      { type: "career", label: "Research Scientist @ Sony AI", year: "2022" },
    ],
    availability: generateAvailability(),
    timezone: "Asia/Tokyo",
    rating: 4.9,
    sessions: 47,
    sessionPriceCents: 5000,
    active: true,
    verified: true,
    mentorFocus: "career",
  },
  {
    id: "5",
    name: "Xin-Yi Huang",
    nameZh: "黃心怡",
    avatar: "",
    title: "Management Consultant",
    titleZh: "管理顧問",
    company: "McKinsey & Company",
    bio: "I grew up in Shenzhen and came to Canada for undergrad at UofT. After working in consulting in Toronto, I transferred to the NYC office. I can share perspectives on working in North America and navigating consulting recruitment.",
    bioZh: "我在深圳長大，到加拿大多倫多大學讀本科。在多倫多做顧問之後，轉到紐約辦公室。我可以分享在北美工作，以及顧問業招聘的經驗。",
    origin: "Mainland China",
    originFlag: "\u{1F1E8}\u{1F1F3}",
    destination: "Canada",
    destinationFlag: "\u{1F1E8}\u{1F1E6}",
    industry: "Consulting",
    languages: ["Mandarin", "English"],
    tags: ["Consulting", "Case Interview", "Canada PR"],
    tagsZh: ["顧問", "案例面試", "加拿大永久居民"],
    milestones: [
      { type: "origin", label: "Shenzhen, China", flag: "\u{1F1E8}\u{1F1F3}", year: "2014" },
      { type: "education", label: "BComm, U of Toronto", year: "2018" },
      { type: "destination", label: "Toronto, Canada", flag: "\u{1F1E8}\u{1F1E6}", year: "2018" },
      { type: "career", label: "Consultant @ McKinsey", year: "2021" },
    ],
    availability: generateAvailability(),
    timezone: "America/Toronto",
    rating: 4.6,
    sessions: 38,
    sessionPriceCents: 5500,
    active: false,
    verified: true,
    mentorFocus: "study",
  },
  {
    id: "6",
    name: "Hao-Yu Lin",
    nameZh: "林浩宇",
    avatar: "",
    title: "Data Scientist",
    titleZh: "資料科學家",
    company: "Spotify",
    bio: "From Malaysia to Sweden! I did my Master's in Data Science at KTH Royal Institute of Technology and stayed to work at Spotify. If you're interested in the European tech scene, especially the Nordics, I'm your person.",
    bioZh: "從馬來西亞到瑞典。我在 KTH 皇家理工學院讀資料科學碩士，畢業後留在 Spotify。如果你對歐洲科技圈有興趣，尤其是北歐，我可以幫忙。",
    origin: "Malaysia",
    originFlag: "\u{1F1F2}\u{1F1FE}",
    destination: "Germany",
    destinationFlag: "\u{1F1E9}\u{1F1EA}",
    industry: "Tech",
    languages: ["Mandarin", "English"],
    tags: ["Europe Tech", "Data Science", "Work-Life Balance"],
    tagsZh: ["歐洲科技", "資料科學", "工作與生活平衡"],
    milestones: [
      { type: "origin", label: "Kuala Lumpur, Malaysia", flag: "\u{1F1F2}\u{1F1FE}", year: "2016" },
      { type: "education", label: "MS Data Science, KTH", year: "2018" },
      { type: "destination", label: "Berlin, Germany", flag: "\u{1F1E9}\u{1F1EA}", year: "2019" },
      { type: "career", label: "Data Scientist @ Spotify", year: "2022" },
    ],
    availability: generateAvailability(),
    timezone: "Europe/Berlin",
    rating: 4.8,
    sessions: 55,
    sessionPriceCents: 3500,
    active: true,
    verified: false,
    mentorFocus: "career",
  },
  ...usaDemoMentors.map((mentor) => ({
    ...mentor,
    availability: generateAvailability(),
  })),
]

/** Study demo mentors also listed under Career / Jobs. */
const demoMentorsAlsoInCareer = new Set(["1", "3", "5", "7", "8", "9", "10", "11", "12", "13", "14"])

export const mentors: Mentor[] = [
  ...demoMentors,
  ...demoMentors
    .filter((mentor) => demoMentorsAlsoInCareer.has(mentor.id))
    .map((mentor) => ({
      ...mentor,
      id: `${mentor.id}-career`,
      mentorFocus: "career" as const,
    })),
]

export interface Appointment {
  id: string
  mentorId: string
  mentorName: string
  mentorNameZh: string
  date: string
  timeSlot: string
  /** `finished` = session closed (happened or no-show). `completed` is legacy until DB migrated. */
  status: "pending" | "confirmed" | "finished" | "completed" | "cancelled"
  type: "sent" | "received"
  message: string
  /** Mentor's IANA timezone string (e.g. "America/Los_Angeles"). */
  mentorTimezone: string
  /** Mentee-selected intent for this request (`lib/booking-stage`). */
  bookingStage?: string | null
  /** Which public listing was booked (`mentor_profiles.mentor_focus`). */
  mentorFocus?: MentorFocus | null
  /** When `GET /api/appointments?scope=mentor`, mentee display names from `profiles`. */
  menteeName?: string
  menteeNameZh?: string
  /** When status is cancelled — optional note from mentor or mentee. */
  cancellationReason?: string | null
  /** Who cancelled (`appointments.cancelled_by`). */
  cancelledBy?: "mentor" | "mentee" | null
  /** Who confirmed session completion (`appointments.completed_by`). */
  completedBy?: "mentee" | "mentor" | "both" | "no_show" | null
  /** Thank-you note left by mentee after session (`appointments.thank_you_note`). */
  thankYouNote?: string | null
  /** ISO timestamp for sorting (from `appointments.created_at`). */
  createdAt?: string | null
  /** DEV-only: ISO string overriding the appointment expiry time. */
  devExpiresAt?: string | null
  /** Mentee-provided meeting URL for the session. */
  meetingLink?: string | null
  /** One-shot note from mentor during the session window (see `isInSessionWindowMessagePeriod`). */
  preSessionNoteMentor?: string | null
  preSessionNoteMentorAt?: string | null
  /** One-shot note from mentee during the session window. */
  preSessionNoteMentee?: string | null
  preSessionNoteMenteeAt?: string | null
  /** Inbox kind: synthetic row type for notification display. */
  inboxKind?:
    | "mentor_cancelled"
    | "mentee_cancelled"
    | "thank_you_received"
    | "pending_completion"
    | "availability_request"
    | "mentee_pre_session_note"
    | "mentor_pre_session_note"
}

export const appointments: Appointment[] = [
  {
    id: "a1",
    mentorId: "1",
    mentorName: "Wei-Lin Chen",
    mentorNameZh: "陳偉林",
    date: "2026-03-10",
    timeSlot: "10:00 AM",
    mentorTimezone: "America/Los_Angeles",
    status: "confirmed",
    type: "sent",
    message: "I'd love to discuss H-1B visa preparation strategies.",
  },
  {
    id: "a2",
    mentorId: "2",
    mentorName: "Mei-Ling Zhang",
    mentorNameZh: "張美玲",
    date: "2026-03-12",
    timeSlot: "2:00 PM",
    mentorTimezone: "Europe/London",
    status: "pending",
    type: "sent",
    message: "Can you review my UX portfolio before my interview?",
  },
  {
    id: "a3",
    mentorId: "4",
    mentorName: "Yuki Tanaka-Wang",
    mentorNameZh: "田中王優紀",
    date: "2026-03-08",
    timeSlot: "11:00 AM",
    mentorTimezone: "Asia/Tokyo",
    status: "finished",
    type: "sent",
    message: "Thank you for the insightful session!",
  },
  {
    id: "a4",
    mentorId: "3",
    mentorName: "Jun-Kai Li",
    mentorNameZh: "李俊凱",
    date: "2026-03-15",
    timeSlot: "3:00 PM",
    mentorTimezone: "America/New_York",
    status: "pending",
    type: "received",
    message: "I want to learn about breaking into investment banking.",
  },
]
