"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";

import type { AssistantReportCall } from "@/lib/api/callcenter-assistant-report";
import {
  ASSISTANT_REPORT_FILTER_ALL,
  assistantReportIsOutOfScope,
  assistantReportIsPoorlyHandled,
  assistantReportMatchesFilter,
} from "@/lib/comunicaciones/assistant-daily-report";
import {
  channelLabelKey,
  formatHoursMinutes,
  formatLineNumber,
  formatMinSec,
  lineLabel,
} from "@/lib/comunicaciones/callcenter-dashboard";
import { useCallcenterChannelLabels } from "@/hooks/use-callcenter-channel-labels";
import { Panel, EmptyState, RecordTable, Th, Td } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { QualityChips } from "@/components/comunicaciones/callcenter/assistant-report-quality";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { HangupBadge } from "./hangup-badge";

// cmr-be PR #986, handoff-informe-diario-maripili.md: one row per call Marypili handled that day.
// Extended by handoff-informe-marypili-evaluacion.md with the "Evaluación" column and its two quick
// filters. Client-side filters only (the day's whole call list is already in memory) — no extra round
// trip. `highlightCallId` scrolls to and highlights one row — the out-of-scope list's "click an
// example" requirement.
export function AssistantReportTable({
  calls,
  highlightCallId,
}: {
  calls: readonly AssistantReportCall[];
  highlightCallId?: string | null;
}) {
  const t = useTranslations("callcenter.assistantReport");
  const format = useFormatter();
  const channelLabels = useCallcenterChannelLabels();
  const [reasonFilter, setReasonFilter] = React.useState(ASSISTANT_REPORT_FILTER_ALL);
  const [resultFilter, setResultFilter] = React.useState(ASSISTANT_REPORT_FILTER_ALL);
  const [onlyOutOfScope, setOnlyOutOfScope] = React.useState(false);
  const [onlyPoorlyHandled, setOnlyPoorlyHandled] = React.useState(false);
  const [openCallId, setOpenCallId] = React.useState<string | null>(null);
  const rowRefs = React.useRef(new Map<string, HTMLTableRowElement>());

  // Derived during render, not in an effect (same pattern as useResource's own depsChanged): when the
  // caller hands us a NEW `highlightCallId`, open that row. A later user click can still collapse it
  // (setOpenCallId below), unlike re-deriving `isExpanded` from `highlightCallId` on every render.
  const [lastHighlight, setLastHighlight] = React.useState(highlightCallId);
  if (highlightCallId !== lastHighlight) {
    setLastHighlight(highlightCallId);
    if (highlightCallId) setOpenCallId(highlightCallId);
  }

  const reasons = Array.from(new Set(calls.map((c) => c.reason)));
  const results = Array.from(new Set(calls.map((c) => c.result)));
  const filtered = calls.filter(
    (c) =>
      assistantReportMatchesFilter(c, reasonFilter, resultFilter) &&
      (!onlyOutOfScope || assistantReportIsOutOfScope(c)) &&
      (!onlyPoorlyHandled || assistantReportIsPoorlyHandled(c)),
  );

  React.useEffect(() => {
    if (!highlightCallId) return;
    rowRefs.current.get(highlightCallId)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightCallId]);

  return (
    <Panel
      title={t("title")}
      actions={
        <div className="no-print flex flex-wrap items-center gap-2">
          <Select value={reasonFilter} onValueChange={setReasonFilter}>
            <SelectTrigger aria-label={t("filterReason")} className="h-8 w-auto">
              <SelectValue placeholder={t("filterReason")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ASSISTANT_REPORT_FILTER_ALL}>{t("filterReason")}: {t("filterAll")}</SelectItem>
              {reasons.map((r) => (
                <SelectItem key={r} value={r}>
                  {t.has(`reason.${r}`) ? t(`reason.${r}`) : r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={resultFilter} onValueChange={setResultFilter}>
            <SelectTrigger aria-label={t("filterResult")} className="h-8 w-auto">
              <SelectValue placeholder={t("filterResult")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ASSISTANT_REPORT_FILTER_ALL}>{t("filterResult")}: {t("filterAll")}</SelectItem>
              {results.map((r) => (
                <SelectItem key={r} value={r}>
                  {t.has(`result.${r}`) ? t(`result.${r}`) : r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button
            type="button"
            aria-pressed={onlyOutOfScope}
            onClick={() => setOnlyOutOfScope((v) => !v)}
            className={cn(
              "h-8 rounded-md border px-3 text-xs font-medium transition-colors",
              onlyOutOfScope ? "border-primary bg-primary/10 text-primary" : "border-input bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {t("evaluation.filterOutOfScope")}
          </button>
          <button
            type="button"
            aria-pressed={onlyPoorlyHandled}
            onClick={() => setOnlyPoorlyHandled((v) => !v)}
            className={cn(
              "h-8 rounded-md border px-3 text-xs font-medium transition-colors",
              onlyPoorlyHandled ? "border-primary bg-primary/10 text-primary" : "border-input bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {t("evaluation.filterPoorlyHandled")}
          </button>
        </div>
      }
    >
      {filtered.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("colTime")}</Th>
              <Th>{t("colCaller")}</Th>
              <Th>{t("colLine")}</Th>
              <Th>{t("colReason")}</Th>
              <Th right>{t("colRang")}</Th>
              <Th>{t("colOperators")}</Th>
              <Th right>{t("colTalked")}</Th>
              <Th>{t("colResult")}</Th>
              <Th>{t("colSummary")}</Th>
              <Th>{t("colCalledBack")}</Th>
              <Th>{t("evaluation.colEvaluation")}</Th>
              <Th>{t("quality.colQuality")}</Th>
            </>
          }
        >
          {filtered.map((c) => {
            const isHighlighted = highlightCallId === c.callId;
            const isExpanded = openCallId === c.callId;
            return (
              <React.Fragment key={c.callId}>
                <tr
                  ref={(el) => {
                    if (el) rowRefs.current.set(c.callId, el);
                    else rowRefs.current.delete(c.callId);
                  }}
                  className={isHighlighted ? "bg-primary/5" : undefined}
                >
                  <Td className="tabular-nums whitespace-nowrap">{format.dateTime(new Date(c.startedAt), "time")}</Td>
                  <Td>
                    <div className="font-medium tabular-nums">{formatLineNumber(c.callerNumber)}</div>
                    {c.patientId ? (
                      <Link href={`/patients/${c.patientId}`} className="text-xs text-primary hover:underline">
                        {c.patientName}
                        {c.medicalRecordNumber ? ` #${c.medicalRecordNumber}` : ""}
                      </Link>
                    ) : c.patientName ? (
                      <div className="text-xs text-muted-foreground">{c.patientName}</div>
                    ) : null}
                    {c.repeatCaller && <HangupBadge pattern="repeat_quick_hangup" />}
                  </Td>
                  <Td className="whitespace-nowrap">{lineLabel({ line: c.line, labelKey: channelLabelKey(c.channel, channelLabels) }, t.has, t)}</Td>
                  <Td><StatusBadge kind="assistantReportReason" value={c.reason} /></Td>
                  <Td className="text-right tabular-nums">{c.secondsBeforeAssistant}</Td>
                  <Td className="tabular-nums whitespace-nowrap">{c.operatorsOnCall} / {c.operatorsFree}</Td>
                  <Td className="text-right tabular-nums">{formatMinSec(c.talkSeconds)}</Td>
                  <Td><StatusBadge kind="assistantReportResult" value={c.result} /></Td>
                  <Td className="w-56 max-w-56">
                    {c.summary || c.callerSaid ? (
                      <Popover>
                        {/* A plain block button, not the kit Button: that one is `inline-flex shrink-0
                            whitespace-nowrap`, so its content never actually truncates inside a table
                            cell — it just grows past the cell and overlaps the next column (owner report,
                            28-dic-2026). A block element with its own max-width truncates for real. */}
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="block w-full max-w-56 truncate text-left text-sm text-primary hover:underline"
                          >
                            {c.summary || t("seeMore")}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-80 text-sm">
                          {c.summary && <p>{c.summary}</p>}
                          {c.callerSaid && (
                            <div className="mt-2 border-t pt-2">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("whatCallerSaid")}</div>
                              <p className="mt-1">{c.callerSaid}</p>
                            </div>
                          )}
                        </PopoverContent>
                      </Popover>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </Td>
                  <Td>
                    {c.calledBack ? (
                      t("calledBackAfter", {
                        name: c.calledBack.staffName,
                        duration: formatHoursMinutes(c.calledBack.minutesAfter),
                      })
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </Td>
                  <Td>
                    {c.evaluation ? (
                      <button
                        type="button"
                        onClick={() => setOpenCallId(isExpanded ? null : c.callId)}
                        className="flex flex-wrap items-center gap-1 text-left"
                      >
                        <StatusBadge kind="assistantReportHandling" value={c.evaluation.handling} />
                        {c.evaluation.topics.slice(0, 3).map((topic, i) => (
                          <Badge key={i} variant={topic.offered === "no" ? "destructive" : "outline"}>
                            {topic.topic}
                          </Badge>
                        ))}
                      </button>
                    ) : (
                      <span className="text-muted-foreground">{t("evaluation.pending")}</span>
                    )}
                  </Td>
                  <Td>
                    <QualityChips flags={c.qualityFlags} />
                  </Td>
                </tr>
                {isExpanded && c.evaluation && (
                  <tr>
                    <Td colSpan={12} className="bg-muted/30">
                      <div className="grid gap-4 py-2 sm:grid-cols-3">
                        <EvaluationDetailList label={t("evaluation.didWell")} items={c.evaluation.didWell} />
                        <EvaluationDetailList label={t("evaluation.missed")} items={c.evaluation.missed} />
                        <EvaluationDetailList label={t("evaluation.wrongInfo")} items={c.evaluation.wrongInfo} />
                      </div>
                    </Td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </RecordTable>
      )}
      <p className="border-t px-5 py-3 text-xs text-muted-foreground">{t("freeNote")}</p>
    </Panel>
  );
}

/** One of the three evaluation detail columns (Lo que hizo bien / Lo que faltó / Información errónea)
 *  — free text the model already wrote in Spanish, never run through t(). */
function EvaluationDetailList({ label, items }: { label: string; items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
