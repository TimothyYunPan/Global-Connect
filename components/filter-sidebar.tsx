"use client"

import { useI18n } from "@/lib/i18n"
import { ORIGINS, DESTINATIONS, INDUSTRIES, INDUSTRIES_ZH, LANGUAGES, LANGUAGES_ZH } from "@/lib/data"
import { cn } from "@/lib/utils"

export interface Filters {
  origins: string[]
  destinations: string[]
  industries: string[]
  languages: string[]
}

interface FilterSidebarProps {
  filters: Filters
  onFiltersChange: (filters: Filters) => void
}

export function FilterSidebar({ filters, onFiltersChange }: FilterSidebarProps) {
  const { t } = useI18n()

  const toggleFilter = (category: keyof Filters, value: string) => {
    const current = filters[category]
    const updated = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value]
    onFiltersChange({ ...filters, [category]: updated })
  }

  const activeCount =
    filters.origins.length +
    filters.destinations.length +
    filters.industries.length +
    filters.languages.length

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {t("Filters", "篩選條件")}
        </span>
        {activeCount > 0 && (
          <button
            onClick={() =>
              onFiltersChange({ origins: [], destinations: [], industries: [], languages: [] })
            }
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            {t("Clear all", "清除")}
          </button>
        )}
      </div>

      {/* Origin Region */}
      <div>
        <p className="mb-3 text-xs font-medium text-muted-foreground">
          {t("Origin Region", "來源地區")}
        </p>
        <div className="space-y-1">
          {ORIGINS.map((origin) => (
            <button
              key={origin.label}
              onClick={() => toggleFilter("origins", origin.label)}
              className={cn(
                "block w-full text-left py-1 text-sm transition-colors",
                filters.origins.includes(origin.label)
                  ? "font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {origin.flag} {t(origin.label, origin.labelZh)}
            </button>
          ))}
        </div>
      </div>

      {/* Destination */}
      <div>
        <p className="mb-3 text-xs font-medium text-muted-foreground">
          {t("Destination Country", "目的地國家")}
        </p>
        <div className="space-y-1">
          {DESTINATIONS.map((dest) => (
            <button
              key={dest.label}
              onClick={() => toggleFilter("destinations", dest.label)}
              className={cn(
                "block w-full text-left py-1 text-sm transition-colors",
                filters.destinations.includes(dest.label)
                  ? "font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {dest.flag} {t(dest.label, dest.labelZh)}
            </button>
          ))}
        </div>
      </div>

      {/* Industry */}
      <div>
        <p className="mb-3 text-xs font-medium text-muted-foreground">
          {t("Industry", "行業")}
        </p>
        <div className="space-y-1">
          {INDUSTRIES.map((industry, idx) => (
            <button
              key={industry}
              onClick={() => toggleFilter("industries", industry)}
              className={cn(
                "block w-full text-left py-1 text-sm transition-colors",
                filters.industries.includes(industry)
                  ? "font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t(industry, INDUSTRIES_ZH[idx])}
            </button>
          ))}
        </div>
      </div>

      {/* Language */}
      <div>
        <p className="mb-3 text-xs font-medium text-muted-foreground">
          {t("Language", "語言")}
        </p>
        <div className="flex flex-wrap gap-2">
          {LANGUAGES.map((lang, idx) => (
            <button
              key={lang}
              onClick={() => toggleFilter("languages", lang)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                filters.languages.includes(lang)
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
              )}
            >
              {t(lang, LANGUAGES_ZH[idx])}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
