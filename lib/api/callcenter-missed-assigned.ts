// Split out of lib/api/callcenter.ts (which was about to cross the 600-line ceiling): everything
// behind "Perdidas asignadas" — cmr-be #900 (handoff-callcenter-perdidas-asignadas.md), #902
// (handoff-callcenter-perdidas-bitacora.md, the event timeline + manager funnel). Same hand-typed,
// ahead-of-`gen:api` status as the rest of lib/api/callcenter.ts.

import { apiFetch } from "./client";
import type { HangupPattern } from "@/lib/comunicaciones/callcenter-dashboard";

// cmr-be #900, handoff-callcenter-perdidas-asignadas.md: a superset of "Por recuperar" (#898) — every
// missed/not-booked number is ASSIGNED to one operator, so two people never work the same lead. The
// handoff's own row sketch omits "Por recuperar"'s `line`/`callId` fields (this screen never plays a
// call or shows a journey, only the line's label/pbx and who to call back), so this type models the
// handoff literally rather than inheriting from `MissedRecoveryItem`.
export type MissedAssignedSource = "missed" | "assistant_not_booked";
// cmr-be #979, handoff-perdidas-no-interesado.md: "not_interested" is a do-not-call number that
// resurfaced in the window — no operator assigned, never counted as pending, shown only under "Todas".
export type MissedAssignedStatus =
  | "pending"
  | "got_through"
  | "called_back"
  | "booked"
  | "done"
  | "contacted"
  | "not_interested";

export type MissedAssignedContact = {
  at: string;
  // cmr-be #917: "outbound_call" = an outgoing call (any pbx) marked the number done by itself, not by
  // anyone's click — `callId` names it. Never used for "Contactado" (only for "done").
  kind: "inbound" | "outbound" | "callback" | "assistant" | "booking" | "manual" | "contacted" | "outbound_call";
  staffId: string | null;
  staffName: string | null;
  extension: string | null;
  callId?: string | null;
};

export type MissedAssignedAssigneeReason = "portfolio_owner" | "equal_split" | "reassigned" | "stale_reassigned";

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
  /** "Colgó enseguida" (cmr-be PR #995) — how many of this number's attempts were quick hang-ups. */
  quickHangups: number;
  hangupPattern: HangupPattern | null;
  /** cmr-be PR #1022: the assistant took the call, nobody booked, and the caller showed real interest. */
  interestedLead: MissedAssignedInterestedLead | null;
};

export type MissedAssignedInterestedLead = {
  labelKey: "callcenter.missed.interested_lead";
  explanation: string | null;
  topics: string[];
  outcome: string;
  callId: string;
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

// cmr-be #979, handoff-perdidas-no-interesado.md §1: valid on a pending row AND on one already closed
// by the operator's own outbound call (done/called_back/got_through) — Maritza's exact case. Closes
// the row like "Trabajado" and puts the number on the do-not-call list.
export type DoNotCallEntry = {
  id: string;
  number: string;
  note: string | null;
  markedAt: string;
  markedBy: string | null;
  markedByName: string | null;
  assignmentId: string | null;
  /** `null` = never (doNotCallDays was 0 when it was marked). */
  expiresAt: string | null;
  active: boolean;
  removedAt: string | null;
  removedBy: string | null;
  removedByName: string | null;
};

export type PostMissedAssignmentNotInterestedResult = { assignment: unknown; doNotCall: DoNotCallEntry };

export function postMissedAssignmentNotInterested(
  assignmentId: string,
  note?: string,
  centroId?: string | null,
): Promise<PostMissedAssignmentNotInterestedResult> {
  return apiFetch<PostMissedAssignmentNotInterestedResult>(
    `/callcenter/missed-assignments/${encodeURIComponent(assignmentId)}/not-interested`,
    { method: "POST", body: JSON.stringify(note ? { note } : {}) },
    centroId,
  );
}

// cmr-be #979 §3: manager-only (`callcenter.missed.assign`) — an operator gets 403.
export type DoNotCallList = { doNotCallDays: number; total: number; items: DoNotCallEntry[] };

export function getDoNotCall(includeRemoved?: boolean, centroId?: string | null): Promise<DoNotCallList> {
  const sp = new URLSearchParams();
  if (includeRemoved) sp.set("includeRemoved", "true");
  const qs = sp.toString();
  return apiFetch<DoNotCallList>(`/callcenter/do-not-call${qs ? `?${qs}` : ""}`, {}, centroId);
}

export function postDoNotCallRemove(id: string, centroId?: string | null): Promise<void> {
  return apiFetch<void>(`/callcenter/do-not-call/${encodeURIComponent(id)}/remove`, { method: "POST" }, centroId);
}

// cmr-be #902, handoff-callcenter-perdidas-bitacora.md: the event timeline behind each assigned
// number — it fills itself every 5 minutes from real data, never depending on anyone clicking.
export type MissedAssignmentEventKind =
  | "assigned"
  | "reassigned"
  | "called_back"
  | "called_in"
  | "contacted"
  | "done"
  | "undone"
  | "registered"
  | "booked"
  | "portfolio_claimed";

export type MissedAssignmentCallOutcome = "answered" | "not_answered";
export type MissedAssignmentBookedBy = "operator" | "assistant" | "front_desk" | "other";

export type MissedAssignmentEvent = {
  id: string;
  kind: MissedAssignmentEventKind;
  occurredAt: string;
  staffId: string | null;
  staffName: string | null;
  fromStaffId: string | null;
  fromStaffName: string | null;
  byStaffId: string | null;
  byStaffName: string | null;
  /** `MissedAssignmentCallOutcome` on called_back/called_in, `MissedAssignedAssigneeReason` on
   *  assigned, `MissedAssignmentBookedBy` on booked, or the undone kind's own outcome on undone —
   *  the BE's one shared field, left as `string | null` rather than a false-precision union. */
  outcome: string | null;
  channel: string | null;
  pbx: string | null;
  extension: string | null;
  patientId: string | null;
  appointmentId: string | null;
  callId: string | null;
  note: string | null;
  sourceRef: string | null;
  undoesSourceRef: string | null;
};

export type MissedAssignmentEvents = { number: string; events: MissedAssignmentEvent[] };

/** Fetched only when a row's history is opened (handoff, explicit — "no por adelantado ni con
 *  sondeo"), never pre-loaded or polled. Needs one of `assignmentId`/`number`; the BE 400s with
 *  neither. */
export function getMissedAssignmentEvents(
  params: { assignmentId?: string; number?: string },
  centroId?: string | null,
): Promise<MissedAssignmentEvents> {
  const sp = new URLSearchParams();
  if (params.assignmentId) sp.set("assignmentId", params.assignmentId);
  if (params.number) sp.set("number", params.number);
  return apiFetch<MissedAssignmentEvents>(`/callcenter/missed-assignments/events?${sp.toString()}`, {}, centroId);
}

// The manager-only mini funnel (handoff §2). `total` is the aggregate across the whole range — same
// count fields as a `byDay`/`byOperator` row, minus the row's own `day`/`staffId`/`staffName`.
export type MissedAssignedFunnelCounts = {
  assigned: number;
  called: number;
  answered: number;
  contacted: number;
  registered: number;
  booked: number;
  calledIn: number;
  done: number;
  portfolioClaimed: number;
  bookedBy: Record<MissedAssignmentBookedBy, number>;
  minutesToFirstCall: { median: number | null; average: number | null };
};

export type MissedAssignedFunnelRow = MissedAssignedFunnelCounts & {
  day: string;
  staffId: string | null;
  staffName: string | null;
};

export type MissedAssignedFunnel = {
  from: string;
  to: string;
  basis: "assigned" | "missed";
  zone: string;
  total: MissedAssignedFunnelCounts;
  byDay: MissedAssignedFunnelRow[];
  byOperator: MissedAssignedFunnelRow[];
};

/** `basis: "missed"` reads the day of the ORIGINAL missed call instead of the day it was assigned
 *  (handoff §2, optional — the default is the assignment day). */
export function getMissedAssignedFunnel(
  from: string,
  to: string,
  basis?: "missed",
  centroId?: string | null,
): Promise<MissedAssignedFunnel> {
  const sp = new URLSearchParams({ from, to });
  if (basis) sp.set("basis", basis);
  return apiFetch<MissedAssignedFunnel>(`/callcenter/missed-assignments/funnel?${sp.toString()}`, {}, centroId);
}

// cmr-be #915, handoff-callcenter-perdidas-supervision.md: manager/admin supervision dashboard,
// `callcenter.missed.assign` only — the BE 403s `supervision`/`supervision/rows` for anyone without
// it, this is never called speculatively. Hand-typed ahead of `gen:api` (the BE route is brand new).
export type MissedAssignedSupervisionBasis = "assigned" | "missed";
export type MissedAssignedSupervisionRankMetric =
  | "booked"
  | "bookedRate"
  | "calledBackRate"
  | "answeredRate"
  | "minutesToFirstCall"
  | "registered"
  | "attended"
  | "contacted"
  | "calledBack"
  | "assigned"
  | "untouchedRate";

export type MissedAssignedSupervisionOrigin = "portfolio" | "knownPatient" | "newCaller";

export type MissedAssignedSupervisionRow = {
  assigned: number;
  calledBack: number;
  calledBackByAssignee: number;
  calledBackByOther: number;
  calledBackByUnknown: number;
  answered: number;
  minutesToFirstCall: { median: number | null; average: number | null };
  contacted: number;
  done: number;
  /** Of `done`, how many an outgoing call marked by itself (cmr-be #917 §6). */
  doneAuto: number;
  calledIn: number;
  registered: number;
  booked: number;
  bookedBy: Record<MissedAssignmentBookedBy, number>;
  attended: number;
  upcoming: number;
  notAttended: number;
  worked: number;
  resolvedWithoutCallback: number;
  untouched: number;
  expired: number;
  byOrigin: Record<MissedAssignedSupervisionOrigin, { assigned: number; calledBack: number; registered: number; booked: number; attended: number }>;
  rates: {
    calledBack: number | null;
    answered: number | null;
    contacted: number | null;
    registered: number | null;
    booked: number | null;
    attended: number | null;
    untouched: number | null;
    expired: number | null;
  };
};

export type MissedAssignedSupervisionByOperatorRow = MissedAssignedSupervisionRow & {
  staffId: string;
  staffName: string;
  rank: number;
  /** cmr-be #917 §5: her share of the range's assigned numbers, and her target share (null = not in
   *  the pool, or weight 0 / "Excluida"). */
  shareOfAssigned: number | null;
  targetShare: number | null;
};

export type MissedAssignedSupervisionByDayRow = MissedAssignedSupervisionRow & { day: string };

export type MissedAssignedSupervisionCenterRow = {
  /** `null` = the number never got an appointment: "Sin cita" — the BE always places this row last. */
  centerId: string | null;
  centerName: string | null;
  numbers: number;
  appointments: number;
  attended: number;
  upcoming: number;
  notAttended: number;
  newCallers: number;
  shareOfAssigned: number | null;
};

export type MissedAssignedSupervisionByOperatorCenterRow = MissedAssignedSupervisionCenterRow & {
  staffId: string;
  staffName: string;
};

export type MissedAssignedSupervision = {
  from: string;
  to: string;
  basis: MissedAssignedSupervisionBasis;
  zone: string;
  lookbackDays: number;
  windowStart: string;
  staffIds: string[];
  bookedCenterIds: string[];
  ranking: { order: MissedAssignedSupervisionRankMetric[]; source: "request" | "settings" };
  total: MissedAssignedSupervisionRow;
  byOperator: MissedAssignedSupervisionByOperatorRow[];
  byDay: MissedAssignedSupervisionByDayRow[];
  byBookedCenter: MissedAssignedSupervisionCenterRow[];
  byOperatorCenter: MissedAssignedSupervisionByOperatorCenterRow[];
};

export type MissedAssignedSupervisionParams = {
  from?: string;
  to?: string;
  basis?: MissedAssignedSupervisionBasis;
  staffIds?: string[];
  bookedCenterIds?: string[];
  rankBy?: MissedAssignedSupervisionRankMetric[];
};

function supervisionQuery(params: MissedAssignedSupervisionParams): URLSearchParams {
  const sp = new URLSearchParams();
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  if (params.basis) sp.set("basis", params.basis);
  if (params.staffIds?.length) sp.set("staffIds", params.staffIds.join(","));
  if (params.bookedCenterIds?.length) sp.set("bookedCenterIds", params.bookedCenterIds.join(","));
  if (params.rankBy?.length) sp.set("rankBy", params.rankBy.join(","));
  return sp;
}

export function getMissedAssignedSupervision(
  params: MissedAssignedSupervisionParams,
  centroId?: string | null,
): Promise<MissedAssignedSupervision> {
  const sp = supervisionQuery(params);
  const qs = sp.toString();
  return apiFetch<MissedAssignedSupervision>(`/callcenter/missed-assignments/supervision${qs ? `?${qs}` : ""}`, {}, centroId);
}

export type MissedAssignedSupervisionRowStatus = "worked" | "resolved_without_callback" | "untouched" | "expired";
export type MissedAssignedSupervisionRowOrigin = "portfolio" | "known_patient" | "new_caller";
export type MissedAssignedSupervisionCalledBackBy = "assignee" | "other" | "unknown" | null;
export type MissedAssignedSupervisionAppointmentOutcome = "attended" | "upcoming" | "not_attended" | null;

export type MissedAssignedSupervisionBooking = {
  appointmentId: string;
  centerId: string;
  centerName: string;
  status: string;
  date: string;
  by: string;
  outcome: string | null;
};

export type MissedAssignedSupervisionRowItem = {
  assignmentId: string;
  number: string;
  day: string;
  rangeDay: string;
  assignedAt: string;
  staffId: string | null;
  staffName: string | null;
  operatorRank: number | null;
  /** cmr-be #917 §5: her share/target at the same range, repeated on every one of her rows. */
  operatorShareOfAssigned: number | null;
  operatorTargetShare: number | null;
  origin: MissedAssignedSupervisionRowOrigin;
  patientId: string | null;
  patientName: string | null;
  status: MissedAssignedSupervisionRowStatus;
  callbacks: number;
  firstCallbackAt: string | null;
  firstCallbackStaffName: string | null;
  minutesToFirstCall: number | null;
  calledBackBy: MissedAssignedSupervisionCalledBackBy;
  answered: boolean;
  contacted: boolean;
  done: boolean;
  /** Marked done by itself, by an outgoing call to the number (cmr-be #917 §6). */
  autoDone: boolean;
  calledIn: boolean;
  registered: boolean;
  booked: boolean;
  bookedBy: MissedAssignmentBookedBy[];
  appointmentOutcome: MissedAssignedSupervisionAppointmentOutcome;
  bookings: MissedAssignedSupervisionBooking[];
};

export type MissedAssignedSupervisionRows = {
  from: string;
  to: string;
  basis: MissedAssignedSupervisionBasis;
  zone: string;
  ranking: { order: MissedAssignedSupervisionRankMetric[]; source: "request" | "settings" };
  total: MissedAssignedSupervisionRow;
  items: MissedAssignedSupervisionRowItem[];
};

export type MissedAssignedSupervisionRowsParams = MissedAssignedSupervisionParams & {
  status?: MissedAssignedSupervisionRowStatus;
};

export function getMissedAssignedSupervisionRows(
  params: MissedAssignedSupervisionRowsParams,
  centroId?: string | null,
): Promise<MissedAssignedSupervisionRows> {
  const sp = supervisionQuery(params);
  if (params.status) sp.set("status", params.status);
  const qs = sp.toString();
  return apiFetch<MissedAssignedSupervisionRows>(`/callcenter/missed-assignments/supervision/rows${qs ? `?${qs}` : ""}`, {}, centroId);
}
