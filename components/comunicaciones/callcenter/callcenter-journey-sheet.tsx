"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { listCalls, type Call } from "@/lib/api/callcenter";
import { channelLabelKey, lineLabel } from "@/lib/comunicaciones/callcenter-dashboard";
import { apiErrorLabel } from "@/lib/api/errors";
import { useCallcenterChannelLabels } from "@/hooks/use-callcenter-channel-labels";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { CallcenterNumberHistoryButton } from "./callcenter-number-history-button";

type FetchState = { kind: "loading" } | { kind: "ok"; data: Call[] } | { kind: "fail"; error: unknown };

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("es-PR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function legLineLabelKey(c: Call, channelLabels: Map<string, string> | null): string | null {
  if (c.lineNumber === "unknown") return "callcenter.line.unknown";
  if (c.lineNumber === "internal") return "callcenter.line.internal";
  return c.channel ? channelLabelKey(c.channel, channelLabels) : null;
}

function JourneyLegRow({ call, current, channelLabels }: { call: Call; current: boolean; channelLabels: Map<string, string> | null }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const roleLabel = call.journeyRole ? t(`journeyRole.${call.journeyRole}`) : "—";
  return (
    <div className={current ? "rounded-md border border-primary bg-primary/5 p-3" : "rounded-md border bg-card p-3"}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{roleLabel}</span>
        <span className="text-xs tabular-nums text-muted-foreground">{fmtTime(call.startedAt)}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {lineLabel({ line: call.lineNumber, labelKey: legLineLabelKey(call, channelLabels) }, tRoot.has, tRoot)}
        {call.staffName ? ` · ${call.staffName}` : call.extension ? ` · ${call.extension}` : ""}
      </p>
      <div className="mt-2">
        <StatusBadge kind="call" value={call.status} />
      </div>
    </div>
  );
}

function JourneyBody({ journeyId, currentCallId, from, to }: { journeyId: string; currentCallId: string; from: string; to: string }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const channelLabels = useCallcenterChannelLabels();
  const [state, setState] = React.useState<FetchState>({ kind: "loading" });

  React.useEffect(() => {
    let active = true;
    listCalls({ from, to, journeyId, limit: 50 }, null)
      .then((page) => {
        if (!active) return;
        const legs = [...page.items].sort((a, b) => (a.startedAt ?? "").localeCompare(b.startedAt ?? ""));
        setState({ kind: "ok", data: legs });
      })
      .catch((error: unknown) => {
        if (active) setState({ kind: "fail", error });
      });
    return () => {
      active = false;
    };
  }, [journeyId, from, to]);

  if (state.kind === "loading") return <LoadingPanel rows={2} />;
  if (state.kind === "fail") return <ErrorState message={apiErrorLabel(state.error, tRoot)} />;
  if (state.data.length === 0) return <EmptyState>{t("journeyEmpty")}</EmptyState>;

  return (
    <div className="space-y-2">
      {state.data.map((c) => (
        <JourneyLegRow key={c.id} call={c} current={c.id === currentCallId} channelLabels={channelLabels} />
      ))}
    </div>
  );
}

// "Ver el recorrido" (cmr-be #897 §2): a customer call counted once across line → Marypili →
// person. Fetches only while open — the legs are already visible to this screen's own filters, this
// is just a focused re-query by `journeyId`, never a parallel data source.
export function CallcenterJourneySheet({
  open,
  onOpenChange,
  journeyId,
  currentCallId,
  from,
  to,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  journeyId: string;
  currentCallId: string;
  from: string;
  to: string;
}) {
  const t = useTranslations("callcenter");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <div className="flex items-center justify-between gap-2">
            <SheetTitle>{t("journeyTitle")}</SheetTitle>
            <CallcenterNumberHistoryButton callId={currentCallId} />
          </div>
        </SheetHeader>
        <div className="px-4 pb-4">{open && <JourneyBody journeyId={journeyId} currentCallId={currentCallId} from={from} to={to} />}</div>
      </SheetContent>
    </Sheet>
  );
}
