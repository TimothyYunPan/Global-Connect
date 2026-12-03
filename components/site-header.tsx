"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Menu, X, ArrowLeftRight, Bell, Loader2, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { NotificationSidebar } from "@/components/notification-sidebar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useI18n } from "@/lib/i18n"
import { useAppContext } from "@/components/app-providers"
import { cn } from "@/lib/utils"
import { useState } from "react"

function ThemeToggle() {
  const { t } = useI18n()
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const isDark = mounted && resolvedTheme === "dark"

  const toggleTheme = () => {
    const next = isDark ? "light" : "dark"
    const root = document.documentElement
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduceMotion) {
      setTheme(next)
      return
    }
    root.classList.add("theme-switching")
    window.setTimeout(() => root.classList.remove("theme-switching"), 480)
    // Let the transition rule paint before the colors change, or the switch snaps.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setTheme(next))
    })
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground"
      aria-label={isDark ? t("Switch to light mode", "切換白天模式") : t("Switch to night mode", "切換深夜模式")}
    >
      <span className="relative block h-4 w-4">
        <Sun
          className={cn(
            "absolute inset-0 h-4 w-4 transition-all duration-300",
            isDark ? "scale-100 rotate-0 opacity-100" : "scale-75 rotate-90 opacity-0"
          )}
        />
        <Moon
          className={cn(
            "absolute inset-0 h-4 w-4 transition-all duration-300",
            isDark ? "scale-75 -rotate-90 opacity-0" : "scale-100 rotate-0 opacity-100"
          )}
        />
      </span>
    </button>
  )
}

export function SiteHeader() {
  const { locale, setLocale, t } = useI18n()
  const {
    userMode,
    switchUserMode,
    isMentorSetup,
    openMentorModal,
    mentorProfile,
    authUser,
    authLoading,
    signOut,
    notificationCount,
  } = useAppContext()
  const [notificationOpen, setNotificationOpen] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const desktopUserMenuTriggerId = "site-header-user-menu-trigger-desktop"
  const mobileUserMenuTriggerId = "site-header-user-menu-trigger-mobile"
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"
  const userDisplayName =
    (authUser?.user_metadata?.full_name as string | undefined) ??
    (authUser?.user_metadata?.name as string | undefined) ??
    authUser?.email ??
    "User"
  const userAvatarUrl =
    (authUser?.user_metadata?.avatar_url as string | undefined) ??
    (authUser?.user_metadata?.picture as string | undefined) ??
    ""
  const userInitials = userDisplayName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  const menteeNav = [
    { href: "/", label: t("Home", "首页") },
    { href: "/discover", label: t("Discover", "发现导师") },
    { href: "/dashboard", label: t("Dashboard", "控制台") },
  ]

  const mentorNav = [
    { href: "/", label: t("Home", "首页") },
    { href: "/dashboard", label: t("Mentor Dashboard", "导师控制台") },
    { href: mentorProfilePath, label: t("My Public Profile", "我的公開頁面") },
  ]

  const navItems = userMode === "mentor" && isMentorSetup ? mentorNav : menteeNav

  const handleModeSwitch = async (nextMode: "mentee" | "mentor") => {
    const ok = await switchUserMode(nextMode)
    if (!ok) {
      toast.error(t("Failed to switch mode.", "切换模式失败。"))
      return
    }
    if (nextMode === "mentee" && pathname.startsWith("/mentor/")) {
      router.push("/discover")
    }
  }

  const handleSignOut = async () => {
    try {
      await signOut()
      router.push("/sign-out")
    } catch {
      toast.error(t("Failed to sign out.", "退出登录失败。"))
    }
  }

  return (
    <>
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 lg:px-8">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2">
          <span className="text-base font-semibold tracking-tight text-foreground">
            Global Bridge
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              className={cn(
                "text-sm transition-colors",
                pathname === item.href
                  ? "font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-4 md:flex">
          {/* Mode toggle or Become a Mentor */}
          {isMentorSetup ? (
            <button
              onClick={async () => {
                const nextMode = userMode === "mentee" ? "mentor" : "mentee"
                await handleModeSwitch(nextMode)
              }}
              className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {userMode === "mentee"
                ? t("Switch to Mentor", "切换到导师")
                : t("Switch to Mentee", "切换到学员")}
            </button>
          ) : (
            <>
              {authLoading ? (
                <span
                  className="inline-flex h-9 w-9 items-center justify-center"
                  aria-label={t("Loading session", "载入登录状态")}
                >
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </span>
              ) : authUser ? (
                <button
                  onClick={() => openMentorModal("create")}
                  className="text-sm font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground transition-colors"
                >
                  {t("Become a Mentor", "成为导师")}
                </button>
              ) : (
                <Link
                  href="/login"
                  className="text-sm font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground transition-colors"
                >
                  {t("Sign in", "登录")}
                </Link>
              )}
            </>
          )}

          {!authLoading && authUser && (
            <>
              {/* Notification bell */}
              <button
                onClick={() => setNotificationOpen(true)}
                className="relative rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground"
                aria-label={t("Notifications", "通知")}
              >
                <Bell className="h-4.5 w-4.5" />
                {notificationCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-0.5 text-[9px] font-semibold text-background tabular-nums">
                    {notificationCount > 99 ? "99+" : notificationCount}
                  </span>
                )}
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    id={desktopUserMenuTriggerId}
                    className="rounded-full outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Avatar className="h-8 w-8 border border-border">
                      <AvatarImage src={userAvatarUrl} alt={userDisplayName} />
                      <AvatarFallback className="bg-secondary text-xs font-medium text-foreground">
                        {userInitials || "AL"}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 border-border">
                  <DropdownMenuItem asChild>
                    <Link href="/profile">{t("Profile", "个人资料")}</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard">{t("Dashboard", "控制台")}</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut}>
                    {t("Sign out", "退出")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}

          <ThemeToggle />
          {/* Language toggle */}
          <button
            onClick={() => setLocale(locale === "en" ? "zh" : "en")}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            {locale === "en" ? "中文" : "EN"}
          </button>

          {/* Mobile menu toggle */}
          <Button
            variant="ghost"
            size="sm"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>

        {/* Mobile toggle (visible on small screens) */}
        <div className="flex items-center gap-2 md:hidden">
          {!authLoading && authUser && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  id={mobileUserMenuTriggerId}
                  className="rounded-full outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar className="h-8 w-8 border border-border">
                    <AvatarImage src={userAvatarUrl} alt={userDisplayName} />
                    <AvatarFallback className="bg-secondary text-xs font-medium text-foreground">
                      {userInitials || "AL"}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 border-border">
                <DropdownMenuItem asChild>
                  <Link href="/profile">{t("Profile", "个人资料")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard">{t("Dashboard", "控制台")}</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                >
                  {t("Sign out", "退出")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <ThemeToggle />
          <button
            onClick={() => setLocale(locale === "en" ? "zh" : "en")}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            {locale === "en" ? "中文" : "EN"}
          </button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile nav */}
      {mobileMenuOpen && (
        <div className="border-t border-border bg-background px-4 py-3 md:hidden animate-in fade-in slide-in-from-top-2 duration-200">
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href + item.label}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "rounded-sm px-3 py-2 text-sm transition-colors",
                  pathname === item.href
                    ? "font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            ))}

            <div className="my-1.5 h-px bg-border" />

            {isMentorSetup ? (
              <button
                onClick={async () => {
                  setMobileMenuOpen(false)
                  const nextMode = userMode === "mentee" ? "mentor" : "mentee"
                  await handleModeSwitch(nextMode)
                }}
                className="flex items-center gap-1.5 rounded-sm px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {userMode === "mentee"
                  ? t("Switch to Mentor", "切换到导师")
                  : t("Switch to Mentee", "切换到学员")}
              </button>
            ) : (
              <>
                {authLoading ? (
                  <span
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground"
                    aria-label={t("Loading session", "载入登录状态")}
                  >
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    {t("Loading…", "载入中…")}
                  </span>
                ) : authUser ? (
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false)
                      openMentorModal("create")
                    }}
                    className="px-3 py-2 text-left text-sm font-medium text-foreground underline underline-offset-4"
                  >
                    {t("Become a Mentor", "成为导师")}
                  </button>
                ) : (
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 text-left text-sm font-medium text-foreground underline underline-offset-4"
                  >
                    {t("Sign in", "登录")}
                  </Link>
                )}
              </>
            )}

            {!authLoading && authUser && (
              <>
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-sm px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("Profile", "个人资料")}
                </Link>
                <button
                  onClick={async () => {
                    setMobileMenuOpen(false)
                    await handleSignOut()
                  }}
                  className="rounded-sm px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("Sign out", "退出")}
                </button>
              </>
            )}
          </nav>
        </div>
      )}
    </header>

    <NotificationSidebar
      open={notificationOpen}
      onOpenChange={setNotificationOpen}
      userName={userDisplayName}
    />
    </>
  )
}
