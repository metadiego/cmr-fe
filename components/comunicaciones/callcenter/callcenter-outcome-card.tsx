"use client";

import { useTranslations } from "next-intl";

import type { CallOutcome } from "@/lib/api/callcenter";
import { Panel } from "@/components/kit/panel";

const OUTCOMES: readonly CallOutcome[] = ["booked", "rescheduled", "cancelled", "confirmed", "transferred", "ended"];

// "Resultados de Marypili" (cmr-be #892, handoff-callcenter-marypili-y-capturas.md §2): a bar per
// outcome, same look as the hourly chart next to it.
export function CallcenterOutcomeCard({ byOutcome }: { byOutcome: { outcome: CallOutcome; total: number }[] }) {
  const t = useTranslations("callcenter");
  const totals = new Map(byOutcome.map((o) => [o.outcome, o.total]));
  const max = Math.max(1, ...byOutcome.map((o) => o.total));

  if (byOutcome.length === 0 || byOutcome.every((o) => o.total === 0)) {
    return (
      <Panel title={t("outcomeTitle")}>
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">{t("outcomeEmpty")}</p>
      </Panel>
    );
  }

  return (
    <Panel title={t("outcomeTitle")}>
      <div className="space-y-2 px-5 py-4">
        {OUTCOMES.map((o) => {
          const total = totals.get(o) ?? 0;
          return (
            <div key={o} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-xs text-muted-foreground">{t(`outcome.${o}`)}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.max(total > 0 ? 4 : 0, (total / max) * 100)}%` }} />
              </div>
              <span className="w-8 shrink-0 text-right text-xs tabular-nums">{total}</span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
