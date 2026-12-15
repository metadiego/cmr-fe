// Split out of lib/api/callcenter.ts (which was about to cross the 600-line ceiling): everything
// behind "Perdidas asignadas" — cmr-be #900 (handoff-callcenter-perdidas-asignadas.md), #902
// (handoff-callcenter-perdidas-bitacora.md, the event timeline + manager funnel). Same hand-typed,
// ahead-of-`gen:api` status as the rest of lib/api/callcenter.ts.

import { apiFetch } from "./client";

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
