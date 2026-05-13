/** Fired so `MentorDashboard` can switch to the Availability tab (works when already on `/dashboard`). */
export const OPEN_MENTOR_AVAILABILITY_EVENT = "gc:open-mentor-availability"

/**
 * Opens mentor availability: updates hash, notifies listeners, or full-navigates if not on dashboard.
 * Use from notification sidebar / appointment rows instead of relying on `hashchange` alone (Next.js
 * client navigations to the same path often skip `hashchange`).
 */
export function requestOpenMentorAvailability(onNavigate?: () => void) {
  if (typeof window === "undefined") return
  onNavigate?.()
  const onDashboard = window.location.pathname === "/dashboard"
  if (onDashboard) {
    window.history.replaceState(null, "", "/dashboard#mentor-availability")
  }
  window.dispatchEvent(new CustomEvent(OPEN_MENTOR_AVAILABILITY_EVENT))
  if (!onDashboard) {
    window.location.assign("/dashboard#mentor-availability")
  }
}
