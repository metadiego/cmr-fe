"use client";

import { useTranslations } from "next-intl";

import type { MissedAssignedSupervisionByDayRow } from "@/lib/api/callcenter-missed-assigned";
import { Panel, EmptyState } from "@/components/kit/panel";

// cmr-be #915, handoff §Pantalla 5: "línea o barras pequeñas" — small inline bars (same idiom as the
// existing funnel's step bars) rather than pulling in a charting library for one small strip.
export function CallcenterSupervisionByDay({ byDay }: { byDay: readonly MissedAssignedSupervisionByDayRow[] }) {
  const t = useTranslations("callcenter.supervision");
  const max = Math.max(1, ...byDay.map((d) => d.assigned));

  return (
    <Panel title={t("byDay.title")}>
      {byDay.length === 0 ? (
        <EmptyState>{t("byDay.empty")}</EmptyState>
      ) : (
        <div className="flex items-end gap-2 overflow-x-auto p-5">
          {byDay.map((d) => (
            <div key={d.day} className="flex min-w-14 flex-col items-center gap-1">
              <div className="flex h-24 w-full items-end gap-0.5">
                <Bar value={d.assigned} max={max} className="bg-muted-foreground/30" label={t("byDay.assigned")} />
                <Bar value={d.calledBack} max={max} className="bg-primary/60" label={t("byDay.calledBack")} />
                <Bar value={d.booked} max={max} className="bg-primary" label={t("byDay.booked")} />
              </div>
              <span className="text-[11px] tabular-nums text-muted-foreground">{d.day.slice(5)}</span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function Bar({ value, max, className, label }: { value: number; max: number; className: string; label: string }) {
  return (
    <div
      title={`${label}: ${value}`}
      className={`w-full rounded-sm ${className}`}
      style={{ height: `${Math.max(2, Math.round((value / max) * 100))}%` }}
    />
  );
}
