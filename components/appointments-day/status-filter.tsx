"use client"

import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { UnfoldMoreIcon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import {
  FILTER_CONTROL,
  FILTER_GROUP,
  FILTER_LABEL,
} from "@/components/appointments-day/filter-layout"
import { cn } from "@/lib/utils"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

// The Citas screen's "Estado" picker: several stages at once (the one each row shows in its Estado
// column); nothing picked = every stage. Same look as the Type picker next to it.
export function StatusFilter({
  options,
  picked,
  onChange,
}: {
  /** The stages offered (the day's, plus any picked), in lifecycle order; null while the day loads. */
  options: string[] | null
  picked: string[]
  onChange: (stages: string[]) => void
}) {
  const t = useTranslations("appointmentsDay.statusFilter")
  const tStage = useTranslations("lifecycle.stage")
  const summary =
    picked.length === 0
      ? t("any")
      : picked.length === 1
        ? tStage(picked[0])
        : t("count", { count: picked.length })
  const toggle = (stage: string, on: boolean) =>
    onChange(on ? [...picked, stage] : picked.filter((p) => p !== stage))

  return (
    <div className={FILTER_GROUP}>
      <span className={FILTER_LABEL}>{t("label")}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn(FILTER_CONTROL, "justify-between font-normal")}
            disabled={options === null}
            aria-label={t("label")}
          >
            <span className="truncate">{summary}</span>
            <HugeiconsIcon
              icon={UnfoldMoreIcon}
              strokeWidth={2}
              className="size-4 text-muted-foreground"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-80 w-56 overflow-y-auto"
        >
          {options !== null && options.length === 0 && (
            <p className="px-3 py-2 text-sm text-muted-foreground">
              {t("empty")}
            </p>
          )}
          {options?.map((stage) => (
            <DropdownMenuCheckboxItem
              key={stage}
              checked={picked.includes(stage)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(on) => toggle(stage, on)}
            >
              <span className="truncate">{tStage(stage)}</span>
            </DropdownMenuCheckboxItem>
          ))}
          {picked.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onChange([])}>
                {t("clear")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
