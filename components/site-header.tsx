"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, X, ArrowLeftRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n"
import { useAppContext } from "@/components/app-providers"
import { cn } from "@/lib/utils"
import { useState } from "react"

export function SiteHeader() {
  const { locale, setLocale, t } = useI18n()
  const { userMode, setUserMode, isMentorSetup, setMentorModalOpen, mentorProfile } = useAppContext()
  const pathname = usePathname()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const mentorProfilePath = mentorProfile?.mentorId ? `/mentor/${mentorProfile.mentorId}` : "/dashboard"

  const menteeNav = [
    { href: "/", label: t("Home", "首页") },
    { href: "/discover", label: t("Discover", "发现导师") },
    { href: "/dashboard", label: t("Dashboard", "控制台") },
  ]

  const mentorNav = [
    { href: "/", label: t("Home", "首页") },
    { href: "/dashboard", label: t("Mentor Dashboard", "导师控制台") },
    { href: mentorProfilePath, label: t("My Public Profile", "我的公开资料") },
  ]

  const navItems = userMode === "mentor" && isMentorSetup ? mentorNav : menteeNav

  return (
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
              onClick={() => setUserMode(userMode === "mentee" ? "mentor" : "mentee")}
              className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {userMode === "mentee"
                ? t("Switch to Mentor", "切换到导师")
                : t("Switch to Mentee", "切换到学员")}
            </button>
          ) : (
            <button
              onClick={() => setMentorModalOpen(true)}
              className="text-sm font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground transition-colors"
            >
              {t("Become a Mentor", "成为导师")}
            </button>
          )}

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
                onClick={() => {
                  setMobileMenuOpen(false)
                  setUserMode(userMode === "mentee" ? "mentor" : "mentee")
                }}
                className="flex items-center gap-1.5 rounded-sm px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {userMode === "mentee"
                  ? t("Switch to Mentor", "切换到导师")
                  : t("Switch to Mentee", "切换到学员")}
              </button>
            ) : (
              <button
                onClick={() => {
                  setMobileMenuOpen(false)
                  setMentorModalOpen(true)
                }}
                className="px-3 py-2 text-left text-sm font-medium text-foreground underline underline-offset-4"
              >
                {t("Become a Mentor", "成为导师")}
              </button>
            )}
          </nav>
        </div>
      )}
    </header>
  )
}
