"use client"

import { useState, useMemo, useEffect } from "react"
import { Search, SlidersHorizontal, ArrowLeftRight } from "lucide-react"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { MentorCard } from "@/components/mentor-card"
import { FilterSidebar, type Filters } from "@/components/filter-sidebar"
import { BecomeMentorModal } from "@/components/become-mentor-modal"
import { useAppContext } from "@/components/app-providers"
import { useI18n } from "@/lib/i18n"
import type { Mentor } from "@/lib/data"

function MentorModeNotice() {
  const { t } = useI18n()
  const { switchUserMode } = useAppContext()

  return (
    <div className="mx-auto max-w-lg px-4 py-32 text-center animate-in fade-in duration-300">
      <p className="text-lg font-medium text-foreground">
        {t("You're in Mentor Mode", "你当前处于导师模式")}
      </p>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        {t(
          "The Discovery Feed is available in Mentee Mode. Switch modes to browse mentors.",
          "发现导师功能仅在学员模式下可用。切换模式以浏览导师。"
        )}
      </p>
      <Button
        variant="outline"
        className="mt-6 gap-2 border-border"
        onClick={async () => {
          const ok = await switchUserMode("mentee")
          if (!ok) {
            toast.error(t("Failed to switch mode.", "切换模式失败。"))
          }
        }}
      >
        <ArrowLeftRight className="h-3.5 w-3.5" />
        {t("Switch to Mentee", "切换到学员")}
      </Button>
    </div>
  )
}

export default function DiscoverPage() {
  const { t } = useI18n()
  const { userMode, isMentorSetup } = useAppContext()
  const [search, setSearch] = useState("")
  const [mentors, setMentors] = useState<Mentor[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [filters, setFilters] = useState<Filters>({
    origins: [],
    destinations: [],
    industries: [],
    languages: [],
  })
  const [laneFilter, setLaneFilter] = useState<"study" | "career">("career")

  useEffect(() => {
    let mounted = true
    async function loadMentors() {
      setIsLoading(true)
      setLoadError(false)
      try {
        const url = `/api/mentors?focus=${laneFilter}`
        const res = await fetch(url)
        if (!res.ok) {
          if (mounted) setLoadError(true)
          return
        }
        const data = await res.json()
        if (mounted && Array.isArray(data.mentors)) {
          setMentors(data.mentors)
        }
      } catch {
        if (mounted) setLoadError(true)
      } finally {
        if (mounted) setIsLoading(false)
      }
    }
    loadMentors()
    return () => {
      mounted = false
    }
  }, [laneFilter])

  const filteredMentors = useMemo(() => {
    return mentors.filter((mentor) => {
      if (mentor.mentorFocus !== laneFilter) return false
      if (search) {
        const q = search.toLowerCase()
        const matchesSearch =
          mentor.name.toLowerCase().includes(q) ||
          mentor.nameZh.includes(q) ||
          mentor.title.toLowerCase().includes(q) ||
          mentor.company.toLowerCase().includes(q) ||
          mentor.tags.some((tag) => tag.toLowerCase().includes(q)) ||
          mentor.tagsZh.some((tag) => tag.includes(q))
        if (!matchesSearch) return false
      }
      if (filters.origins.length > 0 && !filters.origins.includes(mentor.origin)) return false
      if (filters.destinations.length > 0 && !filters.destinations.includes(mentor.destination)) return false
      if (filters.industries.length > 0 && !filters.industries.includes(mentor.industry)) return false
      if (filters.languages.length > 0 && !filters.languages.some((l) => mentor.languages.includes(l))) return false
      return true
    })
  }, [mentors, search, filters, laneFilter])

  const activeFilterCount =
    filters.origins.length +
    filters.destinations.length +
    filters.industries.length +
    filters.languages.length

  // In Mentor mode, show the mode notice instead of the feed
  if (userMode === "mentor" && isMentorSetup) {
    return (
      <>
        <MentorModeNotice />
        <BecomeMentorModal />
      </>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 lg:px-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-foreground">
          {t("Discover Mentors", "发现导师")}
        </h1>
        <p className="mt-2 max-w-2xl text-base text-foreground">
          {t(
            "Book a conversation with someone who made your move.",
            "預約一場對話，和走過你這段路的人聊聊。"
          )}
        </p>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t(
            "Browse by pathway, industry, or language. Mentors offering both admissions and career help appear as two listings (same person, different focus).",
            "可依路徑、產業或語言瀏覽。若導師同時提供升學與求職諮詢，會以兩筆公開檔呈現（同一人、不同主題）。"
          )}
        </p>
      </div>

      <div className="mb-6">
        <Tabs value={laneFilter} onValueChange={(v) => setLaneFilter(v as "study" | "career")}>
          <TabsList className="grid h-auto w-full max-w-sm grid-cols-2 p-1">
            <TabsTrigger value="study" className="text-xs">
              {t("Study / Admissions", "升學諮詢")}
            </TabsTrigger>
            <TabsTrigger value="career" className="text-xs">
              {t("Career / Jobs", "求職諮詢")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Search */}
      <div className="mb-8 flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("Search by name, company, or tag...", "按姓名、公司或标签搜索...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 border-border"
          />
        </div>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" className="relative lg:hidden gap-2 border-border">
              <SlidersHorizontal className="h-4 w-4" />
              {activeFilterCount > 0 && (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-foreground text-[10px] font-bold text-background">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 py-6 pl-6 pr-14">
            <FilterSidebar filters={filters} onFiltersChange={setFilters} />
          </SheetContent>
        </Sheet>
      </div>

      <div className="flex gap-12">
        {/* Desktop Sidebar */}
        <aside className="hidden w-52 shrink-0 lg:block">
          <div className="sticky top-20">
            <FilterSidebar filters={filters} onFiltersChange={setFilters} />
          </div>
        </aside>

        {/* Mentor List */}
        <div className="flex-1 min-w-0">
          <div className="mb-4 text-xs text-muted-foreground">
            {filteredMentors.length} {t("mentors", "位导师")}
          </div>

          {isLoading ? (
            <div className="py-16 text-sm text-muted-foreground">
              {t("Loading mentors...", "正在加载导师...")}
            </div>
          ) : loadError ? (
            <div className="py-16 text-sm text-muted-foreground">
              {t("Failed to load mentors from database.", "从数据库加载导师失败。")}
            </div>
          ) : filteredMentors.length > 0 ? (
            <div className="divide-y divide-border">
              {filteredMentors.map((mentor) => (
                <MentorCard key={mentor.id} mentor={mentor} variant="list" />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20">
              <p className="text-sm text-muted-foreground">
                {t("No mentors found.", "未找到导师。")}
              </p>
              <button
                className="mt-2 text-sm text-foreground underline underline-offset-4"
                onClick={() => {
                  setSearch("")
                  setFilters({ origins: [], destinations: [], industries: [], languages: [] })
                }}
              >
                {t("Clear all filters", "清除所有筛选")}
              </button>
            </div>
          )}
        </div>
      </div>

      <BecomeMentorModal />
    </div>
  )
}
