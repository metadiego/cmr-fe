"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { getMissedRecovery, type MissedRecoveryItem } from "@/lib/api/callcenter";
import { lineLabel, formatLineNumber, quickRange, sortHangupFirst } from "@/lib/comunicaciones/callcenter-dashboard";
import { useResource } from "@/hooks/use-resource";
import { StatGrid, Stat } from "@/components/kit/panel";
import { DataTable, type Column } from "@/components/kit/data-table";
import { DayStepper } from "@/components/kit/day-stepper";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { CallcenterRecoveryCallbackButton } from "./callcenter-recovery-callback-button";
import { CallcenterNumberHistoryButton } from "./callcenter-number-history-button";
import { HangupBadge } from "./hangup-badge";

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-PR", { hour: "2-digit", minute: "2-digit" });
}

const PBX_LABEL_KEY: Record<string, string> = {
  "ucm-bayamon": "pbxUcm",
  "3cx": "pbx3cx",
  "vapi-marypili": "pbxMarypili",
};

// Handoff "por recuperar" (cmr-be #898, URGENT for 14-dic 08:00 AST): yesterday's missed calls across
// every line (UCM, 3CX, Marypili), one row per NUMBER so two people don't call the same patient back
// at once. A day stepper (defaults to YESTERDAY, not today) lets Monday reach Saturday/Sunday the same
// way any other day does.
export function CallcenterRecoveryPanel({ refreshKey }: { refreshKey: number }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const yesterday = React.useMemo(() => quickRange("yesterday", new Date()).from, []);
  const today = React.useMemo(() => quickRange("today", new Date()).from, []);
  const [day, setDay] = React.useState(yesterday);
  const [onlyPending, setOnlyPending] = React.useState(true);
  const [hangupFirst, setHangupFirst] = React.useState(false);

  const key = `${day}|${onlyPending}|${refreshKey}`;
  const { state, refresh } = useResource(
    () => getMissedRecovery(day, day, onlyPending ? "pending" : "all", null),
    [key],
  );
  const rowsState =
    state.kind === "ok"
      ? { kind: "ok" as const, data: hangupFirst ? sortHangupFirst(state.data.items) : state.data.items }
      : state;
  const report = state.kind === "ok" ? state.data : null;

  function statusText(item: MissedRecoveryItem): string {
    if (item.status === "called_back" && item.contact) {
      return t("recovery.calledBackBy", { staff: item.contact.staffName ?? "—", time: fmtTime(item.contact.at) });
    }
    if (item.status === "got_through" && item.contact) {
      return t("recovery.gotThroughBy", { staff: item.contact.staffName ?? "—", time: fmtTime(item.contact.at) });
    }
    if (item.status === "pending" && item.lastAttempt) {
      return t("recovery.attemptedBy", { staff: item.lastAttempt.staffName ?? "—", time: fmtTime(item.lastAttempt.at) });
    }
    return t(`recovery.${item.status}`);
  }

  const columns: Column<MissedRecoveryItem>[] = [
    {
      key: "number",
      header: t("recovery.colNumber"),
      cell: (i) => (
        <>
          <span className="block">{formatLineNumber(i.number)}</span>
          {i.hangupPattern && <HangupBadge pattern={i.hangupPattern} count={i.quickHangups} />}
        </>
      ),
    },
    {
      key: "lastAt",
      header: t("recovery.colLastAttempt"),
      cell: (i) =>
        i.attempts > 1 ? (
          <Tooltip content={t("recovery.firstAttemptAt", { time: fmtTime(i.firstAt) })}>
            <span>
              {fmtTime(i.lastAt)} · {t("recovery.attempts", { n: i.attempts })}
            </span>
          </Tooltip>
        ) : (
          fmtTime(i.lastAt)
        ),
    },
    {
      key: "line",
      header: t("colLine"),
      cell: (i) => (
        <>
          <span className="block">{lineLabel({ line: i.line, labelKey: i.labelKey }, tRoot.has, tRoot)}</span>
          <span className="block text-xs text-muted-foreground">{PBX_LABEL_KEY[i.pbx] ? t(PBX_LABEL_KEY[i.pbx]) : i.pbx}</span>
        </>
      ),
    },
    {
      key: "patient",
      header: t("colPatient"),
      cell: (i) =>
        i.patientId ? (
          <a href={`/patients/${i.patientId}`} className="text-left text-primary hover:underline">
            {i.patientName ?? t("colPatient")}
            {i.patientRecord ? ` #${i.patientRecord}` : ""}
          </a>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    { key: "status", header: t("colStatus"), cell: (i) => statusText(i) },
    {
      key: "actions",
      header: "",
      cell: (i) => (
        <div className="flex items-center justify-end gap-1.5">
          <CallcenterNumberHistoryButton callId={i.callId} />
          <CallcenterRecoveryCallbackButton item={i} onDone={refresh} />
        </div>
      ),
      align: "right",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <DayStepper date={day} today={today} onDate={setDay} />
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={!onlyPending} onCheckedChange={(v) => setOnlyPending(!v)} aria-label={t("recovery.onlyPending")} />
            {onlyPending ? t("recovery.onlyPending") : t("recovery.all")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={hangupFirst} onCheckedChange={setHangupFirst} aria-label={t("hangup.sortFirst")} />
            {t("hangup.sortFirst")}
          </label>
        </div>
      </div>

      {report && (
        <StatGrid variant="cards" cols={5}>
          <Stat label={t("recovery.pending")} value={report.pending} tone={report.pending > 0 ? "danger" : undefined} />
          <Stat label={t("recovery.resolved")} value={report.resolved} tone="primary" />
          {report.withoutNumber > 0 && <Stat label={t("recovery.withoutNumber")} value={report.withoutNumber} />}
          {report.quickHangupNumbers > 0 && <Stat label={t("recovery.quickHangups")} value={report.quickHangupNumbers} />}
          {report.repeatHangupNumbers > 0 && (
            <Stat label={t("recovery.repeatHangups")} value={report.repeatHangupNumbers} tone="danger" />
          )}
        </StatGrid>
      )}

      <DataTable columns={columns} state={rowsState} getRowKey={(i) => i.number} fill />
    </div>
  );
}
