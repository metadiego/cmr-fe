"use client";

import { useTranslations } from "next-intl";

import type { CallsPageStats } from "@/lib/comunicaciones/calls-page-stats";
import { Panel, EmptyState, RecordTable, Th, Td } from "@/components/kit/panel";

// Handoff §3: an hourly chart + a per-person table (whoever it last rang at), with the peak hour and,
// for whoever may rank people, the person with the most missed calls called out.
export function CallcenterMissedReport({ report, byHour }: { report: CallsPageStats["missed"]; byHour: CallsPageStats["byHour"] }) {
  const t = useTranslations("callcenter");
  const maxHour = Math.max(1, ...byHour.map((h) => h.missed));

  if (report.total === 0) {
    return <EmptyState>{t("missedEmpty")}</EmptyState>;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("missedTotal")}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{report.total}</p>
        </div>
        {report.peakHour && (
          <div className="rounded-xl border bg-card p-4 shadow-xs">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("missedPeakHour")}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{t("hourlyTooltip", { hour: report.peakHour.hour, total: report.peakHour.missed })}</p>
          </div>
        )}
        {report.topPerson && (
          <div className="rounded-xl border bg-card p-4 shadow-xs">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("missedTopPerson")}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {report.topPerson.staffName ?? t("unknownPerson")} ({report.topPerson.missed})
            </p>
          </div>
        )}
      </div>

      <Panel title={t("hourlyTitle")}>
        <div className="flex gap-1 px-5 py-4" style={{ height: 140 }}>
          {byHour.map((h) => (
            <div key={h.hour} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={t("hourlyTooltip", { hour: h.hour, total: h.missed })}>
              <div className="flex w-full flex-1 items-end">
                <div className="w-full rounded-t bg-destructive/70" style={{ height: `${Math.max(2, (h.missed / maxHour) * 100)}%` }} />
              </div>
              <span className="text-[9px] text-muted-foreground tabular-nums">{h.hour % 3 === 0 ? h.hour : ""}</span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title={t("missedByPersonTitle")}>
        <RecordTable
          head={
            <>
              <Th>{t("colOperator")}</Th>
              <Th right>{t("missedColCount")}</Th>
            </>
          }
        >
          {report.people.map((e) => (
            <tr key={e.staffId ?? "unknown"}>
              <Td>{e.staffName ?? <span className="text-muted-foreground">{t("unknownPerson")}</span>}</Td>
              <Td className="text-right tabular-nums">{e.missed}</Td>
            </tr>
          ))}
        </RecordTable>
      </Panel>
    </div>
  );
}
