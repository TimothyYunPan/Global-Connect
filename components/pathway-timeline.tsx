"use client"

import { GraduationCap, Briefcase, MapPin } from "lucide-react"
import type { Milestone } from "@/lib/data"
import { cn } from "@/lib/utils"

interface PathwayTimelineProps {
  milestones: Milestone[]
  variant?: "horizontal" | "vertical"
  compact?: boolean
}

export function PathwayTimeline({ milestones, variant = "horizontal", compact = false }: PathwayTimelineProps) {
  const getIcon = (type: Milestone["type"]) => {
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

  if (variant === "vertical") {
    return (
      <div className="flex flex-col gap-0">
        {milestones.map((milestone, index) => (
          <div key={index} className="flex items-start gap-4">
            <div className="flex flex-col items-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background">
                {milestone.flag ? (
                  <span className="text-base">{milestone.flag}</span>
                ) : (
                  <span className="text-muted-foreground">{getIcon(milestone.type)}</span>
                )}
              </div>
              {index < milestones.length - 1 && (
                <div className="h-8 w-px bg-border" />
              )}
            </div>
            <div className="flex-1 pt-1.5 pb-4">
              <p className="text-sm font-medium text-foreground">{milestone.label}</p>
              {milestone.year && (
                <p className="text-xs text-muted-foreground">{milestone.year}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    )
  }

  // Horizontal: thin line connecting small circular flags
  return (
    <div className={cn("flex items-center", compact ? "gap-0" : "gap-0")}>
      {milestones.map((milestone, index) => (
        <div key={index} className="flex items-center">
          <div className="flex flex-col items-center gap-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background">
              {milestone.flag ? (
                <span className="text-sm">{milestone.flag}</span>
              ) : (
                <span className="text-muted-foreground">{getIcon(milestone.type)}</span>
              )}
            </div>
            {!compact && (
              <div className="text-center">
                <p className="text-[11px] font-medium text-foreground leading-tight whitespace-nowrap">
                  {milestone.label.split(",")[0]}
                </p>
                {milestone.year && (
                  <p className="text-[10px] text-muted-foreground">{milestone.year}</p>
                )}
              </div>
            )}
          </div>
          {index < milestones.length - 1 && (
            <div className={cn("h-px bg-border", compact ? "w-4 mx-1" : "w-8 mx-1 mb-8")} />
          )}
        </div>
      ))}
    </div>
  )
}
