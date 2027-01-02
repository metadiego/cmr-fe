// Call Center dashboard (cmr-be #717, handoff .personal/handoff-callcenter-en-comunicaciones.md).
// Entirely ahead of the generated schema: `lib/api/schema.d.ts` still only has Phase 1's flat
// `calls`/`channels`/`live-at` shapes (no pagination envelope, no staffName/patientName, no
// statistics/missed-report/push-health/stream routes at all) because `npm run gen:api` hasn't run
// since PR #717 — every type below is hand-typed from the handoff, verified against prod responses.
//
// "Es UN solo call center": every read is COMBINED across centers by default (tenant = null, omits
// X-Tenant-ID), with an optional `centerIds` narrowing filter — never gated behind useCentroGate.

import { apiFetch, apiFetchPaged } from "./client";
import type { Paginated } from "./types";
import { callFromApi } from "@/lib/comunicaciones/call-row";
import type { HangupPattern } from "@/lib/comunicaciones/callcenter-dashboard";

export type CallDirection = "entrante" | "saliente" | "interna" | "facebook" | "marypili";
export type CallStatus = "desconocido" | "perdida" | "fallida" | "contestada" | "ocupada";
export type CallTab = "answered" | "missed" | "all";

// Marypili (IA) call outcome (cmr-be #892, handoff-callcenter-marypili-y-capturas.md §1). `null` on
// a switchboard call (only Marypili's own calls carry one).
export type CallOutcome = "booked" | "rescheduled" | "cancelled" | "confirmed" | "transferred" | "ended";

// The date window the BE actually resolved, same shape under `meta.window` (ApiMeta) for /calls and
// top-level on the other call-center reads (cmr-be #891).
export type CallWindow = {
  from: string;
  to: string;
  zone: string;
  days: number;
  /** No `from`/`to` at all was asked — the BE fell back to today. */
  defaultedToToday: boolean;
  /** The caller asked for every call ever (no date filter applied at all). */
  allHistory: boolean;
};

// Who (or what) handled a journey's customer-facing leg (cmr-be #897). A switchboard-only call is
// "human"; one Marypili never transferred is "assistant"; one she handed off is
// "assistant_then_human"; one nobody ever picked up is "nobody" (never counted as a Marypili miss).
export type CallHandledBy = "assistant" | "assistant_then_human" | "human" | "nobody";

export type Call = {
  id: string;
  /** "ucm-bayamon" | "3cx". */
  pbx: string;
  from: string | null;
  toNumber: string | null;
  extension: string | null;
  // cmr-be #897 §2: the BE's promised fix to the old `address` glossary mistake — `direction` is now
  // narrowed to the three REAL call directions; what the switchboard reported (including the old
  // "facebook"/"marypili" pseudo-directions, now a channel/journey fact, not a direction) moved to
  // `reportedDirection`.
  direction: "entrante" | "saliente" | "interna" | null;
  reportedDirection: CallDirection | null;
  /** The number the customer actually dialed (cmr-be #897 §2); null on outbound and internal calls. */
  lineNumber: string | null;
  /** The call's recorrido across line → Marypili → person; null on a call that is its own journey. */
  journeyId: string | null;
  journeyRole: "entry" | "assistant" | "transfer" | null;
  startedAt: string | null;
  answeredAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
  talkTimeSeconds: number;
  status: CallStatus;
  channel: string;
  recordingFile: string | null;
  transcript: string | null;
  // cmr-be #896: true on a Marypili (IA) call — recordingFile/transcript stay null, but the
  // recording and transcript are both fetched live from VAPI (see getCallcenterTranscript below).
  fromAssistant?: boolean;
  staffId: string | null;
  staffName: string | null;
  patientId: string | null;
  patientName: string | null;
  patientRecord: string | null;
  // Marypili (IA), cmr-be #892 §1: null on a switchboard call, set only on her own calls.
  outcome: CallOutcome | null;
  summary: string | null;
  /** Every appointment that came out of the call, oldest first. */
  appointments: { appointmentId: string; link: string }[];
  /** Technical, secondary (a tooltip, never the main chip). */
  endedReason: string | null;
  /** The switchboard call Marypili continued — already excluded from this same list (counted once). */
  continuesCallId: string | null;
};

export type ListCallsParams = {
  from: string;
  to: string;
  tab?: CallTab;
  channel?: string;
  extension?: string;
  staffId?: string;
  number?: string;
  direction?: CallDirection;
  pbx?: string;
  line?: string;
  journeyId?: string;
  page?: number;
  limit?: number;
};

export async function listCalls(params: ListCallsParams, centroId?: string | null): Promise<Paginated<Call>> {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") sp.set(k, String(v));
  // v2 names the call's direction `address`: callFromApi puts it in `direction` (lib/comunicaciones/call-row.ts).
  const page = await apiFetchPaged<Call>(`/callcenter/calls?${sp.toString()}`, {}, centroId);
  return { ...page, items: page.items.map(callFromApi) };
}

// cmr-be #851, handoff en-vivo-por-llamada: one row per CALL, not per extension — two simultaneous
// calls on the same extension or queue are two rows, and a row disappears on its own once the call
// ends (no more "libre" row). `callKey`/`toNumber`/`direction`/`channel`/`staffId`.../`onHold` are
// hand-typed ahead of `gen:api` (verified directly against cmr-be's LlamadaEnVivoEntity + the
// api-ingles field map, not just the handoff's prose — same due diligence as `Call` above).
// `extension` is "-" when nobody has taken the call yet; rows from the old per-extension feed carry
// `callKey: null` and show degraded (no direction/toNumber/rings/onHold of their own).
export type LiveCall = {
  id: string;
  pbx: string;
  extension: string;
  callKey: string | null;
  status: string;
  from: string | null;
  toNumber: string | null;
  direction: "entrante" | "saliente" | "interna" | null;
  channel: string;
  rings: number;
  onHold: boolean;
  startedAt: string | null;
  elapsedSeconds: number;
  agentReportedAt: string;
  staffId: string | null;
  staffName: string | null;
  patientId: string | null;
  patientName: string | null;
  patientRecord: string | null;
};

export function getLiveCalls(centroId?: string | null): Promise<LiveCall[]> {
  return apiFetch<LiveCall[]>(`/callcenter/live-at`, {}, centroId);
}

export type PushHealth = {
  pbx: string;
  lastCallAt: string | null;
  minutesSince: number | null;
  minutesBehind: number | null;
  withinHours: boolean;
  lagAlertMinutes: number;
  behind: boolean;
  hours: { days: number[]; start: string; end: string };
};

export function getPushHealth(centroId?: string | null): Promise<PushHealth[]> {
  return apiFetch<PushHealth[]>(`/callcenter/push-health`, {}, centroId);
}

// SSE event shape for /callcenter/stream (lib/api/citas-stream.ts's `subscribeCitas` parses the frame;
// this app never reads the typed `status` payload below — a `llamada` event only triggers a REST
// refetch — so it is documented here, not consumed, matching the handoff's own verified shape).
export type CallStreamStatus = {
  pbx: string;
  status: CallStatus;
  direction: CallDirection;
  channel: string;
  extension: string | null;
  staffId: string | null;
  patientId: string | null;
  startedAt: string | null;
};

// --- Configuration (callcenter.admin), handoff §7. One call center (cmr-be callcenter-redesign §2): the
// lines are one list, written with no center, and the settings are one set for the whole call center.

export type CallcenterChannel = {
  id: string;
  number: string;
  channel: string;
  labelKey: string | null;
  active: boolean;
  /** Which central this line belongs to (cmr-be #897 §3), e.g. "ucm-bayamon" | "3cx" | "vapi-marypili". */
  pbx?: string | null;
  /** Whether this is the central's own default line — only one may be active per `pbx`. */
  defaultForPbx?: boolean;
};

export type CallcenterChannelPayload = {
  number: string;
  channel: string;
  labelKey?: string;
  active?: boolean;
  pbx?: string;
  defaultForPbx?: boolean;
};

export function listCallcenterChannels(): Promise<CallcenterChannel[]> {
  return apiFetch<CallcenterChannel[]>(`/callcenter/channels`);
}
export function createCallcenterChannel(payload: CallcenterChannelPayload): Promise<CallcenterChannel> {
  return apiFetch<CallcenterChannel>(`/callcenter/channels`, { method: "POST", body: JSON.stringify(payload) });
}
export function updateCallcenterChannel(id: string, payload: Partial<CallcenterChannelPayload>): Promise<CallcenterChannel> {
  return apiFetch<CallcenterChannel>(`/callcenter/channels/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) });
}
export function deleteCallcenterChannel(id: string): Promise<void> {
  return apiFetch<void>(`/callcenter/channels/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** One set for the whole call center (cmr-be be#910): no center to ask for or send. */
export type InterestedLeadSettings = {
  enabled: boolean;
  prioritize: boolean;
  outcomes: string[];
  topicKinds: string[];
};

export type ReportSectionKey = "headline" | "appointments" | "priorityCallbacks" | "callsToReview" | "sms" | "footer";
export type ReportScreenKey = "booked" | "sms" | "patientDesk" | "sentEmails";

/** Quality check switches (cmr-be PR #1043). The patterns are advanced: regex / word lists as text. */
export type CallQualitySettings = {
  toolError: { enabled: boolean; errorPattern: string; alert: boolean; callbackRequest: boolean; callbackReason: string };
  noCallbackOffered: { enabled: boolean; minCallerTurns: number; callbackTools: string[]; suppressWhenOutcomes: string[] };
  cutOff: { enabled: boolean; assistantEndedReasons: string[]; goodbyePattern: string; unfinishedWords: string[] };
  promiseNotKept: { enabled: boolean; acceptPattern: string; promises: { key: string; tools: string[] }[] };
};

export type CallcenterSettings = {
  timeZone: string;
  hours: { days: number[]; start: string; end: string };
  lagAlertMinutes: number;
  /** Minimum calls a statistics block needs before `answerRate` is a number (cmr-be #891), 1..1000, default 10. */
  minCallsForRate: number;
  /** The center whose staff get the "phone system silent" alert; null = nobody (cmr-be be#910). */
  alertCenterId: string | null;
  /** Minutes after a call within which the caller's new appointment counts as booked by it, 1..120, default 10. */
  bookingWindowMinutes: number;
  /** "Colgó enseguida" (cmr-be PR #995) — a call shorter than this is a quick hang-up, 0..60, default 5.
   *  Distinct from `assistantDailyReport.quickHangupSeconds`, which only feeds the report email. */
  quickHangupSeconds: number;
  /** "Llama y cuelga" (cmr-be PR #995) — this many quick hang-ups in a row from the same number flags
   *  the repeat pattern, 2..20, default 2. */
  repeatHangupMin: number;
  /** Which extensions are queues, not people (cmr-be PR #996) — a call that only reached one of these
   *  counts as missed. Keyed by pbx, e.g. `{ "3cx": ["815"] }`; PATCH replaces the whole map. */
  queueExtensions: Record<string, string[]>;
  /** Marypili's daily call-report email (cmr-be #986) — off by default. */
  /** "Interesado que no agendó" (cmr-be PR #1022): the mark and the priority in missed-assigned. */
  interestedLead: InterestedLeadSettings;
  /** cmr-be PR #1043: the automatic quality check of the assistant's calls. */
  callQuality: CallQualitySettings;
  assistantDailyReport: {
    enabled: boolean;
    recipients: string[];
    /** cmr-be #1047: who gets the mail for a «Pide gerencia» request (max 20). */
    managementRecipients: string[];
    sendAt: string; // 'HH:MM'
    quickHangupSeconds: number;
    /** Call evaluation (cmr-be "evaluate each Marypili call", extends #986/#989) — on by default. */
    evaluationEnabled: boolean;
    /** "Pautas para evaluar a Marypili": what we treat vs. don't, insurance-plan policy, etc. ≤4000 chars. */
    evaluationGuidelines: string;
    /** Which product types count as "what we offer" besides services — fixed BE enum, default servicio+compuesto. */
    catalogProductTypes: CatalogProductType[];
    /** cmr-be PR #1043: what the report's mail carries, and where each thing is found in the program. */
    sections: Record<ReportSectionKey, boolean>;
    locationSmsTools: string[];
    priorityListMax: number;
    transcriptExcerptLines: number;
    smsConversationsMax: number;
    appBaseUrl: string;
    callLinkTemplate: string;
    screenPaths: Record<ReportScreenKey, string>;
  };
};

/** Fixed BE enum (handoff-informe-marypili-evaluacion.md) — no FE catalogue for this exists elsewhere. */
export type CatalogProductType = "servicio" | "compuesto" | "unico" | "base";
export const CATALOG_PRODUCT_TYPES: readonly CatalogProductType[] = ["servicio", "compuesto", "unico", "base"];

export type CallcenterSettingsPayload = Partial<
  Pick<
    CallcenterSettings,
    | "timeZone"
    | "hours"
    | "lagAlertMinutes"
    | "minCallsForRate"
    | "alertCenterId"
    | "bookingWindowMinutes"
    | "quickHangupSeconds"
    | "repeatHangupMin"
    | "queueExtensions"
    | "assistantDailyReport"
    | "interestedLead"
    | "callQuality"
  >
>;

export function getCallcenterSettings(): Promise<CallcenterSettings> {
  return apiFetch<CallcenterSettings>(`/callcenter/settings`);
}
export function updateCallcenterSettings(payload: CallcenterSettingsPayload): Promise<CallcenterSettings> {
  return apiFetch<CallcenterSettings>(`/callcenter/settings`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// --- Phase 3 (cmr-be #728, handoff-callcenter-devolver-y-grabaciones): callback + recordings. The
// Bayamón agent runs these; until it's installed on ServerPHP (needs the owner's password), every
// command stays "pending" — the screen must say so plainly, not spin forever silently.

export type CallcenterCommandStatus = "pending" | "done" | "failed";

export type CallcenterCommand = {
  id: string;
  status: CallcenterCommandStatus;
  error?: string | null;
};

export type CallbackResult = CallcenterCommand & {
  number: string;
  extension: string;
};

/** `extension` omitted = the call's own extension (the BE's own default). */
export function postCallcenterCallback(callId: string, extension?: string, centroId?: string | null): Promise<CallbackResult> {
  return apiFetch<CallbackResult>(
    `/callcenter/calls/${encodeURIComponent(callId)}/callback`,
    { method: "POST", body: JSON.stringify(extension ? { extension } : {}) },
    centroId,
  );
}

export function getCallcenterCommand(id: string, centroId?: string | null): Promise<CallcenterCommand> {
  return apiFetch<CallcenterCommand>(`/callcenter/commands/${encodeURIComponent(id)}`, {}, centroId);
}

export type RecordingResult = { status: "ready"; url: string } | { status: "pending" | "taken"; commandId: string };

export function postCallcenterRecording(callId: string, centroId?: string | null): Promise<RecordingResult> {
  return apiFetch<RecordingResult>(`/callcenter/calls/${encodeURIComponent(callId)}/recording`, { method: "POST" }, centroId);
}

// cmr-be #896, handoff-callcenter-marypili-escuchar-y-leer.md: a Marypili (IA) call reads its
// transcript straight from VAPI at fetch time (the BE stores neither audio nor text for her calls),
// so this is fetched on demand when the transcript Sheet opens, not pre-loaded with the call list.
export type CallTranscriptMessage = {
  role: "assistant" | "caller" | "tool";
  name?: string;
  text: string;
  at: string | null;
  secondsFromStart: number | null;
};

export type CallTranscript = { source: "vapi"; messages: CallTranscriptMessage[] } | { source: "stored"; text: string };

export function getCallcenterTranscript(callId: string, centroId?: string | null): Promise<CallTranscript> {
  return apiFetch<CallTranscript>(`/callcenter/calls/${encodeURIComponent(callId)}/transcript`, {}, centroId);
}

// cmr-be #898, handoff-callcenter-por-recuperar.md: yesterday's missed calls, one row per NUMBER
// (not per call — `attempts` folds repeat tries), so staff can work the morning callback list without
// two people dialing the same patient at once.
export type MissedRecoveryStatus = "pending" | "got_through" | "called_back";

export type MissedRecoveryContact = {
  at: string;
  kind: "inbound" | "outbound" | "callback";
  staffId: string | null;
  staffName: string | null;
  extension: string | null;
};

export type MissedRecoveryAttempt = {
  at: string;
  staffId: string | null;
  staffName: string | null;
  extension: string | null;
};

export type MissedRecoveryItem = {
  number: string;
  attempts: number;
  firstAt: string;
  lastAt: string;
  line: string;
  labelKey: string | null;
  pbx: string;
  callId: string;
  callbackCallId: string | null;
  patientId: string | null;
  patientName: string | null;
  patientRecord: string | null;
  status: MissedRecoveryStatus;
  contact: MissedRecoveryContact | null;
  lastAttempt: MissedRecoveryAttempt | null;
  /** "Colgó enseguida" (cmr-be PR #995) — how many of this number's attempts were quick hang-ups. */
  quickHangups: number;
  hangupPattern: HangupPattern | null;
};

export type MissedRecoveryReport = {
  window: CallWindow;
  status: "pending" | "all";
  total: number;
  pending: number;
  resolved: number;
  withoutNumber: number;
  /** cmr-be PR #995 — counts for the two summary chips, same `items` list underneath. */
  quickHangupNumbers: number;
  repeatHangupNumbers: number;
  items: MissedRecoveryItem[];
};

export function getMissedRecovery(
  from?: string,
  to?: string,
  status?: "pending" | "all",
  centroId?: string | null,
): Promise<MissedRecoveryReport> {
  const sp = new URLSearchParams();
  if (from) sp.set("from", from);
  if (to) sp.set("to", to);
  if (status) sp.set("status", status);
  const qs = sp.toString();
  return apiFetch<MissedRecoveryReport>(`/callcenter/missed-recovery${qs ? `?${qs}` : ""}`, {}, centroId);
}

