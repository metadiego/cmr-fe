// Pure helpers for "Marypili — informe diario" (cmr-be PR #986, handoff-informe-diario-maripili.md):
// the day's calls answered by the assistant, with their reason/result/callback. Nothing here talks to
// the network (tested in lib/, per repo rule 5).

import type { AssistantReportCall } from "@/lib/api/callcenter-assistant-report";

/** `noAnswerShare` arrives as a 0..1 fraction (or null with too little data) — display wants a whole
 *  percent, still null when there isn't one (never a misleading 0%). */
export function assistantReportNoAnswerPercent(share: number | null): number | null {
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
  ]);
  return [header, ...rows];
}
