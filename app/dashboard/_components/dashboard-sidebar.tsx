"use client"

import Link from "next/link"
import { ExternalLink, User, Users } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useAppContext } from "@/components/app-providers"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { SidebarIdentity } from "@/app/dashboard/types"

export function DashboardSidebar({
  profileState,
  optimisticBio,
  bioDraft,
  setBioDraft,
  saveQuickBio,
  isUpdatingBio,
  currentRole,
  mentorProfilePath,
  sidebarUpcomingStat,
  sidebarCompletedStat,
}: {
  profileState: SidebarIdentity
  optimisticBio: string
  bioDraft: string
  setBioDraft: (v: string) => void
  saveQuickBio: () => void
  isUpdatingBio: boolean
  currentRole: "mentor" | "mentee"
  mentorProfilePath: string
  sidebarUpcomingStat: number
  sidebarCompletedStat: number
}) {
  const { t } = useI18n()
  const { switchUserMode, isMentorSetup } = useAppContext()

  return (
    <aside className="hidden w-56 shrink-0 lg:block">
      <div className="sticky top-20 space-y-8">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10">
            <AvatarFallback className="bg-foreground text-background text-sm font-semibold">
              {(profileState.fullName || "User")
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)}
            </AvatarFallback>
          </Avatar>
          <div>
            <Popover>
              <PopoverTrigger asChild>
                <button className="text-sm font-medium text-foreground hover:underline underline-offset-4">
                  {profileState.fullName || "User"}
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 border-border">
                <p className="text-sm font-medium text-foreground">{profileState.fullName || "User"}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {profileState.pathwayOrigin || "-"} {"->"} {profileState.pathwayDestination || "-"}
                </p>
                <div className="mt-3 space-y-2">
                  <p className="text-xs text-muted-foreground">{t("Bio", "簡介")}</p>
                  <p className="rounded-sm bg-secondary px-2 py-1 text-xs text-muted-foreground">
                    {optimisticBio || t("No bio yet.", "尚無簡介。")}
                  </p>
                  <Textarea
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    rows={3}
                    className="border-border text-sm"
                  />
                  <div className="flex items-center justify-between">
                    <Link
                      href="/profile"
                      className="text-xs text-foreground underline underline-offset-4"
                    >
                      {t("Go to Full Profile", "前往完整資料")}
                    </Link>
                    <Button size="sm" onClick={saveQuickBio} disabled={isUpdatingBio}>
                      {isUpdatingBio ? t("Saving...", "儲存中...") : t("Save Bio", "儲存簡介")}
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            <p className="text-xs text-muted-foreground">
              {currentRole === "mentor"
                ? t("Mentor", "導師")
                : profileState.roleType === "mentor"
                  ? t("Mentor", "導師")
                  : t("Mentee", "學員")}
            </p>
          </div>
        </div>

        <Separator />

        {isMentorSetup && (
          <>
            <div>
              <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("View As", "查看角色")}
              </p>
              <div className="space-y-1">
                <button
                  onClick={async () => {
                    const ok = await switchUserMode("mentee")
                    if (!ok) {
                      toast.error(t("Failed to switch mode.", "切換模式失敗。"))
                    }
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-sm py-1.5 px-2 text-sm transition-colors",
                    currentRole === "mentee"
                      ? "font-medium text-foreground bg-secondary"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <User className="h-3.5 w-3.5" />
                  {t("Mentee", "學員")}
                </button>
                <button
                  onClick={async () => {
                    const ok = await switchUserMode("mentor")
                    if (!ok) {
                      toast.error(t("Failed to switch mode.", "切換模式失敗。"))
                    }
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-sm py-1.5 px-2 text-sm transition-colors",
                    currentRole === "mentor"
                      ? "font-medium text-foreground bg-secondary"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Users className="h-3.5 w-3.5" />
                  {t("Mentor", "導師")}
                </button>
              </div>
            </div>

            <Separator />
          </>
        )}

        <div>
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {t("Quick Stats", "快速統計")}
          </p>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{t("Upcoming", "即將到來")}</span>
              <span className="font-medium text-foreground tabular-nums">
                {sidebarUpcomingStat}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{t("Completed sessions", "已完成會談")}</span>
              <span className="font-medium text-foreground tabular-nums">
                {sidebarCompletedStat}
              </span>
            </div>
          </div>
        </div>

        {currentRole === "mentor" && (
          <>
            <Separator />
            <Link
              href={mentorProfilePath}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t("My public profile", "我的公開頁面")}
            </Link>
          </>
        )}
      </div>
    </aside>
  )
}

export function DashboardMobileRoleBar({ currentRole }: { currentRole: "mentor" | "mentee" }) {
  const { t } = useI18n()
  const { switchUserMode, isMentorSetup } = useAppContext()

  if (!isMentorSetup) return null

  return (
    <div className="mb-6 flex items-center gap-1 lg:hidden">
      <button
        onClick={async () => {
          const ok = await switchUserMode("mentee")
          if (!ok) {
            toast.error(t("Failed to switch mode.", "切換模式失敗。"))
          }
        }}
        className={cn(
          "rounded-sm px-2.5 py-1 text-sm transition-colors",
          currentRole === "mentee"
            ? "font-medium text-foreground bg-secondary"
            : "text-muted-foreground"
        )}
      >
        {t("Mentee", "學員")}
      </button>
      <button
        onClick={async () => {
          const ok = await switchUserMode("mentor")
          if (!ok) {
            toast.error(t("Failed to switch mode.", "切換模式失敗。"))
          }
        }}
        className={cn(
          "rounded-sm px-2.5 py-1 text-sm transition-colors",
          currentRole === "mentor"
            ? "font-medium text-foreground bg-secondary"
            : "text-muted-foreground"
        )}
      >
        {t("Mentor", "導師")}
      </button>
    </div>
  )
}
