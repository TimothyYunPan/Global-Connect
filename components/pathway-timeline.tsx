"use client"

import { Fragment } from "react"
import { GraduationCap, Briefcase, MapPin } from "lucide-react"
import type { Milestone } from "@/lib/data"
import { formatMonthRangeShort, legacyYearToStartMonth } from "@/lib/milestone-time"
import { cn } from "@/lib/utils"

interface PathwayTimelineProps {
  milestones: Milestone[]
  variant?: "horizontal" | "vertical"
  compact?: boolean
}

function getIcon(type: Milestone["type"]) {
  switch (type) {
    case "origin":
      return <MapPin className="h-3 w-3" />
    case "education":
      return <GraduationCap className="h-3 w-3" />
    case "destination":
      return <MapPin className="h-3 w-3" />
    case "career":
      return <Briefcase className="h-3 w-3" />
  }
}

/** Rail height matches circle so the 1px line stays vertically centered with icons when columns differ in label height. */
function PathConnector({ compact }: { compact: boolean }) {
  const rail = compact ? "h-6" : "h-7"
  return (
    <div className={cn("flex shrink-0 items-center justify-center", rail)} aria-hidden>
      <div
        className={cn("bg-border", compact ? "mx-0.5 h-px w-3" : "mx-1 h-px w-5 sm:w-7")}
      />
    </div>
  )
}

/**
 * Pathway: when the region changes, a dedicated circle shows the flag + month range (except the first country — no time).
 * Every milestone always has its own circle with the type icon (education / career / …) + label — no time there.
 */
export function PathwayTimeline({ milestones, variant = "horizontal", compact = false }: PathwayTimelineProps) {
  let prevFlag: string | undefined

  if (variant === "vertical") {
    let sawEarlierFlagCountryColumn = false
    return (
      <div className="flex flex-col gap-0">
        {milestones.map((milestone, index) => {
          const showFlag = Boolean(milestone.flag) && milestone.flag !== prevFlag
          if (milestone.flag) prevFlag = milestone.flag
          const rangeForMove = showFlag
            ? formatMonthRangeShort(
                milestone.startMonth ?? legacyYearToStartMonth(milestone.year),
                milestone.endMonth
              )
            : null

          const showTimeUnderFlag = Boolean(rangeForMove) && sawEarlierFlagCountryColumn
          if (showFlag && milestone.flag) {
            sawEarlierFlagCountryColumn = true
          }

          return (
            <div key={index} className="flex items-start gap-4">
              <div className="flex flex-col items-center">
                {showFlag && milestone.flag && (
                  <>
                    <div className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background">
                      <span className="text-base leading-none" role="img" aria-hidden>
                        {milestone.flag}
                      </span>
                    </div>
                    {showTimeUnderFlag && (
                      <p className="mt-1 text-xs tabular-nums text-muted-foreground">{rangeForMove}</p>
                    )}
                    {index < milestones.length - 1 && <div className="my-1 h-3 w-px bg-border" aria-hidden />}
                  </>
                )}
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background">
                  <span className="text-muted-foreground">{getIcon(milestone.type)}</span>
                </div>
                {index < milestones.length - 1 && <div className="h-8 w-px bg-border" />}
              </div>
              <div className="min-w-0 flex-1 pt-1.5 pb-4">
                <p className="break-words text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                  {milestone.label}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  const circleClass = compact ? "h-6 w-6" : "h-7 w-7"
  const flagSize = compact ? "text-xs" : "text-sm"
  const labelClass = compact
    ? "mt-1 line-clamp-2 w-full max-w-full break-words px-0.5 text-center text-[9px] font-medium leading-tight text-foreground [overflow-wrap:anywhere]"
    : "mt-1.5 line-clamp-4 w-full max-w-[6.25rem] break-words px-0.5 text-center text-[10px] font-medium leading-snug text-foreground [overflow-wrap:anywhere] sm:max-w-[8rem]"
  const timeUnderFlagClass = compact
    ? "mt-1 line-clamp-1 w-full max-w-[3rem] px-0.5 text-center text-[7px] tabular-nums text-muted-foreground"
    : "mt-1 line-clamp-1 w-full px-0.5 text-center text-[8px] font-normal tabular-nums text-muted-foreground"

  const colWidth = compact ? "w-[3rem]" : "w-[4.5rem] sm:w-24"

  let sawEarlierFlagCountryColumn = false

  // Compact (cards): single row + horizontal scroll. Full profile: wrap to next row, fixed side padding from parent.
  const scrollSingleRow = compact

  return (
    <div
      className={cn(
        "w-full min-w-0",
        scrollSingleRow && "overflow-x-auto [-webkit-overflow-scrolling:touch]"
      )}
    >
      <div
        className={cn(
          "flex justify-start gap-0 py-1",
          scrollSingleRow
            ? "min-w-min flex-nowrap items-center"
            : "flex-wrap content-start items-start gap-y-8"
        )}
      >
        {milestones.map((m, i) => {
          const showFlag = Boolean(m.flag) && m.flag !== prevFlag
          if (m.flag) prevFlag = m.flag

          const rangeForMove = showFlag
            ? formatMonthRangeShort(m.startMonth ?? legacyYearToStartMonth(m.year), m.endMonth)
            : null

          const showTimeUnderFlag = Boolean(rangeForMove) && sawEarlierFlagCountryColumn
          if (showFlag && m.flag) {
            sawEarlierFlagCountryColumn = true
          }

          return (
            <Fragment key={i}>
              {i > 0 && <PathConnector compact={compact} />}
              {showFlag && m.flag && (
                <>
                  <div className={cn("flex min-w-0 shrink-0 flex-col items-center overflow-hidden", colWidth)}>
                    <div
                      className={cn(
                        "flex shrink-0 items-center justify-center rounded-full border border-border bg-background",
                        circleClass
                      )}
                    >
                      <span className={flagSize} role="img" aria-hidden>
                        {m.flag}
                      </span>
                    </div>
                    {showTimeUnderFlag && <p className={timeUnderFlagClass}>{rangeForMove}</p>}
                  </div>
                  <PathConnector compact={compact} />
                </>
              )}
              <div className={cn("flex min-w-0 shrink-0 flex-col items-center overflow-hidden", colWidth)}>
                <div
                  className={cn(
                    "flex shrink-0 items-center justify-center rounded-full border border-border bg-background",
                    circleClass
                  )}
                >
                  <span className="text-muted-foreground">{getIcon(m.type)}</span>
                </div>
                {!compact && (
                  <p className={labelClass} title={m.label}>
                    {m.label}
                  </p>
                )}
              </div>
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}
