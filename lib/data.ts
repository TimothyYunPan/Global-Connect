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
}

export const INDUSTRIES = ["Tech", "Finance", "Design", "Healthcare", "Education", "Consulting"]
export const INDUSTRIES_ZH = ["科技", "金融", "设计", "医疗", "教育", "咨询"]

export const ORIGINS = [
  { label: "Taiwan", labelZh: "台湾", flag: "\u{1F1F9}\u{1F1FC}" },
  { label: "Mainland China", labelZh: "中国大陆", flag: "\u{1F1E8}\u{1F1F3}" },
  { label: "Hong Kong", labelZh: "香港", flag: "\u{1F1ED}\u{1F1F0}" },
  { label: "Singapore", labelZh: "新加坡", flag: "\u{1F1F8}\u{1F1EC}" },
  { label: "Malaysia", labelZh: "马来西亚", flag: "\u{1F1F2}\u{1F1FE}" },
  { label: "India", labelZh: "印度", flag: "\u{1F1EE}\u{1F1F3}" },
]

export const DESTINATIONS = [
  { label: "USA", labelZh: "美国", flag: "\u{1F1FA}\u{1F1F8}" },
  { label: "UK", labelZh: "英国", flag: "\u{1F1EC}\u{1F1E7}" },
  { label: "Japan", labelZh: "日本", flag: "\u{1F1EF}\u{1F1F5}" },
  { label: "Canada", labelZh: "加拿大", flag: "\u{1F1E8}\u{1F1E6}" },
  { label: "Australia", labelZh: "澳大利亚", flag: "\u{1F1E6}\u{1F1FA}" },
  { label: "Germany", labelZh: "德国", flag: "\u{1F1E9}\u{1F1EA}" },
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

export const LANGUAGES = ["Mandarin", "Cantonese", "English", "Japanese"]
export const LANGUAGES_ZH = ["普通话", "粤语", "英语", "日语"]

const generateAvailability = (): Record<string, boolean[]> => {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
  const availability: Record<string, boolean[]> = {}
  days.forEach((day) => {
    availability[day] = Array.from({ length: 8 }, () => Math.random() > 0.5)
  })
  return availability
}

const demoMentors: Mentor[] = [
  {
    id: "1",
    name: "Wei-Lin Chen",
    nameZh: "陈伟林",
    avatar: "",
    title: "Senior Software Engineer",
    titleZh: "资深软件工程师",
    company: "Google",
    bio: "I moved from Taipei to the Bay Area in 2015 after completing my MS at Stanford. I've navigated H-1B sponsorship, green card processes, and career pivots. I love helping others who are on a similar journey.",
    bioZh: "我于2015年从台北搬到湾区，在斯坦福大学完成了硕士学位。我经历了H-1B签证申请、绿卡流程和职业转型。我很乐意帮助正在经历相似旅程的人。",
    origin: "Taiwan",
    originFlag: "\u{1F1F9}\u{1F1FC}",
    destination: "USA",
    destinationFlag: "\u{1F1FA}\u{1F1F8}",
    industry: "Tech",
    languages: ["Mandarin", "English"],
    tags: ["H-1B Expert", "Career Switcher", "FAANG"],
    tagsZh: ["H-1B 专家", "职业转型", "大厂经验"],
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
    active: true,
    verified: true,
    mentorFocus: "study",
  },
  {
    id: "2",
    name: "Mei-Ling Zhang",
    nameZh: "张美玲",
    avatar: "",
    title: "Product Designer",
    titleZh: "产品设计师",
    company: "Figma",
    bio: "Born in Shanghai, studied at the Royal College of Art in London, now designing the future of collaborative tools at Figma. Happy to mentor aspiring designers looking to break into the Western design industry.",
    bioZh: "出生于上海，在伦敦皇家艺术学院学习，现在在Figma设计协作工具的未来。很高兴为有志进入西方设计行业的设计师提供指导。",
    origin: "Mainland China",
    originFlag: "\u{1F1E8}\u{1F1F3}",
    destination: "UK",
    destinationFlag: "\u{1F1EC}\u{1F1E7}",
    industry: "Design",
    languages: ["Mandarin", "English"],
    tags: ["UX/UI Design", "Portfolio Review", "UK Visa"],
    tagsZh: ["UX/UI 设计", "作品集评审", "英国签证"],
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
    active: true,
    verified: true,
    mentorFocus: "career",
  },
  {
    id: "3",
    name: "Jun-Kai Li",
    nameZh: "李俊凯",
    avatar: "",
    title: "Investment Analyst",
    titleZh: "投资分析师",
    company: "Goldman Sachs",
    bio: "From Hong Kong to Wall Street. I completed my MBA at Wharton and transitioned from engineering to finance. I can help you understand the IB recruiting process and cultural adaptation.",
    bioZh: "从香港到华尔街。我在沃顿商学院完成了MBA，从工程转行到金融。我可以帮助你了解投行招聘流程和文化适应。",
    origin: "Hong Kong",
    originFlag: "\u{1F1ED}\u{1F1F0}",
    destination: "USA",
    destinationFlag: "\u{1F1FA}\u{1F1F8}",
    industry: "Finance",
    languages: ["Cantonese", "Mandarin", "English"],
    tags: ["MBA Admissions", "Career Switcher", "Finance"],
    tagsZh: ["MBA 申请", "职业转型", "金融"],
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
    active: true,
    verified: false,
    mentorFocus: "study",
  },
  {
    id: "4",
    name: "Yuki Tanaka-Wang",
    nameZh: "田中王优纪",
    avatar: "",
    title: "AI Research Scientist",
    titleZh: "AI 研究科学家",
    company: "Sony AI",
    bio: "Half-Taiwanese, half-Japanese. Grew up in Taipei, studied at Todai (University of Tokyo), now researching computer vision at Sony AI. I specialize in helping those who want to break into the Japanese tech industry.",
    bioZh: "台日混血。在台北长大，在东京大学学习，现在在Sony AI研究计算机视觉。我专门帮助想进入日本科技行业的人。",
    origin: "Taiwan",
    originFlag: "\u{1F1F9}\u{1F1FC}",
    destination: "Japan",
    destinationFlag: "\u{1F1EF}\u{1F1F5}",
    industry: "Tech",
    languages: ["Mandarin", "Japanese", "English"],
    tags: ["AI/ML", "Japan Life", "Research"],
    tagsZh: ["AI/ML", "日本生活", "学术研究"],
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
    active: true,
    verified: true,
    mentorFocus: "career",
  },
  {
    id: "5",
    name: "Xin-Yi Huang",
    nameZh: "黄心怡",
    avatar: "",
    title: "Management Consultant",
    titleZh: "管理咨询师",
    company: "McKinsey & Company",
    bio: "I grew up in Shenzhen and came to Canada for undergrad at UofT. After working in consulting in Toronto, I transferred to the NYC office. I can share perspectives on working in North America and navigating consulting recruitment.",
    bioZh: "我在深圳长大，来到加拿大多伦多大学读本科。在多伦多从事咨询工作后，我转到了纽约办公室。我可以分享在北美工作和咨询行业招聘的经验。",
    origin: "Mainland China",
    originFlag: "\u{1F1E8}\u{1F1F3}",
    destination: "Canada",
    destinationFlag: "\u{1F1E8}\u{1F1E6}",
    industry: "Consulting",
    languages: ["Mandarin", "English"],
    tags: ["Consulting", "Case Interview", "Canada PR"],
    tagsZh: ["咨询", "案例面试", "加拿大永居"],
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
    titleZh: "数据科学家",
    company: "Spotify",
    bio: "From Malaysia to Sweden! I did my Master's in Data Science at KTH Royal Institute of Technology and stayed to work at Spotify. If you're interested in the European tech scene, especially the Nordics, I'm your person.",
    bioZh: "从马来西亚到瑞典！我在KTH皇家理工学院攻读数据科学硕士学位，毕业后留在Spotify工作。如果你对欧洲科技圈感兴趣，特别是北欧，我可以帮助你。",
    origin: "Malaysia",
    originFlag: "\u{1F1F2}\u{1F1FE}",
    destination: "Germany",
    destinationFlag: "\u{1F1E9}\u{1F1EA}",
    industry: "Tech",
    languages: ["Mandarin", "English"],
    tags: ["Europe Tech", "Data Science", "Work-Life Balance"],
    tagsZh: ["欧洲科技", "数据科学", "工作生活平衡"],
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
    active: true,
    verified: false,
    mentorFocus: "career",
  },
]

/** Study demo mentors also listed under Career / Jobs. */
const demoMentorsAlsoInCareer = new Set(["1", "3", "5"])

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
    mentorNameZh: "陈伟林",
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
    mentorNameZh: "张美玲",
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
    mentorNameZh: "田中王优纪",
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
    mentorNameZh: "李俊凯",
    date: "2026-03-15",
    timeSlot: "3:00 PM",
    mentorTimezone: "America/New_York",
    status: "pending",
    type: "received",
    message: "I want to learn about breaking into investment banking.",
  },
]
