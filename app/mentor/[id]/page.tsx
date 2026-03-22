"use client"

import { use, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, MessageSquare, Globe, Clock, Check } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import { PathwayTimeline } from "@/components/pathway-timeline"
import { AvailabilityGrid } from "@/components/availability-grid"
import { BecomeMentorModal } from "@/components/become-mentor-modal"
import { useI18n } from "@/lib/i18n"
import { mentors as fallbackMentors, type Mentor } from "@/lib/data"

function MentorProfileContent({ id }: { id: string }) {
  const { t } = useI18n()
  const [allMentors, setAllMentors] = useState<Mentor[]>(fallbackMentors)
  const [mentor, setMentor] = useState<Mentor | null>(() => fallbackMentors.find((m) => m.id === id) ?? null)

  useEffect(() => {
    let mounted = true
    async function loadData() {
      try {
        const [mentorRes, allMentorsRes] = await Promise.all([
          fetch(`/api/mentors/${id}`),
          fetch("/api/mentors"),
        ])

        if (mentorRes.ok) {
          const mentorData = await mentorRes.json()
          if (mounted && mentorData.mentor) {
            setMentor(mentorData.mentor)
          }
        }

        if (allMentorsRes.ok) {
          const mentorsData = await allMentorsRes.json()
          if (mounted && Array.isArray(mentorsData.mentors) && mentorsData.mentors.length > 0) {
            setAllMentors(mentorsData.mentors)
          }
        }
      } catch {
        // Keep fallback data when API is unavailable.
      }
    }
    loadData()
    return () => {
      mounted = false
    }
  }, [id])

  if (!mentor) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 lg:px-8">
        <Link
          href="/discover"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("Back", "返回")}
        </Link>
        <p className="text-sm text-muted-foreground">{t("Mentor not found.", "未找到导师。")}</p>
      </div>
    )
  }

  const initials = mentor.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 lg:px-8">
      {/* Back */}
      <Link
        href="/discover"
        className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t("Back", "返回")}
      </Link>

      <div className="grid gap-12 lg:grid-cols-[1fr_280px]">
        {/* Main */}
        <div className="space-y-10">
          {/* Profile header */}
          <div className="flex items-start gap-5">
            <Avatar className="h-16 w-16 shrink-0">
              <AvatarFallback className="bg-foreground text-background text-lg font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold text-foreground">
                  {t(mentor.name, mentor.nameZh)}
                </h1>
                {mentor.verified && (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-foreground">
                    <Check className="h-2.5 w-2.5 text-background" strokeWidth={3} />
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t(mentor.title, mentor.titleZh)} @ {mentor.company}
              </p>
              <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <MessageSquare className="h-3.5 w-3.5" />
                  {mentor.sessions} {t("sessions", "次会话")}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {mentor.timezone}
                </span>
              </div>
            </div>
          </div>

          {/* Pathway -- horizontal with flags */}
          <div>
            <h2 className="mb-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("Pathway", "路径")}
            </h2>
            <PathwayTimeline milestones={mentor.milestones} variant="horizontal" />
          </div>

          <Separator />

          {/* About */}
          <div>
            <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("About", "关于")}
            </h2>
            <p className="text-sm leading-relaxed text-foreground">
              {t(mentor.bio, mentor.bioZh)}
            </p>
          </div>

          <Separator />

          {/* Tags */}
          <div>
            <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("Expertise", "专长")}
            </h2>
            <div className="flex flex-wrap gap-2">
              {(t(mentor.tags.join(","), mentor.tagsZh.join(","))).split(",").map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <Separator />

          {/* Availability */}
          <div>
            <h2 className="mb-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("Schedule a Session", "预约会话")}
            </h2>
            <AvailabilityGrid
              availability={mentor.availability}
              mentorTimezone={mentor.timezone}
              mentorName={t(mentor.name, mentor.nameZh)}
              mentorId={mentor.id}
              mode="book"
            />
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-8">
          {/* Quick Info */}
          <div>
            <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("Details", "详情")}
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("Origin", "来源")}</span>
                <span className="font-medium text-foreground">{mentor.originFlag} {mentor.origin}</span>
              </div>
              <Separator />
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("Destination", "目的地")}</span>
                <span className="font-medium text-foreground">{mentor.destinationFlag} {mentor.destination}</span>
              </div>
              <Separator />
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("Industry", "行业")}</span>
                <span className="font-medium text-foreground">{mentor.industry}</span>
              </div>
              <Separator />
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("Timezone", "时区")}</span>
                <span className="font-medium text-foreground">{mentor.timezone.split("/").pop()}</span>
              </div>
            </div>
          </div>

          {/* Languages */}
          <div>
            <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" />
                {t("Languages", "语言")}
              </span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {mentor.languages.map((lang) => (
                <span
                  key={lang}
                  className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground"
                >
                  {lang}
                </span>
              ))}
            </div>
          </div>

          {/* Similar Mentors */}
          <div>
            <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("Similar Mentors", "相似导师")}
            </h3>
            <div className="space-y-3">
              {allMentors
                .filter(
                  (m) =>
                    m.id !== mentor.id &&
                    (m.industry === mentor.industry || m.destination === mentor.destination)
                )
                .slice(0, 3)
                .map((m) => {
                  const mInitials = m.name.split(" ").map((n) => n[0]).join("").slice(0, 2)
                  return (
                    <Link
                      key={m.id}
                      href={`/mentor/${m.id}`}
                      className="flex items-center gap-3 rounded-sm py-1.5 transition-colors hover:bg-secondary -mx-2 px-2"
                    >
                      <Avatar className="h-8 w-8 shrink-0">
                        <AvatarFallback className="bg-foreground text-background text-[10px] font-semibold">
                          {mInitials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {t(m.name, m.nameZh)}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {m.originFlag} {m.destinationFlag} {m.industry}
                        </p>
                      </div>
                    </Link>
                  )
                })}
            </div>
          </div>
        </div>
      </div>

      <BecomeMentorModal />
    </div>
  )
}

export default function MentorProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return <MentorProfileContent id={id} />
}
