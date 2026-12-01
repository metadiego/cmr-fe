"use client"

import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { shiftDay } from "@/lib/agenda/appointment-form"
import { cn } from "@/lib/utils"

/** A part of the joined control: square inside, full height, a soft inset focus ring (the button's
 *  default 3px ring looked like a heavy frame around the date once the calendar closed). */
const SEGMENT =
  "h-full rounded-none hover:bg-muted aria-expanded:bg-muted focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"

// The day selector of a day screen (Citas, Centro de Pacientes): previous · day · next as one joined
// control, and «Hoy» next to it, greyed while the day shown is already today. `size` matches the
// controls beside it: "sm" (h-8) next to small buttons, "default" (h-9) next to inputs.
export function DayStepper({
  date,
  today,
  onDate,
  size = "sm",
  showToday = true,
  className,
}: {
  /** YYYY-MM-DD. */
  date: string
  /** YYYY-MM-DD, in the business time zone. */
  today: string
  onDate: (date: string) => void
  size?: "sm" | "default"
  /** The «Hoy» button next to the control (Citas hides it, owner 01-dec-2026). */
  showToday?: boolean
  className?: string
}) {
  const t = useTranslations("dayStepper")
  const h = size === "sm" ? "h-8" : "h-9"
  const square = size === "sm" ? "w-8" : "w-9"
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        className={cn(
          "inline-flex items-stretch overflow-hidden rounded-md border bg-card shadow-xs",
          h
        )}
      >
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(SEGMENT, square)}
          onClick={() => onDate(shiftDay(date, -1))}
          aria-label={t("prevDay")}
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
        </Button>
        <DatePicker
          value={date}
          onChange={(d) => d && onDate(d)}
          variant="button"
          displayFormat="dayWeekdayShort"
          aria-label={t("date")}
          className={cn(
            SEGMENT,
            "border-y-0 border-x-border bg-transparent px-3 font-medium"
          )}
        />
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(SEGMENT, square)}
          onClick={() => onDate(shiftDay(date, 1))}
          aria-label={t("nextDay")}
        >
          <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
        </Button>
      </div>
      {showToday && (
        <Button
          variant="outline"
          size="sm"
          className={cn("bg-card shadow-xs", h)}
          onClick={() => onDate(today)}
          disabled={date === today}
        >
          {t("today")}
        </Button>
      )}
    </div>
  )
}
