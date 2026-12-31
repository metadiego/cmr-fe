"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";

import {
  getCallNumberHistory,
  NUMBER_STORY_WINDOW_CHOICES,
  type NumberStory,
  type NumberStoryHistoryEntry,
} from "@/lib/api/number-story";
import { apiErrorLabel } from "@/lib/api/errors";
import { numberStoryHeadlineKey, ringingExtensionsText } from "@/lib/comunicaciones/number-story";
import { formatCallTimestamp, formatMinSec, formatLineNumber } from "@/lib/comunicaciones/callcenter-dashboard";
import { useResource } from "@/hooks/use-resource";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/kit/segmented-control";

// ONE sheet, used from the missed-calls sheet, the journey sheet and every call row that already links
// to it (cmr-be PR #1014, docs/specs/callcenter-historia-del-numero.md §3). Self-contained like
// CallcenterJourneySheet: it owns its own fetch, only while open.

function WhoIsIt({ story }: { story: NumberStory }) {
  const t = useTranslations("callcenter.numberStory");
  if (story.patients.length === 0 && story.patientsInOtherCenters === 0) {
    return <p className="text-sm text-muted-foreground">{t("notAPatient")}</p>;
  }
  return (
    <div className="space-y-1">
      {story.patients.map((p) => (
        <p key={p.patientId} className="text-sm">
          <a href={`/patients/${p.patientId}`} className="text-primary hover:underline">
            {p.name}
          </a>
          {p.medicalRecordNumber ? ` #${p.medicalRecordNumber}` : ""}
          <span className="text-muted-foreground"> · {p.centerName}</span>
        </p>
      ))}
      {story.patientsInOtherCenters > 0 && (
        <p className="text-xs text-muted-foreground">{t("otherCenters", { count: story.patientsInOtherCenters })}</p>
      )}
    </div>
  );
}

function WhatHappened({ story }: { story: NumberStory }) {
  const t = useTranslations("callcenter.numberStory");
  const tRoot = useTranslations();
  const call = story.call;
  if (!call) return null;
  return (
    <div className="space-y-1.5 text-sm">
      <p>
        {call.line ? formatLineNumber(call.line) : "—"}
        {call.channel ? ` · ${call.channel}` : ""}
      </p>
      {call.wentToAssistant && <p className="text-muted-foreground">{t("wentToAssistant")}</p>}
      <p className="text-muted-foreground">{t("rang", { extensions: ringingExtensionsText(call.rang) })}</p>
      <p className="flex items-center gap-2 text-muted-foreground">
        {call.hungUpAfterSeconds != null && t("hungUpAfter", { seconds: call.hungUpAfterSeconds })}
        {call.quickHangup && <Badge variant="warning">{t("quickHangupBadge")}</Badge>}
      </p>
      <p className="text-muted-foreground">
        {t("answeredByLabel")}:{" "}
        {call.answeredBy.length
          ? call.answeredBy.map((a) => a.staffName ?? a.extension ?? "—").join(", ")
          : t("notAnswered")}
      </p>
      {call.lineLabelKey && tRoot.has(call.lineLabelKey) && <p className="text-xs text-muted-foreground">{tRoot(call.lineLabelKey)}</p>}
    </div>
  );
}

function Headline({ story }: { story: NumberStory }) {
  const tRoot = useTranslations();
  const locale = useLocale() === "en" ? "en" : "es";
  const { headline } = story;
  const key = numberStoryHeadlineKey(headline.kind, headline.params.staffName);
  const params: Record<string, string | number> = {};
  if (headline.params.staffName) params.staffName = headline.params.staffName;
  if (headline.params.seconds != null) params.seconds = headline.params.seconds;
  if (headline.params.quickHangups != null) params.quickHangups = headline.params.quickHangups;
  if (headline.params.days != null) params.days = headline.params.days;
  if (headline.params.at) params.at = formatCallTimestamp(headline.params.at, locale);
  return <p className="text-base font-semibold">{tRoot.has(key) ? tRoot(key, params) : headline.labelKey}</p>;
}

function HistoryRow({ entry, locale }: { entry: NumberStoryHistoryEntry; locale: "es" | "en" }) {
  const t = useTranslations("callcenter.numberStory");
  const tRoot = useTranslations();
  const time = "at" in entry ? formatCallTimestamp(entry.at, locale) : entry.startedAt ? formatCallTimestamp(entry.startedAt, locale) : "—";
  const current = entry.kind !== "callback" && entry.current;
  return (
    <div className={current ? "rounded-md border border-primary bg-primary/5 p-3" : "rounded-md border bg-card p-3"}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">{time}</span>
        {current && <Badge variant="outline">{t("currentCall")}</Badge>}
      </div>
      {entry.kind === "inbound" && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-sm">{entry.line ? formatLineNumber(entry.line) : "—"}</span>
          {entry.verdict ? (
            <StatusBadge kind="missedVerdict" value={entry.verdict} />
          ) : (
            <Badge variant="success">{tRoot.has("callcenter.status.contestada") ? tRoot("callcenter.status.contestada") : "OK"}</Badge>
          )}
          {entry.wonBackBy && (
            <span className="text-xs text-muted-foreground">
              {t("wonBackByText", { staff: entry.wonBackBy.staffName ?? "—", time: formatCallTimestamp(entry.wonBackBy.at, locale) })}
            </span>
          )}
        </div>
      )}
      {entry.kind === "outbound" && (
        <p className="mt-1 text-sm text-muted-foreground">
          {t("outboundRow", { extension: entry.staffName ?? entry.extension ?? "—" })} ·{" "}
          {entry.answered ? t("outboundAnswered") : t("outboundNotAnswered")}
          {entry.talkSeconds ? ` · ${formatMinSec(entry.talkSeconds)}` : ""}
        </p>
      )}
      {entry.kind === "callback" && (
        <p className="mt-1 text-sm text-muted-foreground">{t("callbackRow", { staff: entry.staffName ?? "—" })}</p>
      )}
    </div>
  );
}

function NumberHistoryBody({ callId, days, onDays }: { callId: string; days: number; onDays: (d: number) => void }) {
  const t = useTranslations("callcenter.numberStory");
  const tRoot = useTranslations();
  const locale = useLocale() === "en" ? "en" : "es";
  const { state } = useResource(() => getCallNumberHistory(callId, days), [callId, days]);

  if (state.kind === "loading") return <LoadingPanel rows={3} />;
  if (state.kind === "fail") return <ErrorState message={apiErrorLabel(state.error, tRoot)} />;
  const story = state.data;

  return (
    <div className="space-y-5">
      <section>
        <h4 className="mb-1 text-xs font-medium text-muted-foreground">{t("whoIsIt")}</h4>
        <WhoIsIt story={story} />
      </section>

      <section>
        <h4 className="mb-1 text-xs font-medium text-muted-foreground">{t("whatHappened")}</h4>
        <WhatHappened story={story} />
      </section>

      <section>
        <h4 className="mb-1 text-xs font-medium text-muted-foreground">{t("verdictTitle")}</h4>
        <Headline story={story} />
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="text-xs font-medium text-muted-foreground">{t("windowTitle", { days: story.window.days })}</h4>
          <SegmentedControl
            ariaLabel={t("windowTitle", { days: story.window.days })}
            value={String(days)}
            onChange={(v) => onDays(Number(v))}
            options={NUMBER_STORY_WINDOW_CHOICES.map((d) => ({ value: String(d), label: t("windowDays", { days: d }) }))}
            className="w-auto"
          />
        </div>
        {story.summary && (
          <div className="mb-3 grid grid-cols-3 gap-2 text-xs">
            {(
              [
                ["inbound", story.summary.inbound],
                ["answered", story.summary.answered],
                ["missed", story.summary.missed],
                ["quickHangups", story.summary.quickHangups],
                ["outbound", story.summary.outbound],
                ["callbacks", story.summary.callbacks],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="rounded-md border bg-card p-2">
                <p className="text-muted-foreground">{t(`summary.${key}`)}</p>
                <p className="font-semibold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
        )}
        {story.history.length === 0 ? (
          <EmptyState bare>{t("historyEmpty")}</EmptyState>
        ) : (
          <div className="space-y-2">
            {story.history.map((h, i) => (
              <HistoryRow key={`${h.kind}-${"callId" in h ? h.callId : h.at}-${i}`} entry={h} locale={locale} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function CallcenterNumberHistorySheet({
  open,
  onOpenChange,
  callId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  callId: string;
}) {
  const t = useTranslations("callcenter.numberStory");
  const [days, setDays] = React.useState<number>(30);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
        </SheetHeader>
        <div className="px-4 pb-4">{open && <NumberHistoryBody callId={callId} days={days} onDays={setDays} />}</div>
      </SheetContent>
    </Sheet>
  );
}
