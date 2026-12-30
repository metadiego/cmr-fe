"use client";

import { useTranslations } from "next-intl";

import { QUICK_RANGE_KINDS, type QuickRangeKind } from "@/lib/comunicaciones/callcenter-dashboard";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";

export type CallcenterRangeKind = QuickRangeKind | "custom";

// The prominent, full-width range picker (cmr-be #891, handoff-callcenter-rango-de-fechas-y-metricas.md
// §1): the owner's own 5 named presets plus a calendar range. Shared by the dashboard and the
// Captures screen (handoff-callcenter-marypili-y-capturas.md §3: "el mismo componente").
export function CallcenterRangePicker({
  kind,
  customFrom,
  customTo,
  onPick,
  onCustomFrom,
  onCustomTo,
  datesAlwaysVisible = false,
  className,
}: {
  kind: CallcenterRangeKind;
  customFrom: string;
  customTo: string;
  onPick: (kind: CallcenterRangeKind) => void;
  onCustomFrom: (v: string) => void;
  onCustomTo: (v: string) => void;
  /** Both dates stay on screen and take the place of the "custom" button: changing one is picking a range. */
  datesAlwaysVisible?: boolean;
  /** Default is `w-full` (its own standalone row, as every existing caller uses it) — the supervision
   *  dashboard's compact filter bar (handoff-perdidas-supervision-pantalla-completa.md) passes
   *  `w-auto` so it shrinks to its own content instead of claiming the whole row and pushing every
   *  other filter onto the next line. */
  className?: string;
}) {
  const t = useTranslations("callcenter");
  return (
    <div className={cn("flex w-full flex-wrap items-center gap-3 rounded-xl border bg-card p-3 shadow-xs", className)}>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("rangeAriaLabel")}>
        {QUICK_RANGE_KINDS.map((k: QuickRangeKind) => (
          <Button key={k} type="button" size="sm" variant={kind === k ? "default" : "outline"} onClick={() => onPick(k)}>
            {t(`range.${k}`)}
          </Button>
        ))}
        {!datesAlwaysVisible && (
          <Button type="button" size="sm" variant={kind === "custom" ? "default" : "outline"} onClick={() => onPick("custom")}>
            {t("range.custom")}
          </Button>
        )}
      </div>
      {(datesAlwaysVisible || kind === "custom") && (
        <div className="flex flex-wrap items-center gap-2">
          <DatePicker value={customFrom} onChange={onCustomFrom} className="h-9 w-[150px]" />
          <span className="text-sm text-muted-foreground">{t("rangeTo")}</span>
          <DatePicker value={customTo} min={customFrom} onChange={onCustomTo} className="h-9 w-[150px]" />
        </div>
      )}
    </div>
  );
}
