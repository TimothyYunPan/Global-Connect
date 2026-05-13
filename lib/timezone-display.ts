/** Viewer browser IANA zone (e.g. Asia/Taipei). Client-only meaningful for “where am I”. */
export function getViewerIanaTimezone(): string {
  if (typeof Intl === "undefined") return "UTC"
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC"
  } catch {
    return "UTC"
  }
}

/** True if `tz` is accepted by the runtime as an IANA zone id (server or browser). */
export function isValidIanaTimezone(tz: string): boolean {
  const s = tz.trim()
  if (!s) return false
  try {
    Intl.DateTimeFormat(undefined, { timeZone: s }).format(new Date())
    return true
  } catch {
    return false
  }
}

/**
 * Short human-readable label for an IANA timezone id.
 * Pass `displayLocale` from `useI18n().locale` so labels match app language (English UI stays English even when the OS/browser is Chinese).
 */
export function formatIanaTimezoneLabel(
  iana: string,
  displayLocale: "en" | "zh" = "en",
): string {
  const tz = iana.trim() || "UTC"
  const intlLocale = displayLocale === "zh" ? "zh-TW" : "en-US"
  try {
    const parts = new Intl.DateTimeFormat(intlLocale, {
      timeZone: tz,
      timeZoneName: "longGeneric",
    }).formatToParts(new Date())
    const name = parts.find((p) => p.type === "timeZoneName")?.value?.trim()
    if (name) return name
  } catch {
    /* invalid tz string */
  }
  if (tz.includes("/")) {
    return tz
      .split("/")
      .pop()!
      .replace(/_/g, " ")
  }
  return tz
}

/**
 * UI label for an IANA zone id: title-case each part (`asia/taipei` → `Asia/Taipei`, `America/New_York` unchanged).
 * Keeps common short tokens like `UTC` / `GMT` all caps.
 */
export function formatIanaIdForDisplay(id: string): string {
  const s = id.trim()
  if (!s) return ""
  const keepUpper = new Set(["UTC", "GMT", "UCT"])
  return s
    .split("/")
    .map((segment) =>
      segment
        .split("_")
        .map((word) => {
          const up = word.toUpperCase()
          if (keepUpper.has(up)) return up
          if (!word) return word
          return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        })
        .join("_"),
    )
    .join("/")
}
