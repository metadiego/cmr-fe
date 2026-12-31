"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { listCalls, type Call } from "@/lib/api/callcenter";
import { callcenterTabParams, canCallBack, channelLabelKey, formatMinSec, lineLabel, pbxParam, type CallcenterPbx, type CallcenterTab } from "@/lib/comunicaciones/callcenter-dashboard";
import { useResource } from "@/hooks/use-resource";
import { useCallcenterChannelLabels } from "@/hooks/use-callcenter-channel-labels";
import { useCan } from "@/hooks/use-can";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { StatusBadge } from "@/components/kit/status-badge";
import { DataTable, type Column } from "@/components/kit/data-table";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/kit/field";
import { Tooltip } from "@/components/ui/tooltip";
import { CallcenterCallbackButton } from "./callcenter-callback-button";
import { CallcenterRecordingButton } from "./callcenter-recording-button";
import { CallcenterTranscriptButton } from "./callcenter-transcript-button";
import { CallcenterJourneyButton } from "./callcenter-journey-button";
import { CallcenterNumberHistoryButton } from "./callcenter-number-history-button";
import { extensionDisplay } from "@/lib/comunicaciones/call-row";

// A call's own line label, from fields the row already carries: `unknown`/`internal` map to their
// own catalogue labelKey; any other line uses its `channel`, resolved through the live channel
// catalogue (1:1 with the line, the same dimension the "Canal" column reads) rather than by
// interpolating `channel` into a key by hand — that freezes on a renamed line's OLD labelKey
// (handoff-canal-promo-futura.md). Falls back to the formatted number either way.
function callLineLabelKey(c: Call, channelLabels: Map<string, string> | null): string | null {
  if (c.lineNumber === "unknown") return "callcenter.line.unknown";
  if (c.lineNumber === "internal") return "callcenter.line.internal";
  return c.channel ? channelLabelKey(c.channel, channelLabels) : null;
}

const TABS: readonly { value: CallcenterTab; labelKey: string }[] = [
  { value: "answered", labelKey: "tabAnswered" },
  { value: "missed", labelKey: "tabMissed" },
  { value: "all", labelKey: "tabAll" },
  { value: "facebook", labelKey: "tabFacebook" },
  { value: "tv", labelKey: "tabTv" },
];

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("es-PR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

// Handoff §2: tabs answered|missed|all|FB|TV, filters by extension and number, paginated.
export function CallcenterCallsTable({
  from,
  to,
  pbx,
  onOpenPatient,
  onOpenAppointment,
  refreshKey,
}: {
  from: string;
  to: string;
  pbx: CallcenterPbx;
  onOpenPatient: (patientId: string) => void;
  onOpenAppointment: (patientId: string) => void;
  refreshKey: number;
}) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const { can } = useCan();
  const canCallback = can("callcenter.callback");
  const [tab, setTab] = React.useState<CallcenterTab>("all");
  const [extension, setExtension] = React.useState("");
  const [number, setNumber] = React.useState("");
  const [line, setLine] = React.useState("");
  const [page, setPage] = React.useState(1);

  function onFilterChange<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setPage(1);
    };
  }

  const params = {
    from,
    to,
    ...callcenterTabParams(tab),
    extension: extension.trim() || undefined,
    number: number.trim() || undefined,
    line: line.trim() || undefined,
    pbx: pbxParam(pbx),
    page,
    limit: 50,
  };
  const key = JSON.stringify(params) + "|" + refreshKey;
  const { state } = useResource(() => listCalls(params, null), [key]);
  const channelLabels = useCallcenterChannelLabels();
  const rowsState = state.kind === "ok" ? ({ kind: "ok" as const, data: state.data.items }) : state;
  const meta = state.kind === "ok" ? state.data.pagination : { total: 0, page, limit: 50 };

  const columns: Column<Call>[] = [
    { key: "time", header: t("colTime"), cell: (c) => fmtTime(c.startedAt) },
    {
      key: "line",
      header: t("colLine"),
      cell: (c) => lineLabel({ line: c.lineNumber, labelKey: callLineLabelKey(c, channelLabels) }, tRoot.has, tRoot),
    },
    { key: "direction", header: t("colDirection"), cell: (c) => (c.direction ? t(`direction.${c.direction}`) : "—") },
    { key: "from", header: t("colFrom"), cell: (c) => c.from ?? "—" },
    { key: "to", header: t("colTo"), cell: (c) => c.toNumber ?? "—" },
    { key: "operator", header: t("colOperator"), cell: (c) => c.staffName ?? extensionDisplay(c.extension, tRoot) },
    {
      key: "patient",
      header: t("colPatient"),
      cell: (c) =>
        c.patientId ? (
          <button type="button" className="text-left text-primary hover:underline" onClick={() => onOpenPatient(c.patientId!)}>
            {c.patientName ?? t("colPatient")}
            {c.patientRecord ? ` #${c.patientRecord}` : ""}
          </button>
        ) : (
          "—"
        ),
    },
    { key: "duration", header: t("colDuration"), cell: (c) => formatMinSec(c.talkTimeSeconds), align: "right" },
    {
      key: "status",
      header: t("colStatus"),
      cell: (c) =>
        c.endedReason ? (
          <Tooltip content={c.endedReason}>
            <StatusBadge kind="call" value={c.status} />
          </Tooltip>
        ) : (
          <StatusBadge kind="call" value={c.status} />
        ),
    },
    {
      key: "outcome",
      header: t("colOutcome"),
      cell: (c) => (c.outcome ? <StatusBadge kind="callOutcome" value={c.outcome} /> : "—"),
    },
    {
      key: "channel",
      header: t("colChannel"),
      cell: (c) => {
        const key = channelLabelKey(c.channel, channelLabels);
        return tRoot.has(key) ? tRoot(key) : c.channel;
      },
    },
    {
      key: "summary",
      header: t("colSummary"),
      cell: (c) =>
        c.summary ? (
          <Tooltip content={c.summary}>
            <span className="block max-w-[220px] truncate">{c.summary}</span>
          </Tooltip>
        ) : (
          "—"
        ),
    },
    {
      key: "actions",
      header: "",
      cell: (c) => (
        <div className="flex items-center justify-end gap-1.5">
          {c.appointments?.length > 0 && c.patientId && (
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => onOpenAppointment(c.patientId!)}
            >
              {t("openAppointment")}
            </button>
          )}
          {(c.recordingFile || c.fromAssistant) && <CallcenterRecordingButton callId={c.id} />}
          {(c.transcript || c.fromAssistant) && <CallcenterTranscriptButton call={c} />}
          {c.journeyId && <CallcenterJourneyButton journeyId={c.journeyId} currentCallId={c.id} from={from} to={to} />}
          <CallcenterNumberHistoryButton callId={c.id} />
          {canCallback && canCallBack(c) && <CallcenterCallbackButton call={c} />}
        </div>
      ),
      align: "right",
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <SegmentedControl
          ariaLabel={t("tabsAriaLabel")}
          value={tab}
          onChange={onFilterChange(setTab)}
          options={TABS.map((x) => ({ value: x.value, label: t(x.labelKey) }))}
          className="w-auto"
        />
        <Field label={t("filterExtension")} htmlFor="cc-filter-ext" className="w-36">
          <Input id="cc-filter-ext" value={extension} onChange={(e) => onFilterChange(setExtension)(e.target.value)} />
        </Field>
        <Field label={t("filterNumber")} htmlFor="cc-filter-number" className="w-44">
          <Input id="cc-filter-number" value={number} onChange={(e) => onFilterChange(setNumber)(e.target.value)} />
        </Field>
        <Field label={t("filterLine")} htmlFor="cc-filter-line" className="w-44">
          <Input id="cc-filter-line" value={line} onChange={(e) => onFilterChange(setLine)(e.target.value)} />
        </Field>
      </div>

      <DataTable
        columns={columns}
        state={rowsState}
        getRowKey={(c) => c.id}
        pagination={{ meta, onPageChange: setPage }}
      />
    </div>
  );
}
