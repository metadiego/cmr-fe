"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import type { LiveCall } from "@/lib/api/callcenter";
import { filterLiveCalls, isLiveRowStale, type LiveDirectionFilter } from "@/lib/comunicaciones/callcenter-dashboard";
import { Panel, EmptyState } from "@/components/kit/panel";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/kit/segmented-control";

const PBX_LABEL_KEY: Record<string, "pbxUcm" | "pbx3cx"> = {
  "ucm-bayamon": "pbxUcm",
  "3cx": "pbx3cx",
};

// Handoff en-vivo-por-llamada (cmr-be #851, both PBXs): ONE ROW PER CALL, never grouped by
// extension — two simultaneous calls on the same extension or queue are two rows, and a row
// disappears on its own once its call ends (the BE no longer sends a "libre" row to replace it). A
// stale `agentReportedAt` still shows "sin datos," never a frozen timestamp dressed up as live.
export function CallcenterLivePanel({ calls }: { calls: LiveCall[] }) {
  const t = useTranslations("callcenter");
  const [now, setNow] = React.useState(() => new Date());
  const [filter, setFilter] = React.useState<LiveDirectionFilter>("all");
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);

  const rows = filterLiveCalls(calls, filter);

  return (
    <Panel title={`${t("liveTitle")} (${calls.length})`}>
      <div className="px-4 pb-2">
        <SegmentedControl
          ariaLabel={t("colDirection")}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("liveFilterAll") },
            { value: "entrante", label: t("direction.entrante") },
            { value: "saliente", label: t("direction.saliente") },
            { value: "interna", label: t("direction.interna") },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState>{t("liveEmpty")}</EmptyState>
      ) : (
        <ul className="divide-y">
          {rows.map((c) => {
            const stale = isLiveRowStale(c.agentReportedAt, now);
            const number = c.direction === "saliente" ? c.toNumber : (c.from ?? c.toNumber);
            const person = c.patientName
              ? `${c.patientName}${c.patientRecord ? ` · ${c.patientRecord}` : ""}`
              : c.staffName;
            const extensionText = c.extension === "-" ? t("unassigned") : t("extension", { extension: c.extension });
            const subline = [
              person ? extensionText : null,
              c.direction ? t(`direction.${c.direction}`) : null,
              number,
              c.clinicName,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={c.id} className="space-y-1 px-4 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-wrap items-center gap-1">
                    <Badge variant="outline">{PBX_LABEL_KEY[c.pbx] ? t(PBX_LABEL_KEY[c.pbx]) : c.pbx}</Badge>
                    {c.channel && c.channel !== "normal" && (
                      <Badge variant="secondary">{t.has(`channel.${c.channel}`) ? t(`channel.${c.channel}`) : c.channel}</Badge>
                    )}
                    {c.onHold && <Badge variant="warning">{t("liveOnHold")}</Badge>}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {stale ? t("liveNoData") : t("liveStatus", { status: c.status, seconds: c.elapsedSeconds })}
                  </span>
                </div>
                <p className="truncate font-medium">{person ?? extensionText}</p>
                {subline && <p className="truncate text-xs text-muted-foreground">{subline}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
