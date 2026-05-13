import type { Appointment } from "@/lib/data"

export interface DashboardMetrics {
  pending: number
  confirmed: number
  completed: number
  cancelled: number
}

export interface SidebarIdentity {
  fullName: string
  roleType: "mentee" | "mentor"
  bio: string
  preferredLanguage: "en" | "zh"
  pathwayOrigin: string
  pathwayDestination: string
}

export interface DashboardClientProps {
  authenticated: boolean
  initialAppointments: Appointment[]
  initialMetrics: DashboardMetrics
  sidebarIdentity: SidebarIdentity
  /** Scope used to build initial server-side appointments payload. */
  initialScope: "mentee" | "mentor"
}
