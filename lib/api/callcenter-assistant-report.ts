// Marypili's daily call report (cmr-be PR #986, handoff-informe-diario-maripili.md). Hand-typed ahead
// of `gen:api` (this sandbox could not regenerate lib/api/schema.d.ts against a Node new enough to run
// the englishify post-step — see the commit this file ships in).
//
// Evaluation (handoff-informe-marypili-evaluacion.md, "feat(callcenter): evaluate each Marypili call",
// extends PR #986/#989): each call Marypili answers can be scored against what the clinic actually
// offers — confirmed live via the public OpenAPI doc (`/callcenter/assistant/spanish-summaries` exists
// in both v1 and v2), though the daily-report response itself isn't published with per-field detail
// there (`schema: {type: object}`), so these evaluation shapes are hand-typed from the handoff's own
// JSON examples, same as the rest of this file.

import { apiFetch } from "./client";
import type { MissedRecoveryStatus } from "./callcenter";
import type { HangupPattern } from "@/lib/comunicaciones/callcenter-dashboard";

export type AssistantReportCalledBack = {
  extension: string;
  staffName: string;
  minutesAfter: number;
};

/** One topic a caller asked about, as the model classified it. `catalogItem` is the matched product/
 *  service when `offered` isn't "unknown"; null when nothing in the catalogue matched. */
export type AssistantReportCallTopic = {
  topic: string; // free text, already in Spanish (the model writes it) — never run through t()
  kind: string;
  kindLabelKey: string;
  offered: "yes" | "no" | "unknown";
  offeredLabelKey: string;
  catalogItem: string | null;
};

/** A repeated shortcoming across the day's calls (e.g. "didn't offer an evaluation consult"). */
export type AssistantReportQualityMiss = {
  code: string;
  labelKey: string;
  count: number;
};

/** One evaluated call's own scoring — null on `AssistantReportCall.evaluation` means "not evaluated
 *  yet" (the cron catches up within 48h, or a manager can run "Evaluar pendientes"), never an error. */
export type AssistantCallEvaluation = {
  topics: AssistantReportCallTopic[];
  outcome: string;
  outcomeLabelKey: string;
  handling: "yes" | "partly" | "no";
  handlingLabelKey: string;
  didWell: string[]; // free text, already in Spanish — never run through t()
  missed: string[];
  wrongInfo: string[];
  missedCodes: string[];
  misses: Array<{ code: string; labelKey: string }>;
  model: string;
  evaluatedAt: string;
};

/** The automatic quality check (cmr-be PR #1043): the switched-on flags of a call, labelKey-named. */
export type AssistantQualityFlagCode = "tool_error" | "no_callback_offered" | "cut_off" | "promise_not_kept";

export type AssistantQualityFlag = {
  code: AssistantQualityFlagCode;
  labelKey: string;
  reasonLabelKey?: string;
  tool?: string;
  excerpt?: string;
  callerTurns?: number;
  reason?: string;
  lastCallerText?: string | null;
  promise?: string;
  tools?: string[];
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
  /** null = not evaluated yet (cmr-be "evaluate each Marypili call"). */
  evaluation: AssistantCallEvaluation | null;
  /** "Llama y cuelga" (cmr-be PR #995) — this caller's number has the repeat quick-hangup pattern. */
  repeatCaller: boolean;
  /** null = never checked; [] = checked and clean. */
  qualityFlags: AssistantQualityFlag[] | null;
};

export type AssistantCallToReview = {
  callId: string;
  startedAt: string;
  callerNumber: string | null;
  patientName: string | null;
  flags: AssistantQualityFlag[];
};

export type AssistantReportHeadline = {
  answered: number;
  booked: number;
  rescheduled: number;
  confirmed: number;
  callbacksCaptured: number;
  locationSmsSent: number;
};

export type AssistantReportAppointment = {
  appointmentId: string;
  kind: "booked" | "rescheduled";
  kindLabelKey: string;
  centerId: string;
  centerName: string | null;
  patientId: string | null;
  patientName: string | null;
  phone: string | null;
  date: string;
  time: string | null;
  typeName: string | null;
  firstVisit: boolean;
  visitLabelKey: string;
  fromSms: boolean;
  createdAt: string;
};

export type AssistantReportPriorityCallback = {
  rank: number;
  id: string;
  priority: "lost_booking" | "asked_callback" | "quick_hangup" | "other";
  priorityLabelKey: string;
  number: string;
  name: string | null;
  reason: string | null;
  channel: string;
  promisedDate: string | null;
  createdAt: string;
  callId: string | null;
  summary: string | null;
  outcome: string | null;
  outcomeLabelKey: string | null;
  transcriptExcerpt: string[];
  link: string | null;
};

export type AssistantReportSmsConversation = {
  number: string;
  patientName: string | null;
  lastMessage: string | null;
  lastDirection: "inbound" | "outbound";
  lastAt: string;
  needsAction: boolean;
};

export type AssistantReportSms = {
  followupSent: number;
  followupFailed: number;
  locationSent: number;
  inbound: number;
  assistantReplies: number;
  repliedNumbers: number;
  bookedFromSms: number;
  conversations: AssistantReportSmsConversation[];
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
  callsToReview?: number;
  /** "Llama y cuelga" (cmr-be PR #995) — how many distinct callers hit the repeat pattern that day. */
  repeatHangupCallers: number;
};

/** One "Llamaron y colgaron enseguida" caller for the day (cmr-be PR #995). */
export type AssistantReportHangupCaller = {
  number: string;
  attempts: number;
  quickHangups: number;
  hangupPattern: HangupPattern | null;
  labelKey: string | null;
  patientName: string | null;
  patientRecord: string | null;
  lastAt: string;
  status: MissedRecoveryStatus;
};

/** cmr-be PR #995 — `callers` arrives with `repeat_quick_hangup` rows already first. */
export type AssistantReportHangups = {
  attempts: number;
  numbers: number;
  repeatNumbers: number;
  callers: AssistantReportHangupCaller[];
};

/** One topic the day's callers asked about in aggregate, for the "Temas preguntados" bars. */
export type AssistantReportDayTopic = {
  topic: string; // free text, already in Spanish — never run through t()
  kind: string;
  offered: "yes" | "no" | "unknown";
  count: number;
};

export type AssistantReportOutOfScopeExample = {
  callId: string;
  startedAt: string;
  callerNumber: string;
};

export type AssistantReportOutOfScope = {
  topic: string; // free text, already in Spanish — never run through t()
  count: number;
  examples: AssistantReportOutOfScopeExample[];
};

export type AssistantReportOutcomes = {
  booked: number;
  rescheduled: number;
  confirmed: number;
  cancelled: number;
  info_only: number;
  transferred: number;
  hung_up: number;
  unresolved: number;
};

export type AssistantReportQuality = {
  yes: number;
  partly: number;
  no: number;
  /** 0..1, null when there isn't enough evaluated data to show a rate. */
  handledWellShare: number | null;
  misses: AssistantReportQualityMiss[];
  wrongInfoCalls: number;
};

/** The day's evaluation summary — absent/null on a report from before this feature shipped, or while
 *  the day's calls are still being evaluated (never an error, `pendingCalls` says how many are left). */
export type AssistantReportDayEvaluation = {
  evaluatedCalls: number;
  pendingCalls: number;
  topics: AssistantReportDayTopic[];
  outOfScopeCalls: number;
  outOfScope: AssistantReportOutOfScope[];
  outcomes: AssistantReportOutcomes;
  quality: AssistantReportQuality;
};

export type AssistantDailyReport = {
  day: string;
  timeZone: string;
  totals: AssistantReportTotals;
  calls: AssistantReportCall[];
  evaluation: AssistantReportDayEvaluation | null;
  /** "Llamaron y colgaron enseguida" (cmr-be PR #995) — always present, even with zero callers. */
  hangups: AssistantReportHangups;
  /** cmr-be PR #1043: the specialists' part of the report, and the calls the quality check flagged. */
  headline?: AssistantReportHeadline;
  appointments?: AssistantReportAppointment[];
  pendingCallbacksTotal?: number;
  priorityCallbacks?: AssistantReportPriorityCallback[];
  sms?: AssistantReportSms;
  callsToReview?: AssistantCallToReview[];
};

export function getAssistantDailyReport(day?: string, centerIds?: readonly string[]): Promise<AssistantDailyReport> {
  const sp = new URLSearchParams();
  if (day) sp.set("day", day);
  if (centerIds && centerIds.length > 0) sp.set("centerIds", centerIds.join(","));
  const qs = sp.toString();
  return apiFetch<AssistantDailyReport>(`/callcenter/assistant/daily-report${qs ? `?${qs}` : ""}`);
}

/** «Evaluar pendientes» / «Re-evaluar el día»: both call this, the second with `reevaluateBefore` set
 *  to the ISO instant the button was pressed (captured ONCE per run, not recomputed each loop tick).
 *  `limit` must stay at 10 (the handoff's own words: each call takes seconds, don't raise it) — the
 *  caller loops while `remaining > 0`, same `day`/`reevaluateBefore` each time. */
export type SpanishSummariesResult = {
  examined: number;
  written: number;
  failed: number;
  evaluated: number;
  evaluationFailed: number;
  remaining: number;
  noConversation: number;
  model: string;
  evaluationModel: string;
};

export function postSpanishSummaries(
  day: string,
  limit: number,
  reevaluateBefore?: string,
): Promise<SpanishSummariesResult> {
  return apiFetch<SpanishSummariesResult>("/callcenter/assistant/spanish-summaries", {
    method: "POST",
    body: JSON.stringify({ day, limit, ...(reevaluateBefore ? { reevaluateBefore } : {}) }),
  });
}
