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

export type CallDirection = "entrante" | "saliente" | "interna" | "facebook" | "marypili";
export type CallStatus = "desconocido" | "perdida" | "fallida" | "contestada" | "ocupada";
export type CallTab = "answered" | "missed" | "all";

// Marypili (IA) call outcome (cmr-be #892, handoff-callcenter-marypili-y-capturas.md §1). `null` on
// a switchboard call (only Marypili's own calls carry one).
export type CallOutcome = "booked" | "rescheduled" | "cancelled" | "confirmed" | "transferred" | "ended";

// The date window the BE actually resolved, same shape under `meta.window` (ApiMeta) for /calls and
// top-level here for /statistics and /missed-report (cmr-be #891).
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

export type CallBreakdown = {
  total: number;
  answered: number;
  missed: number;
  /** Percentage with one decimal (e.g. 82.2); `null` below `minCallsForRate` calls (cmr-be #891) —
   *  never render 0%/100% off too few calls, render "—" instead (see callcenter-rate.ts). */
  answerRate: number | null;
  avgTalkSeconds: number;
  firstCallAt: string | null;
  lastCallAt: string | null;
};

// Who (or what) handled a journey's customer-facing leg (cmr-be #897). A switchboard-only call is
// "human"; one Marypili never transferred is "assistant"; one she handed off is
// "assistant_then_human"; one nobody ever picked up is "nobody" (never counted as a Marypili miss).
export type CallHandledBy = "assistant" | "assistant_then_human" | "human" | "nobody";

// Stats for one LINE (the number a customer actually dialed), cmr-be #897 §1 — the screen's new
// primary axis, central (`pbx`) now secondary. Includes the synthetic "unknown"/"internal" lines.
export type CallLineStats = CallBreakdown & {
  line: string;
  labelKey: string | null;
  channel: string | null;
  pbx: string | null;
  handledBy: Record<CallHandledBy, number>;
};

export type CallHandlerStats = CallBreakdown & { handledBy: CallHandledBy };

// One call counted once even when it crosses line → Marypili → person (cmr-be #897 §1): `totals`
// here is CUSTOMER calls only — `outbound`/`internal` are separate cubes, never folded back in.
export type CallJourneyStats = {
  totals: CallBreakdown;
  byLine: CallLineStats[];
  byHandler: CallHandlerStats[];
  byChannel: (CallBreakdown & { channel: string })[];
  byHour: (CallBreakdown & { hour: number })[];
  outbound: CallBreakdown;
  internal: CallBreakdown;
};

export type CallStatistics = {
  window: CallWindow;
  /** The minimum calls a block needs before `answerRate` stops being `null` (cmr-be #891 setting). */
  minCallsForRate: number;
  totals: CallBreakdown;
  byDirection: (CallBreakdown & { direction: CallDirection })[];
  byChannel: (CallBreakdown & { channel: string })[];
  byOperator: (CallBreakdown & { extension: string; staffId: string | null; staffName: string | null })[];
  byHour: (CallBreakdown & { hour: number })[];
  /** Marypili's own outcomes (cmr-be #892 §2). */
  byOutcome: { outcome: CallOutcome; total: number }[];
  /** By LINE and by journey (cmr-be #897 §1): additive during the migration — the fields above stay
   *  until the screen reads this and the BE is told to retire them (see the FE handoff). */
  journeys?: CallJourneyStats;
};

export function getCallStatistics(
  from: string,
  to: string,
  pbx?: string,
  centroId?: string | null,
  line?: string,
  handledBy?: string,
): Promise<CallStatistics> {
  const sp = new URLSearchParams({ from, to });
  if (pbx) sp.set("pbx", pbx);
  if (line) sp.set("line", line);
  if (handledBy) sp.set("handledBy", handledBy);
  return apiFetch<CallStatistics>(`/callcenter/statistics?${sp.toString()}`, {}, centroId);
}

export type MissedReport = {
  window: CallWindow;
  total: number;
  byHour: { hour: number; missed: number }[];
  byExtension: { extension: string; staffId: string | null; staffName: string | null; missed: number }[];
  peakHour: { hour: number; missed: number } | null;
  topExtension: { extension: string; staffId: string | null; staffName: string | null; missed: number } | null;
};

export function getMissedReport(
  from: string,
  to: string,
  direction?: CallDirection,
  pbx?: string,
  centroId?: string | null,
): Promise<MissedReport> {
  const sp = new URLSearchParams({ from, to });
  if (direction) sp.set("direction", direction);
  if (pbx) sp.set("pbx", pbx);
  return apiFetch<MissedReport>(`/callcenter/missed-report?${sp.toString()}`, {}, centroId);
}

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
  /** The number the customer actually dialed (cmr-be #897 §2) — the screen's new primary axis. */
  lineNumber: string;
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
  clinicName?: string | null;
  // Marypili (IA), cmr-be #892 §1: null on a switchboard call, set only on her own calls.
  outcome: CallOutcome | null;
  summary: string | null;
  appointmentId: string | null;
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

export function listCalls(params: ListCallsParams, centroId?: string | null): Promise<Paginated<Call>> {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") sp.set(k, String(v));
  return apiFetchPaged<Call>(`/callcenter/calls?${sp.toString()}`, {}, centroId);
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
  clinicId: string | null;
  clinicName?: string | null;
};

export function getLiveCalls(centroId?: string | null): Promise<LiveCall[]> {
  return apiFetch<LiveCall[]>(`/callcenter/live-at`, {}, centroId);
}

export type PushHealth = {
  pbx: string;
  clinicId: string | null;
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

// --- Configuration (callcenter.admin), handoff §7 — PER CENTER, unlike the dashboard reads above:
// an exception to "un solo call center" because lines and hours are configured per clinic.

export type CallcenterChannel = {
  id: string;
  number: string;
  channel: string;
  labelKey: string | null;
  active: boolean;
  clinicName?: string | null;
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

export function listCallcenterChannels(centroId?: string | null): Promise<CallcenterChannel[]> {
  return apiFetch<CallcenterChannel[]>(`/callcenter/channels`, {}, centroId);
}
export function createCallcenterChannel(payload: CallcenterChannelPayload, centroId?: string | null): Promise<CallcenterChannel> {
  return apiFetch<CallcenterChannel>(`/callcenter/channels`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}
export function updateCallcenterChannel(
  id: string,
  payload: Partial<CallcenterChannelPayload>,
  centroId?: string | null,
): Promise<CallcenterChannel> {
  return apiFetch<CallcenterChannel>(`/callcenter/channels/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}
export function deleteCallcenterChannel(id: string, centroId?: string | null): Promise<void> {
  return apiFetch<void>(`/callcenter/channels/${encodeURIComponent(id)}`, { method: "DELETE" }, centroId);
}

export type CallcenterSettings = {
  centerId: string;
  timeZone: string;
  hours: { days: number[]; start: string; end: string };
  lagAlertMinutes: number;
  /** Minimum calls a statistics block needs before `answerRate` is a number (cmr-be #891), 1..1000, default 10. */
  minCallsForRate: number;
};

export type CallcenterSettingsPayload = Partial<Pick<CallcenterSettings, "timeZone" | "hours" | "lagAlertMinutes" | "minCallsForRate">>;

export function getCallcenterSettings(centerId: string): Promise<CallcenterSettings> {
  return apiFetch<CallcenterSettings>(`/callcenter/settings?centerId=${encodeURIComponent(centerId)}`);
}
export function updateCallcenterSettings(centerId: string, payload: CallcenterSettingsPayload): Promise<CallcenterSettings> {
  return apiFetch<CallcenterSettings>(`/callcenter/settings?centerId=${encodeURIComponent(centerId)}`, {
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
};

export type MissedRecoveryReport = {
  window: CallWindow;
  status: "pending" | "all";
  total: number;
  pending: number;
  resolved: number;
  withoutNumber: number;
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

// cmr-be #900, handoff-callcenter-perdidas-asignadas.md: a superset of "Por recuperar" (#898) — every
// missed/not-booked number is ASSIGNED to one operator, so two people never work the same lead. The
// handoff's own row sketch omits "Por recuperar"'s `line`/`callId` fields (this screen never plays a
// call or shows a journey, only the line's label/pbx and who to call back), so this type models the
// handoff literally rather than inheriting from `MissedRecoveryItem`.
export type MissedAssignedSource = "missed" | "assistant_not_booked";
export type MissedAssignedStatus = "pending" | "got_through" | "called_back" | "booked" | "done" | "contacted";

export type MissedAssignedContact = {
  at: string;
  kind: "inbound" | "outbound" | "callback" | "assistant" | "booking" | "manual" | "contacted";
  staffId: string | null;
  staffName: string | null;
};

export type MissedAssignedAssigneeReason = "portfolio_owner" | "equal_split" | "reassigned";

export type MissedAssignedAssignee = {
  staffId: string;
  staffName: string;
  reason: MissedAssignedAssigneeReason;
  day: string;
};

export type MissedAssignedClaim = { at: string; staffId: string; staffName: string };

export type MissedAssignedItem = {
  number: string;
  attempts: number;
  firstAt: string;
  lastAt: string;
  labelKey: string | null;
  pbx: string;
  callbackCallId: string | null;
  patientId: string | null;
  patientName: string | null;
  patientRecord: string | null;
  source: MissedAssignedSource;
  status: MissedAssignedStatus;
  contact: MissedAssignedContact | null;
  /** Drives the row's actions; `null` means nobody was available to assign it to (rare). */
  assignmentId: string | null;
  assignee: MissedAssignedAssignee | null;
  /** Who marked the number «Contactado» — distinct from `contact`, which is the row's last event of
   *  any kind (including a manual close or a booking). */
  claim: MissedAssignedClaim | null;
  note: string | null;
};

export type MissedAssignedByOperator = {
  staffId: string;
  staffName: string;
  pending: number;
  total: number;
  contacted: number;
  bySource: { missed: number; assistant_not_booked: number };
};

export type MissedAssignedSummary = {
  from: string;
  to: string;
  zone: string;
  lookbackDays: number;
  /** An operator's own pending count; a manager's is the whole team's (handoff: "operadora: las
   *  suyas; gerente: todas"). */
  pending: number;
  bySource: { missed: number; assistant_not_booked: number };
  unassigned: number;
  /** The bubble's own number — 0 for a manager who isn't also an operator (see `missedAssignedBadgeCount`). */
  mine: number;
  byOperator: MissedAssignedByOperator[];
};

export function getMissedAssignedSummary(centroId?: string | null): Promise<MissedAssignedSummary> {
  return apiFetch<MissedAssignedSummary>(`/callcenter/missed-assigned/summary`, {}, centroId);
}

export type MissedAssignedList = { items: MissedAssignedItem[] };

export function getMissedAssigned(
  params: { status?: "pending" | "all"; assignee?: string; from?: string; to?: string },
  centroId?: string | null,
): Promise<MissedAssignedList> {
  const sp = new URLSearchParams();
  if (params.status) sp.set("status", params.status);
  if (params.assignee) sp.set("assignee", params.assignee);
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  const qs = sp.toString();
  return apiFetch<MissedAssignedList>(`/callcenter/missed-assigned${qs ? `?${qs}` : ""}`, {}, centroId);
}

export function postMissedAssignmentContacted(assignmentId: string, note?: string, centroId?: string | null): Promise<void> {
  return apiFetch<void>(
    `/callcenter/missed-assignments/${encodeURIComponent(assignmentId)}/contacted`,
    { method: "POST", body: JSON.stringify(note ? { note } : {}) },
    centroId,
  );
}

export function postMissedAssignmentDone(assignmentId: string, note?: string, centroId?: string | null): Promise<void> {
  return apiFetch<void>(
    `/callcenter/missed-assignments/${encodeURIComponent(assignmentId)}/done`,
    { method: "POST", body: JSON.stringify(note ? { note } : {}) },
    centroId,
  );
}

export function putMissedAssignment(assignmentId: string, staffId: string, centroId?: string | null): Promise<void> {
  return apiFetch<void>(
    `/callcenter/missed-assignments/${encodeURIComponent(assignmentId)}`,
    { method: "PUT", body: JSON.stringify({ staffId }) },
    centroId,
  );
}
