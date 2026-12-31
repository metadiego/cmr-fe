"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Wallet02Icon, UserSwitchIcon, CallOutgoing01Icon } from "@hugeicons/core-free-icons";

import {
  getMissedAssigned,
  type MissedAssignedItem,
  type MissedAssignedSummary,
} from "@/lib/api/callcenter-missed-assigned";
import {
  formatCallTimestamp,
  formatLineNumber,
  lineLabel,
  quickRange,
  resolveRange,
  sortHangupFirst,
} from "@/lib/comunicaciones/callcenter-dashboard";
import { useResource } from "@/hooks/use-resource";
import { DataTable, type Column } from "@/components/kit/data-table";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MissedAssignedRowActions } from "./callcenter-missed-assigned-actions";
import { HangupBadge } from "./hangup-badge";
import { CallcenterInterestedLeadMark } from "./callcenter-interested-lead-mark";
import { CallcenterMissedAssignedFunnel } from "./callcenter-missed-assigned-funnel";
import { CallcenterConsultationBookings } from "./callcenter-consultation-bookings";
import { CallcenterRangePicker, type CallcenterRangeKind } from "./callcenter-range-picker";

const ALL_ASSIGNEE = "all";

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-PR", { hour: "2-digit", minute: "2-digit" });
}

const PBX_LABEL_KEY: Record<string, string> = {
  "ucm-bayamon": "pbxUcm",
  "3cx": "pbx3cx",
  "vapi-marypili": "pbxMarypili",
};

// Handoff "perdidas asignadas" (cmr-be #900): every missed/not-booked number ASSIGNED to one operator
// The range picker on top (default Hoy) filters the list and the funnel/counters alike
// (llamadas-perdidas-filtros-y-contadores-de-la-operadora-handoff-fe.md). Reuses "Por
// recuperar"'s row pieces (number/attempts/line/patient/Devolver) and adds source, operadora (manager
// view only) and the new actions.
export function CallcenterMissedAssignedPanel({
  summary,
  canAssign,
  showOperators,
  allowBookFromRow,
  onAnyAction,
  onBook,
}: {
  summary: MissedAssignedSummary | null;
  canAssign: boolean;
  showOperators: boolean;
  allowBookFromRow: boolean;
  onAnyAction: () => void;
  onBook?: () => void;
}) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const locale = useLocale() === "en" ? "en" : "es";
  const [onlyPending, setOnlyPending] = React.useState(true);
  const [hangupFirst, setHangupFirst] = React.useState(false);
  const [assignee, setAssignee] = React.useState<string>(canAssign ? ALL_ASSIGNEE : "me");

  const [rangeKind, setRangeKind] = React.useState<CallcenterRangeKind>("today");
  const today = React.useMemo(() => quickRange("today", new Date()), []);
  const [customFrom, setCustomFrom] = React.useState(today.from);
  const [customTo, setCustomTo] = React.useState(today.to);
  const { from, to } = resolveRange(rangeKind, customFrom, customTo, new Date());

  function pickRange(kind: CallcenterRangeKind) {
    if (kind === "custom" && rangeKind !== "custom") {
      setCustomFrom(from);
      setCustomTo(to);
    }
    setRangeKind(kind);
  }

  const effectiveAssignee = canAssign ? assignee : "me";
  const key = `${onlyPending}|${effectiveAssignee}|${from}|${to}`;
  const { state, refresh } = useResource(
    () => getMissedAssigned({ status: onlyPending ? "pending" : "all", assignee: effectiveAssignee, from, to }, null),
    [key],
  );
  const rowsState =
    state.kind === "ok"
      ? { kind: "ok" as const, data: hangupFirst ? sortHangupFirst(state.data.items) : state.data.items }
      : state;

  function onRowDone() {
    refresh();
    onAnyAction();
  }

  function statusCell(item: MissedAssignedItem): { text: string; tooltip?: string } {
    if (item.status === "got_through") {
      return item.contact
        ? { text: t("recovery.gotThroughBy", { staff: item.contact.staffName ?? "—", time: fmtTime(item.contact.at) }) }
        : { text: t("recovery.got_through") };
    }
    if (item.status === "called_back") {
      return item.contact
        ? { text: t("recovery.calledBackBy", { staff: item.contact.staffName ?? "—", time: fmtTime(item.contact.at) }) }
        : { text: t("recovery.called_back") };
    }
    if (item.status === "booked") {
      return item.contact
        ? { text: t("missed.status.bookedBy", { staff: item.contact.staffName ?? "—", time: fmtTime(item.contact.at) }) }
        : { text: t("missed.status.booked") };
    }
    if (item.status === "done") {
      const staff = item.contact?.staffName ?? "—";
      // cmr-be #917 §6: an outgoing call can close a number by itself — distinct badge, never
      // "Marcado a mano", so a manager can tell apart what a person actually did.
      if (item.contact?.kind === "outbound_call") return { text: t("missed.status.autoWorkedBy", { staff }), tooltip: item.note ?? undefined };
      return { text: t("missed.status.doneBy", { staff }), tooltip: item.note ?? undefined };
    }
    if (item.status === "contacted") {
      const staff = (item.claim ?? item.contact)?.staffName ?? "—";
      return { text: t("missed.status.contactedBy", { staff }) };
    }
    if (item.status === "not_interested") {
      return { text: t("missed.status.not_interested") };
    }
    return { text: t("recovery.pending") };
  }

  const columns: Column<MissedAssignedItem>[] = [
    {
      key: "number",
      header: t("recovery.colNumber"),
      cell: (i) => (
        <>
          <span className="block">
            {i.interestedLead && <CallcenterInterestedLeadMark lead={i.interestedLead} />}
            {formatLineNumber(i.number)}
          </span>
          {i.hangupPattern && <HangupBadge pattern={i.hangupPattern} count={i.quickHangups} />}
        </>
      ),
    },
    {
      key: "lastAt",
      header: t("recovery.colLastAttempt"),
      cell: (i) =>
        i.attempts > 1 ? (
          <Tooltip content={t("recovery.firstAttemptAt", { time: formatCallTimestamp(i.firstAt, locale) })}>
            <span>
              {formatCallTimestamp(i.lastAt, locale)} · {t("recovery.attempts", { n: i.attempts })}
            </span>
          </Tooltip>
        ) : (
          formatCallTimestamp(i.lastAt, locale)
        ),
    },
    {
      key: "line",
      header: t("colLine"),
      cell: (i) => (
        <>
          {/* The handoff's row shape carries no raw `line` digits (unlike "Por recuperar"), only
              labelKey/pbx — `lineLabel`'s own fallback-to-raw-string still works passing the labelKey
              itself as the "line" to fall back to. */}
          <span className="block">{lineLabel({ line: i.labelKey ?? i.pbx, labelKey: i.labelKey }, tRoot.has, tRoot)}</span>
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
    {
      key: "source",
      header: t("missed.colSource"),
      cell: (i) => (i.source === "assistant_not_booked" ? <Badge variant="outline">{t("missed.source.assistant_not_booked")}</Badge> : null),
    },
    ...(canAssign
      ? [
          {
            key: "assignee",
            header: t("missed.colAssignee"),
            cell: (i: MissedAssignedItem) =>
              i.assignee ? (
                <span className="flex items-center gap-1.5">
                  {i.assignee.reason === "portfolio_owner" && (
                    <Tooltip content={t("missed.reason.portfolio_owner")}>
                      <HugeiconsIcon icon={Wallet02Icon} className="size-3.5 shrink-0 text-muted-foreground" />
                    </Tooltip>
                  )}
                  {(i.assignee.reason === "reassigned" || i.assignee.reason === "stale_reassigned") && (
                    <Tooltip content={t(`missed.reason.${i.assignee.reason}`)}>
                      <HugeiconsIcon icon={UserSwitchIcon} className="size-3.5 shrink-0 text-muted-foreground" />
                    </Tooltip>
                  )}
                  {i.assignee.staffName}
                </span>
              ) : (
                <span className="text-muted-foreground">{t("missed.unassigned")}</span>
              ),
          } satisfies Column<MissedAssignedItem>,
        ]
      : []),
    {
      key: "status",
      header: t("colStatus"),
      cell: (i) => {
        if (i.status === "done" && i.contact?.kind === "outbound_call") {
          const badge = (
            <Badge variant="outline" className="gap-1">
              <HugeiconsIcon icon={CallOutgoing01Icon} className="size-3" />
              {t("missed.status.autoWorkedBy", { staff: i.contact.staffName ?? "—" })}
            </Badge>
          );
          return i.note ? <Tooltip content={i.note}>{badge}</Tooltip> : badge;
        }
        if (i.status === "not_interested") {
          const badge = <Badge variant="destructive">{t("missed.status.not_interested")}</Badge>;
          return i.note ? <Tooltip content={i.note}>{badge}</Tooltip> : badge;
        }
        const { text, tooltip } = statusCell(i);
        return tooltip ? <Tooltip content={tooltip}>{text}</Tooltip> : text;
      },
    },
    {
      key: "actions",
      header: "",
      cell: (i) => (
        <MissedAssignedRowActions
          item={i}
          canAssign={canAssign}
          operators={summary?.byOperator ?? []}
          allowBook={allowBookFromRow}
          onDone={onRowDone}
          onBook={onBook}
        />
      ),
      align: "right",
    },
  ];

  return (
    <div className="space-y-4">
      <CallcenterRangePicker
        kind={rangeKind}
        customFrom={customFrom}
        customTo={customTo}
        onPick={pickRange}
        onCustomFrom={setCustomFrom}
        onCustomTo={setCustomTo}
      />

      <CallcenterMissedAssignedFunnel from={from} to={to} showOperators={showOperators} />
      <CallcenterConsultationBookings from={from} to={to} showRanking={false} />

      {summary && (
        <div className="space-y-2 rounded-xl border bg-card p-4 shadow-xs">
          <p className="text-xl font-semibold tabular-nums">
            {t("recovery.pending")} {summary.pending}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {t("missed.source.missed")}: {summary.bySource.missed}
            </Badge>
            <Badge variant="outline">
              {t("missed.source.assistant_not_booked")}: {summary.bySource.assistant_not_booked}
            </Badge>
            {canAssign && summary.unassigned > 0 && (
              <Badge variant="outline">
                {t("missed.unassigned")}: {summary.unassigned}
              </Badge>
            )}
            <span className="text-xs text-muted-foreground">{t("missed.window", { days: summary.lookbackDays })}</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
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
        {canAssign && (
          <Select value={assignee} onValueChange={setAssignee}>
            <SelectTrigger className="w-56" aria-label={t("missed.colAssignee")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_ASSIGNEE}>{t("missed.assignee.all")}</SelectItem>
              {(summary?.byOperator ?? []).map((o) => (
                <SelectItem key={o.staffId} value={o.staffId}>
                  {o.staffName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <DataTable columns={columns} state={rowsState} getRowKey={(i) => i.number} fill />
    </div>
  );
}
