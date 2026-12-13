"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { getCallcenterTranscript, type CallTranscript, type CallTranscriptMessage } from "@/lib/api/callcenter";
import { apiErrorLabel } from "@/lib/api/errors";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { CallcenterRecordingButton } from "./callcenter-recording-button";
import { cn } from "@/lib/utils";

type FetchState = { kind: "loading" } | { kind: "ok"; data: CallTranscript } | { kind: "fail"; error: unknown };

function formatSecondsFromStart(seconds: number | null): string {
  if (seconds == null) return "—";
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function TranscriptMessageRow({ message, staffLabel, callerLabel }: { message: CallTranscriptMessage; staffLabel: string; callerLabel: string }) {
  const time = formatSecondsFromStart(message.secondsFromStart);

  if (message.role === "tool") {
    return (
      <div className="rounded-md border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">{message.name ?? "—"}</span>
          <span className="tabular-nums">{time}</span>
        </div>
        {message.text && <div className="mt-0.5">{message.text}</div>}
      </div>
    );
  }

  const isAssistant = message.role === "assistant";
  return (
    <div className={cn("flex flex-col gap-1", isAssistant ? "items-start" : "items-end")}>
      <span className="text-xs font-medium text-muted-foreground">{isAssistant ? staffLabel : callerLabel}</span>
      <div className={cn("max-w-[85%] rounded-xl border px-3 py-2 text-sm", isAssistant ? "bg-card" : "bg-primary/10")}>{message.text}</div>
      <span className="text-xs tabular-nums text-muted-foreground">{time}</span>
    </div>
  );
}

function TranscriptBody({ callId, staffLabel, callerLabel }: { callId: string; staffLabel: string; callerLabel: string }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const [state, setState] = React.useState<FetchState>({ kind: "loading" });

  React.useEffect(() => {
    let active = true;
    getCallcenterTranscript(callId)
      .then((data) => {
        if (active) setState({ kind: "ok", data });
      })
      .catch((error: unknown) => {
        if (active) setState({ kind: "fail", error });
      });
    return () => {
      active = false;
    };
  }, [callId]);

  if (state.kind === "loading") return <LoadingPanel rows={3} />;
  if (state.kind === "fail") return <ErrorState message={apiErrorLabel(state.error, tRoot)} />;

  if (state.data.source === "stored") {
    if (!state.data.text.trim()) return <EmptyState>{t("transcriptEmpty")}</EmptyState>;
    return <pre className="whitespace-pre-wrap break-words rounded-md border bg-card px-4 py-3 text-sm">{state.data.text}</pre>;
  }

  if (state.data.messages.length === 0) return <EmptyState>{t("transcriptEmpty")}</EmptyState>;

  return (
    <div className="space-y-3">
      {state.data.messages.map((m, i) => (
        <TranscriptMessageRow key={i} message={m} staffLabel={staffLabel} callerLabel={callerLabel} />
      ))}
    </div>
  );
}

// Handoff cmr-be #896: a Marypili (IA) call reads its recording and transcript live from VAPI (the
// BE stores neither), so both fetch only while this Sheet is open — never pre-loaded with the list.
export function CallcenterTranscriptSheet({
  open,
  onOpenChange,
  callId,
  staffName,
  patientName,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  callId: string;
  staffName: string | null;
  patientName: string | null;
}) {
  const t = useTranslations("callcenter");
  const staffLabel = staffName ?? t("transcriptTitle");
  const callerLabel = patientName ?? t("transcriptCaller");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t("transcriptTitle")}</SheetTitle>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-4">
          {open && <CallcenterRecordingButton callId={callId} />}
          {open && <TranscriptBody callId={callId} staffLabel={staffLabel} callerLabel={callerLabel} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}
