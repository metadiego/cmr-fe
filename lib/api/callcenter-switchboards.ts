// "Desvío de la central" (cmr-be PR #981, handoff-control-desvio-central.md). Hand-typed ahead of
// `gen:api` (this sandbox could not regenerate lib/api/schema.d.ts against a Node new enough to run
// the englishify post-step — see the commit this file ships in). The switchboard itself is never
// touched directly: every write queues a `pending` change for an on-prem agent to apply and report
// back, normally within 10-20s.

import { apiFetch } from "./client";

export type SwitchboardLine = {
  id: string;
  pbx: string;
  number: string;
  // A UCM route id; on a 3CX central this is the QUEUE id instead (cmr-be PR #1005, e.g. "48") — same
  // field, different meaning, never a different name (the BE's own choice, not this app's).
  inboundRoute: string;
  active: boolean;
};

export type SwitchboardRingGroupConfig = {
  ringGroup: string;
  name?: string;
  seconds?: number;
  destinationType?: string;
  destination?: string;
};

// The PBX report for a line can arrive error-only (`{ lineId, number, inboundRoute, error }`, no
// forward/ringGroup/name/permission at all) when the central couldn't be read for that line —
// everything past `error` is therefore optional, never assume it's there (28-dic-2026 crash fix).
export type SwitchboardLineState = {
  lineId: string;
  number: string;
  inboundRoute: string;
  name?: string;
  ringGroup?: string;
  permission?: string;
  forward?: { enabled: boolean; destination: string; timetype: string };
  error?: string;
};

// Same error-only shape as SwitchboardLineState above: `{ ringGroup, error }` alone is valid.
export type SwitchboardRingGroupState = {
  ringGroup: string;
  name?: string;
  seconds?: number;
  destinationType?: string;
  destination?: string;
  error?: string;
};

export type SwitchboardOfficeTime = {
  index: number;
  weekDays: string[];
  start: string;
  end: string;
};

export type SwitchboardHoliday = {
  index: number;
  name: string;
  month: number;
  day: number;
  year?: number | null;
};

// What the PBX actually reports right now — not what was last requested.
export type SwitchboardState = {
  writesEnabled: boolean;
  agentVersion: string | null;
  readAt: string | null;
  lines: SwitchboardLineState[];
  ringGroups: SwitchboardRingGroupState[];
  officeTimes: SwitchboardOfficeTime[];
  holidays: SwitchboardHoliday[];
};

// cmr-be PR #1005 (handoff-switchboard-3cx.md): `agent` = the on-prem UCM, an office agent applies
// every change and reports back 10-20s later. `threecx` = the cloud 3CX, the API applies the change
// and reports the result in the SAME response — no `pending`/`taken` wait, ever. Its `state` shape is
// its own (lines carry a queue, not a ring group), never `SwitchboardState` above.
export type SwitchboardDriver = "agent" | "threecx";

export type SwitchboardThreeCxForward = { enabled: boolean; to: string; destination: string; number: string };

export type SwitchboardThreeCxLineState = {
  lineId: string;
  number: string;
  queueId: string;
  queueNumber: string;
  name: string;
  forward: SwitchboardThreeCxForward;
  ringSeconds: number;
  maxWaitSeconds: number;
  pollingStrategy: string;
};

export type SwitchboardThreeCxState = {
  readAt: string | null;
  lines: SwitchboardThreeCxLineState[];
};

type SwitchboardCommon = {
  pbx: string;
  forwardDestination: string;
  // Where the queue goes with the forward switched off; only a 3CX central has one (cmr-be PR #1005).
  forwardOffDestination: string | null;
  ringGroups: SwitchboardRingGroupConfig[];
  stateReportedAt: string | null;
  lines: SwitchboardLine[];
  // cmr-be PR #988: which center's agenda holidays this switchboard syncs from; null = not linked yet.
  holidayCenterId: string | null;
};

export type AgentSwitchboard = SwitchboardCommon & {
  driver: "agent";
  // null when the central hasn't reported at all yet (28-dic-2026 crash fix) — never assume it's there.
  state: SwitchboardState | null;
};

export type ThreeCxSwitchboard = SwitchboardCommon & {
  driver: "threecx";
  state: SwitchboardThreeCxState | null;
};

// Discriminated on `driver` on purpose: a UCM board's `state` has ring groups/office hours/holidays,
// a 3CX board's doesn't and never will — narrowing on `driver` is what forces every screen to branch
// instead of accidentally reading an agent-only field off a 3CX board (or vice-versa).
export type Switchboard = AgentSwitchboard | ThreeCxSwitchboard;

export function listSwitchboards(): Promise<Switchboard[]> {
  return apiFetch<Switchboard[]>("/callcenter/switchboards");
}

// 3CX only: re-reads the cloud PBX right now instead of waiting for the backend's own poll, and
// returns the switchboard with that fresh `state`. A 503 `callcenter.switchboard.threecx_not_configured`
// means the server has no 3CX credentials at all — not a transient failure, shown as a fixed notice.
export function refreshSwitchboardState(pbx: string): Promise<Switchboard> {
  return apiFetch<Switchboard>(`/callcenter/switchboards/${encodeURIComponent(pbx)}/state/refresh`, { method: "POST" });
}

export type SwitchboardChangeKind =
  | "line_forward"
  | "line_ring_group"
  | "ring_group_seconds"
  | "line_ring_seconds"
  | "office_hours"
  | "holiday_add"
  | "holiday_remove";

export type SwitchboardChangeStatus = "pending" | "taken" | "done" | "failed";

export type SwitchboardChange = {
  id: string;
  kind: SwitchboardChangeKind;
  params: Record<string, unknown>;
  status: SwitchboardChangeStatus;
  before: unknown;
  after: unknown;
  error: string | null;
  requestedBy: string | null;
  requestedByName: string | null;
  undoOf: string | null;
  createdAt: string;
  takenAt: string | null;
  finishedAt: string | null;
};

export function getSwitchboardChanges(pbx: string): Promise<SwitchboardChange[]> {
  return apiFetch<SwitchboardChange[]>(`/callcenter/switchboards/${encodeURIComponent(pbx)}/changes`);
}

export type LineForwardParams = { lineId: string; enabled: boolean };
export type LineRingGroupParams = { lineId: string; ringGroup: string };
export type RingGroupSecondsParams = { ringGroup: string; seconds: number };
// 3CX only (cmr-be PR #1005): the line's own ring time before the queue forwards, no ring group involved.
export type LineRingSecondsParams = { lineId: string; seconds: number };
export type OfficeHoursParams = { index: number; weekDays: string[]; start: string; end: string };
export type HolidayAddParams = { name: string; month: number; day: number; year?: number };
export type HolidayRemoveParams = { index: number };

// Turning a forward OFF answers 428 ACTION_REQUIRES_CONFIRMATION — handled transparently by apiFetch
// itself (lib/api/client.ts, confirm-action.ts) and the app-wide ConfirmActionHost; callers don't need
// to do anything beyond calling this through the normal apiFetch path, which they already do.
export function postSwitchboardChange(
  pbx: string,
  kind: "line_forward",
  params: LineForwardParams,
): Promise<SwitchboardChange>;
export function postSwitchboardChange(
  pbx: string,
  kind: "line_ring_group",
  params: LineRingGroupParams,
): Promise<SwitchboardChange>;
export function postSwitchboardChange(
  pbx: string,
  kind: "ring_group_seconds",
  params: RingGroupSecondsParams,
): Promise<SwitchboardChange>;
export function postSwitchboardChange(
  pbx: string,
  kind: "line_ring_seconds",
  params: LineRingSecondsParams,
): Promise<SwitchboardChange>;
export function postSwitchboardChange(
  pbx: string,
  kind: "office_hours",
  params: OfficeHoursParams,
): Promise<SwitchboardChange>;
export function postSwitchboardChange(
  pbx: string,
  kind: "holiday_add",
  params: HolidayAddParams,
): Promise<SwitchboardChange>;
export function postSwitchboardChange(
  pbx: string,
  kind: "holiday_remove",
  params: HolidayRemoveParams,
): Promise<SwitchboardChange>;
export function postSwitchboardChange(
  pbx: string,
  kind: SwitchboardChangeKind,
  params: Record<string, unknown>,
): Promise<SwitchboardChange> {
  return apiFetch<SwitchboardChange>(`/callcenter/switchboards/${encodeURIComponent(pbx)}/changes`, {
    method: "POST",
    body: JSON.stringify({ kind, params }),
  });
}

export function undoSwitchboardChange(id: string): Promise<SwitchboardChange> {
  return apiFetch<SwitchboardChange>(`/callcenter/switchboards/changes/${encodeURIComponent(id)}/undo`, {
    method: "POST",
  });
}

// Settings/CRUD ("Ajustes" tab) — a switchboard and its lines, not the PBX's live state.
export function createSwitchboard(payload: {
  pbx: string;
  forwardDestination: string;
  ringGroups: SwitchboardRingGroupConfig[];
  // Only settable at creation (cmr-be PR #1005): the BE rejects a later change, so this app never
  // offers one once the board exists — see `SwitchboardFormSheet`.
  driver?: SwitchboardDriver;
  forwardOffDestination?: string;
}): Promise<Switchboard> {
  return apiFetch<Switchboard>("/callcenter/switchboards", { method: "POST", body: JSON.stringify(payload) });
}

export function updateSwitchboard(
  pbx: string,
  payload: Partial<{
    forwardDestination: string;
    forwardOffDestination: string;
    ringGroups: SwitchboardRingGroupConfig[];
    holidayCenterId: string | null;
  }>,
): Promise<Switchboard> {
  return apiFetch<Switchboard>(`/callcenter/switchboards/${encodeURIComponent(pbx)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// cmr-be PR #988: one holiday from the agenda, as the sync endpoint plans/queues it.
export type SwitchboardHolidaySyncItem = {
  kind: "holiday_add" | "holiday_remove";
  params: HolidayAddParams | HolidayRemoveParams;
};

export type SwitchboardHolidaySyncResult = {
  planned: SwitchboardHolidaySyncItem[];
  queued?: SwitchboardChange[];
  skipped?: "no_holiday_center" | "no_state";
};

// `dryRun: true` only computes `planned` (what WOULD change); `dryRun: false` queues it for real and
// returns `queued` instead. Same underlying diff either way — never two separate calculations.
export function syncSwitchboardHolidays(pbx: string, dryRun: boolean): Promise<SwitchboardHolidaySyncResult> {
  return apiFetch<SwitchboardHolidaySyncResult>(
    `/callcenter/switchboards/${encodeURIComponent(pbx)}/holidays/sync`,
    { method: "POST", body: JSON.stringify({ dryRun }) },
  );
}

export function addSwitchboardLine(
  pbx: string,
  payload: { number: string; inboundRoute: string },
): Promise<SwitchboardLine> {
  return apiFetch<SwitchboardLine>(`/callcenter/switchboards/${encodeURIComponent(pbx)}/lines`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSwitchboardLine(
  pbx: string,
  id: string,
  payload: Partial<{ number: string; inboundRoute: string; active: boolean }>,
): Promise<SwitchboardLine> {
  return apiFetch<SwitchboardLine>(`/callcenter/switchboards/${encodeURIComponent(pbx)}/lines/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteSwitchboardLine(pbx: string, id: string): Promise<void> {
  return apiFetch<void>(`/callcenter/switchboards/${encodeURIComponent(pbx)}/lines/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
