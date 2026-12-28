"use client";

import { useTranslations } from "next-intl";

import { listCalls, type Call } from "@/lib/api/callcenter";
import { channelLabelKey, lineLabel, pbxParam, type CallcenterPbx } from "@/lib/comunicaciones/callcenter-dashboard";
import { extensionDisplay } from "@/lib/comunicaciones/call-row";
import { useResource } from "@/hooks/use-resource";
import { useCallcenterChannelLabels } from "@/hooks/use-callcenter-channel-labels";
import { Panel, EmptyState, LoadingPanel, ErrorState } from "@/components/kit/panel";
import { CallcenterRecordingButton } from "./callcenter-recording-button";
import { CallcenterTranscriptButton } from "./callcenter-transcript-button";

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("es-PR", { hour: "2-digit", minute: "2-digit" });
}

function rowLineLabelKey(c: Call, channelLabels: Map<string, string> | null): string | null {
  if (c.lineNumber === "unknown") return "callcenter.line.unknown";
  if (c.lineNumber === "internal") return "callcenter.line.internal";
  return c.channel ? channelLabelKey(c.channel, channelLabels) : null;
}

const TITLE_KEY: Record<CallcenterPbx, string> = {
  "ucm-bayamon": "todayPanelTitleUcm",
  "3cx": "todayPanelTitle3cx",
  "vapi-marypili": "todayPanelTitleMarypili",
  all: "todayPanelTitleAll",
};

const TAG_KEY: Record<string, string> = {
  "ucm-bayamon": "pbxUcm",
  "3cx": "pbx3cx",
};

// Handoff "panel lateral sigue a la central": the panel used to always show 3CX, independent of the
// dashboard's "Central" selector above it. Now it follows that selector — "Todas" shows both PBXs
// and tags each row with its own.
export function CallcenterTodayPanel({ from, pbx, refreshKey }: { from: string; pbx: CallcenterPbx; refreshKey: number }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const key = `${from}|${pbx}|${refreshKey}`;
  const { state } = useResource(() => listCalls({ from, to: from, pbx: pbxParam(pbx), limit: 50 }, null), [key]);
  const channelLabels = useCallcenterChannelLabels();

  return (
    <Panel title={t(TITLE_KEY[pbx])}>
      {state.kind === "loading" && <LoadingPanel rows={3} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {state.kind === "ok" && state.data.items.length === 0 && <EmptyState>{t("todayPanelEmpty")}</EmptyState>}
      {state.kind === "ok" && state.data.items.length > 0 && (
        <ul className="divide-y">
          {state.data.items.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-2 text-xs">
              <span className="min-w-0">
                <span className="block font-medium">
                  {fmtTime(c.startedAt)} · {c.direction ? t(`direction.${c.direction}`) : "—"}
                  {pbx === "all" && TAG_KEY[c.pbx] && <> · {t(TAG_KEY[c.pbx])}</>}
                </span>
                <span className="block truncate text-muted-foreground">
                  {lineLabel({ line: c.lineNumber, labelKey: rowLineLabelKey(c, channelLabels) }, tRoot.has, tRoot)} · {extensionDisplay(c.extension, tRoot)} · {c.from ?? "—"} →{" "}
                  {c.toNumber ?? "—"} · {c.status}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {(c.recordingFile || c.fromAssistant) && <CallcenterRecordingButton callId={c.id} />}
                {(c.transcript || c.fromAssistant) && <CallcenterTranscriptButton call={c} compact />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
