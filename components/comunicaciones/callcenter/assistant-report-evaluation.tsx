"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import type { AssistantReportDayEvaluation } from "@/lib/api/callcenter-assistant-report";
import { postSpanishSummaries } from "@/lib/api/callcenter-assistant-report";
import { assistantEvaluationHasMoreToRun, assistantReportFractionPercent, assistantReportTopTopics } from "@/lib/comunicaciones/assistant-daily-report";
import { useSubmit } from "@/components/kit/use-submit";
import { useConfirm } from "@/components/kit/confirm-host";
import { Panel, RecordTable, Th, Td, EmptyState } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const OUTCOME_KEYS = ["booked", "rescheduled", "confirmed", "cancelled", "info_only", "transferred", "hung_up", "unresolved"] as const;
const BAR_TONE: Record<"yes" | "no" | "unknown", string> = { yes: "bg-success", no: "bg-destructive", unknown: "bg-muted-foreground/50" };

// handoff-informe-marypili-evaluacion.md: the day's evaluation summary, sitting between the existing
// KPI row and the per-call table on the Marypili daily report. `evaluation` is null before the feature
// shipped for that day (or while it's still catching up) — rendered as its own calm panel, never an
// error, `pendingCalls` is the honest "why nothing here yet".
export function AssistantReportEvaluation({
  evaluation,
  day,
  onReload,
  onHighlightCall,
}: {
  evaluation: AssistantReportDayEvaluation | null;
  day: string;
  onReload: () => void;
  onHighlightCall: (callId: string) => void;
}) {
  const t = useTranslations("callcenter.assistantReport.evaluation");
  const confirm = useConfirm();
  const [progress, setProgress] = React.useState<string | null>(null);

  async function runSummaries(reevaluateBefore?: string) {
    setProgress(t("progressStarting"));
    let remaining = Infinity;
    let totalEvaluated = 0;
    let totalNoConversation = 0;
    while (assistantEvaluationHasMoreToRun(remaining)) {
      const result = await postSpanishSummaries(day, 10, reevaluateBefore);
      remaining = result.remaining;
      totalEvaluated += result.evaluated;
      totalNoConversation += result.noConversation;
      setProgress(t("progressRunning", { evaluated: totalEvaluated, remaining }));
    }
    setProgress(t("progressDone", { evaluated: totalEvaluated, noConversation: totalNoConversation }));
    onReload();
  }

  const { submitting: evaluating, submit: evaluatePending } = useSubmit(() => runSummaries());
  const { submitting: reevaluating, submit: reevaluateDay } = useSubmit(() => runSummaries(new Date().toISOString()));

  async function onReevaluateClick() {
    const ok = await confirm({
      title: t("reevaluateConfirmTitle"),
      description: t("reevaluateConfirmDescription"),
    });
    if (ok) reevaluateDay();
  }

  const busy = evaluating || reevaluating;

  return (
    <Panel
      title={t("sectionTitle")}
      actions={
        <div className="no-print flex items-center gap-2">
          {progress && <span className="text-xs text-muted-foreground">{progress}</span>}
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => evaluatePending()}>
            {t("evaluateButton")}
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onReevaluateClick}>
            {t("reevaluateButton")}
          </Button>
        </div>
      }
    >
      {!evaluation ? <EmptyState>{t("noneYet")}</EmptyState> : <EvaluationBody evaluation={evaluation} onHighlightCall={onHighlightCall} />}
    </Panel>
  );
}

function EvaluationBody({
  evaluation,
  onHighlightCall,
}: {
  evaluation: AssistantReportDayEvaluation;
  onHighlightCall: (callId: string) => void;
}) {
  const t = useTranslations("callcenter.assistantReport.evaluation");
  const tRoot = useTranslations();
  const handledWellPercent = assistantReportFractionPercent(evaluation.quality.handledWellShare);
  const maxTopicCount = Math.max(...evaluation.topics.map((x) => x.count), 1);
  const maxOutcomeCount = Math.max(...OUTCOME_KEYS.map((k) => evaluation.outcomes[k]), 1);

  return (
    <div className="space-y-5 p-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard
          label={t("kpiHandledWell")}
          value={handledWellPercent ?? "—"}
          suffix={handledWellPercent == null ? "" : "%"}
          hint={t("kpiHandledWellBreakdown", { yes: evaluation.quality.yes, partly: evaluation.quality.partly, no: evaluation.quality.no })}
        />
        <KpiCard label={t("kpiOutOfScope")} value={evaluation.outOfScopeCalls} />
        <KpiCard label={t("kpiWrongInfo")} value={evaluation.quality.wrongInfoCalls} danger={evaluation.quality.wrongInfoCalls > 0} />
        <KpiCard
          label={t("kpiEvaluated")}
          value={`${evaluation.evaluatedCalls} / ${evaluation.evaluatedCalls + evaluation.pendingCalls}`}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section>
          <h3 className="text-xs font-medium text-muted-foreground">{t("topicsTitle")}</h3>
          {evaluation.topics.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("topicsEmpty")}</p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {assistantReportTopTopics(evaluation.topics).map((topic, i) => (
                <div key={i} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">{topic.topic}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{topic.count}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", BAR_TONE[topic.offered])}
                      style={{ width: `${Math.max(2, Math.min(100, (topic.count / maxTopicCount) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <h3 className="text-xs font-medium text-muted-foreground">{t("outcomesTitle")}</h3>
          <div className="mt-2 space-y-1.5">
            {OUTCOME_KEYS.filter((key) => evaluation.outcomes[key] > 0).map((key) => (
              <div key={key} className="space-y-0.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <StatusBadge kind="assistantReportOutcome" value={key} />
                  <span className="shrink-0 tabular-nums text-muted-foreground">{evaluation.outcomes[key]}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, Math.min(100, (evaluation.outcomes[key] / maxOutcomeCount) * 100))}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section>
        <h3 className="text-xs font-medium text-muted-foreground">{t("outOfScopeTitle")}</h3>
        {evaluation.outOfScope.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("outOfScopeEmpty")}</p>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("outOfScopeTopic")}</Th>
                <Th right>{t("outOfScopeCount")}</Th>
                <Th>{t("outOfScopeExamples")}</Th>
              </>
            }
          >
            {evaluation.outOfScope.map((row, i) => (
              <tr key={i}>
                <Td>{row.topic}</Td>
                <Td className="text-right tabular-nums">{row.count}</Td>
                <Td>
                  <div className="flex flex-wrap gap-2">
                    {row.examples.map((example) => (
                      <button
                        key={example.callId}
                        type="button"
                        onClick={() => onHighlightCall(example.callId)}
                        className="rounded-md border px-2 py-0.5 text-xs text-primary hover:underline"
                      >
                        {example.callerNumber}
                      </button>
                    ))}
                  </div>
                </Td>
              </tr>
            ))}
          </RecordTable>
        )}
      </section>

      <section>
        <h3 className="text-xs font-medium text-muted-foreground">{t("qualityMissesTitle")}</h3>
        {evaluation.quality.misses.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("qualityMissesEmpty")}</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {evaluation.quality.misses.map((miss) => (
              <li key={miss.code} className="flex items-center justify-between gap-2 text-sm">
                <span>{tRoot.has(miss.labelKey) ? tRoot(miss.labelKey) : miss.code}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{miss.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function KpiCard({ label, value, suffix, hint, danger }: { label: string; value: React.ReactNode; suffix?: string; hint?: string; danger?: boolean }) {
  return (
    <div className="rounded-lg border bg-card p-3 shadow-xs">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className={cn("mt-1 font-mono text-2xl font-bold tabular-nums", danger && "text-destructive")}>
        {value}
        {suffix}
      </div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}
