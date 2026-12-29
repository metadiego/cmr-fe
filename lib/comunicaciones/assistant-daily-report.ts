// Pure helpers for "Marypili — informe diario" (cmr-be PR #986, handoff-informe-diario-maripili.md):
// the day's calls answered by the assistant, with their reason/result/callback. Extended by
// handoff-informe-marypili-evaluacion.md ("feat(callcenter): evaluate each Marypili call") with the
// per-call/per-day evaluation helpers below. Nothing here talks to the network (tested in lib/, per
// repo rule 5).

import type { AssistantReportCall, AssistantReportDayTopic } from "@/lib/api/callcenter-assistant-report";

/** A 0..1 fraction (or null with too little data) — display wants a whole percent, still null when
 *  there isn't one (never a misleading 0%). Shared by `totals.noAnswerShare` and
 *  `evaluation.quality.handledWellShare`, same shape either way. */
export function assistantReportFractionPercent(share: number | null): number | null {
  return share == null ? null : Math.round(share * 100);
}

/** Any call that day reported a schedule the switchboard doesn't know yet — the handoff's own
 *  page-level warning ("La central aún no reportó su horario"), not just a per-row chip. */
export function assistantReportHasScheduleUnknown(calls: readonly Pick<AssistantReportCall, "reason">[]): boolean {
  return calls.some((c) => c.reason === "schedule_unknown");
}

export const ASSISTANT_REPORT_FILTER_ALL = "__all__";

/** Client-side filter by reason and/or result; `ASSISTANT_REPORT_FILTER_ALL` (or omitted) means no
 *  filter on that dimension. */
export function assistantReportMatchesFilter(
  call: Pick<AssistantReportCall, "reason" | "result">,
  reasonFilter: string,
  resultFilter: string,
): boolean {
  if (reasonFilter !== ASSISTANT_REPORT_FILTER_ALL && call.reason !== reasonFilter) return false;
  if (resultFilter !== ASSISTANT_REPORT_FILTER_ALL && call.result !== resultFilter) return false;
  return true;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Recipients list for the daily-report email: up to 20, each a plausible email — same shape the BE
 *  itself enforces, checked here so the form can disable Save before a round trip. */
export function isValidAssistantReportRecipients(emails: readonly string[]): boolean {
  return emails.length <= 20 && emails.every((e) => EMAIL_RE.test(e));
}

/** `quickHangupSeconds`: a call under this many seconds counts as a quick hang-up, 1..120. */
export function isValidQuickHangupSeconds(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 120;
}

/** CSV export (ReportActions): one row per call, header first — the same columns the table shows. */
export function assistantReportCsvRows(
  calls: readonly AssistantReportCall[],
): ReadonlyArray<ReadonlyArray<string | number>> {
  const header = [
    "startedAt",
    "callerNumber",
    "patientName",
    "medicalRecordNumber",
    "line",
    "reason",
    "secondsBeforeAssistant",
    "operatorsOnCall",
    "operatorsFree",
    "talkSeconds",
    "result",
    "summary",
    "calledBackBy",
    "calledBackMinutesAfter",
  ];
  const rows = calls.map((c) => [
    c.startedAt,
    c.callerNumber,
    c.patientName ?? "",
    c.medicalRecordNumber ?? "",
    c.line,
    c.reason,
    c.secondsBeforeAssistant,
    c.operatorsOnCall,
    c.operatorsFree,
    c.talkSeconds,
    c.result,
    c.summary ?? "",
    c.calledBack?.staffName ?? "",
    c.calledBack?.minutesAfter ?? "",
    c.evaluation?.handling ?? "",
    c.evaluation?.outcome ?? "",
  ]);
  return [header, ...rows];
}

/** "Temas preguntados" shows at most the top 15, busiest first (ties keep their original order). */
export function assistantReportTopTopics(
  topics: readonly AssistantReportDayTopic[],
  limit = 15,
): readonly AssistantReportDayTopic[] {
  return [...topics].sort((a, b) => b.count - a.count).slice(0, limit);
}

/** A call the table's "solo fuera de catálogo" quick filter should keep: at least one topic the
 *  clinic doesn't offer. Evaluation pending (`null`) never matches — nothing to filter on yet. */
export function assistantReportIsOutOfScope(call: Pick<AssistantReportCall, "evaluation">): boolean {
  return call.evaluation?.topics.some((t) => t.offered === "no") ?? false;
}

/** The "solo mal/parcial" quick filter: Marypili didn't fully handle the call. */
export function assistantReportIsPoorlyHandled(call: Pick<AssistantReportCall, "evaluation">): boolean {
  return call.evaluation != null && call.evaluation.handling !== "yes";
}

/** `evaluationGuidelines`: free text the model reads as policy, ≤4000 chars (empty is valid — optional). */
export function isValidEvaluationGuidelines(text: string): boolean {
  return text.length <= 4000;
}

const CATALOG_PRODUCT_TYPE_VALUES = new Set(["servicio", "compuesto", "unico", "base"]);

/** `catalogProductTypes`: at least one of the fixed BE enum values, no duplicates/unknowns. */
export function isValidCatalogProductTypes(types: readonly string[]): boolean {
  return types.length > 0 && types.every((t) => CATALOG_PRODUCT_TYPE_VALUES.has(t)) && new Set(types).size === types.length;
}

/** «Evaluar pendientes» / «Re-evaluar el día»: keep calling spanish-summaries while this is true. */
export function assistantEvaluationHasMoreToRun(remaining: number): boolean {
  return remaining > 0;
}
