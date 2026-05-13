"use client"

import { useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { listIanaTimezones } from "@/lib/iana-timezone-options"
import { formatIanaIdForDisplay, getViewerIanaTimezone } from "@/lib/timezone-display"
import { useI18n } from "@/lib/i18n"

export type MentorTimezoneSettingProps = {
  /** Current IANA id — typically saved listing TZ, or device TZ when never customized. */
  value: string
  onPick: (tz: string) => void | Promise<void>
  disabled?: boolean
}

export function MentorTimezoneSetting({ value, onPick, disabled }: MentorTimezoneSettingProps) {
  const { t } = useI18n()
  const allZones = useMemo(() => listIanaTimezones(), [])

  const zonesForSelect = useMemo(() => {
    const v = value.trim()
    if (v && !allZones.includes(v)) {
      return [v, ...allZones]
    }
    return allZones
  }, [allZones, value])

  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        <Label className="text-xs font-medium text-foreground">
          {t("Timezone for your schedule", "開放時段使用的時區")}
        </Label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-2">
          <Select
            value={value.trim() !== "" ? value : undefined}
            onValueChange={(v) => void onPick(v)}
            disabled={disabled}
          >
            <SelectTrigger className="h-9 w-full min-w-0 max-w-md text-left sm:flex-1">
              <SelectValue placeholder={t("Select a timezone", "選擇時區")} />
            </SelectTrigger>
            <SelectContent className="max-h-[min(60vh,320px)]">
              {zonesForSelect.map((z) => (
                <SelectItem key={z} value={z} className="font-mono text-xs">
                  {formatIanaIdForDisplay(z)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 w-full shrink-0 sm:w-auto"
            disabled={disabled}
            onClick={() => void onPick(getViewerIanaTimezone())}
          >
            {t("Local timezone", "所在地時區")}
          </Button>
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {t(
          "Starts as your device timezone until you pick another and save.",
          "預設為裝置時區；若曾選過並儲存，則沿用你設定的時區。",
        )}
      </p>
    </div>
  )
}
