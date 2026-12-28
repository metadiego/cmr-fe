// Marypili's daily call report (cmr-be PR #986, handoff-informe-diario-maripili.md). Hand-typed ahead
// of `gen:api` (this sandbox could not regenerate lib/api/schema.d.ts against a Node new enough to run
// the englishify post-step — see the commit this file ships in).

import { apiFetch } from "./client";

export type AssistantReportCalledBack = {
  extension: string;
  staffName: string;
  minutesAfter: number;
};

export type AssistantReportCall = {
  callId: string;
  startedAt: string;
  callerNumber: string;
  patientId: string | null;
  patientName: string | null;
  medicalRecordNumber: string | null;
  line: string;
  channel: string;
  reason: string;
  reasonLabelKey: string;
  secondsBeforeAssistant: number;
  operatorsOnCall: number;
  operatorsFree: number;
  talkSeconds: number;
  result: string;
  resultLabelKey: string;
  appointmentId: string | null;
  summary: string | null;
  callerSaid: string | null;
  calledBack: AssistantReportCalledBack | null;
};

export type AssistantReportTotals = {
  calls: number;
  answeredByAssistant: number;
  booked: number;
  rescheduled: number;
  confirmed: number;
  transferred: number;
  quickHangups: number;
  calledBack: number;
  byReason: {
    no_answer: number;
    off_hours: number;
    holiday: number;
    direct: number;
    schedule_unknown: number;
  };
  /** 0..1, null when there isn't enough data to show a rate. */
  noAnswerShare: number | null;
};

export type AssistantDailyReport = {
  day: string;
  timeZone: string;
  totals: AssistantReportTotals;
  calls: AssistantReportCall[];
};

export function getAssistantDailyReport(day?: string, centerIds?: readonly string[]): Promise<AssistantDailyReport> {
  const sp = new URLSearchParams();
  if (day) sp.set("day", day);
  if (centerIds && centerIds.length > 0) sp.set("centerIds", centerIds.join(","));
  const qs = sp.toString();
  return apiFetch<AssistantDailyReport>(`/callcenter/assistant/daily-report${qs ? `?${qs}` : ""}`);
}
