/** Fallback when `Intl.supportedValuesOf("timeZone")` is unavailable (older runtimes). */
const FALLBACK_IANA_ZONES = [
  "UTC",
  "Asia/Taipei",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Asia/Hong_Kong",
  "Asia/Singapore",
  "Asia/Seoul",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Vancouver",
  "Australia/Sydney",
  "Pacific/Auckland",
] as const

/** Sorted IANA timezone identifiers for selection UI. */
export function listIanaTimezones(): string[] {
  try {
    const supported = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf
    if (typeof supported === "function") {
      const zones = supported.call(Intl, "timeZone")
      if (Array.isArray(zones) && zones.length > 0) {
        return [...zones].sort((a, b) => a.localeCompare(b))
      }
    }
  } catch {
    /* ignore */
  }
  return [...FALLBACK_IANA_ZONES]
}
