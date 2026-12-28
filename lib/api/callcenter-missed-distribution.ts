// cmr-be #917, handoff-perdidas-pesos-y-reasignacion.md: who gets the missed calls and how much (the
// split weights, organization-wide — ONE call center for every center), the numbers nobody touched for
// `staleDays` open days moving once to another operator, and a manager's bulk move of one operator's
// untouched numbers to another. `callcenter.missed.assign` only; split out of
// `callcenter-missed-assigned.ts` (already 417 lines) rather than grown there. Hand-typed ahead of
// `gen:api`, same status as the rest of `lib/api/callcenter*.ts`.

import { apiFetch } from "./client";

export type MissedDistributionOperator = {
  staffId: string;
  staffName: string | null;
  /** Absent in the BE row becomes `defaultWeight` (1) before it reaches here. */
  weight: number;
  /** A stored weight whose operator is no longer an active operator with a login (shown atenuada). */
  eligible: boolean;
  /** De turno hoy. */
  onDuty: boolean;
};

export type MissedDistribution = {
  staleDays: number;
  staleMaxPerPass: number;
  defaultWeight: number;
  // cmr-be #979, handoff-perdidas-no-interesado.md §4: how long a number stays off-limits after a
  // "No interesado" close, in days (0 = forever, the default).
  doNotCallDays: number;
  operators: MissedDistributionOperator[];
};

export function getMissedDistribution(centroId?: string | null): Promise<MissedDistribution> {
  return apiFetch<MissedDistribution>(`/callcenter/missed-assignments/distribution`, {}, centroId);
}

export type MissedDistributionWeightPatch = { staffId: string; weight: number };

/** Only the fields set change; the rest of the organization row keeps its value. */
export type MissedDistributionPatch = {
  weights?: MissedDistributionWeightPatch[];
  staleDays?: number;
  staleMaxPerPass?: number;
  doNotCallDays?: number;
};

export function putMissedDistribution(
  patch: MissedDistributionPatch,
  centroId?: string | null,
): Promise<MissedDistribution> {
  return apiFetch<MissedDistribution>(
    `/callcenter/missed-assignments/distribution`,
    { method: "PUT", body: JSON.stringify(patch) },
    centroId,
  );
}

export type MissedRedistributionMove = {
  assignmentId: string;
  number: string;
  day: string;
  fromStaffId: string;
  fromStaffName: string | null;
  toStaffId: string;
  toStaffName: string | null;
  reason: string;
};

export type MissedRedistributionSkipped = { assignmentId: string; number: string; fromStaffId: string };

export type MissedReassignStaleResult = {
  dryRun: boolean;
  staleDays: number;
  staleMaxPerPass: number;
  moved: number;
  /** Over `staleMaxPerPass`: left for the next pass. */
  remaining: number;
  moves: MissedRedistributionMove[];
  skipped: MissedRedistributionSkipped[];
};

export function postMissedReassignStale(dryRun: boolean, centroId?: string | null): Promise<MissedReassignStaleResult> {
  return apiFetch<MissedReassignStaleResult>(
    `/callcenter/missed-assignments/reassign-stale`,
    { method: "POST", body: JSON.stringify({ dryRun }) },
    centroId,
  );
}

export type MissedMoveResult = {
  dryRun: boolean;
  fromStaffId: string;
  toStaffId: string;
  moved: number;
  moves: MissedRedistributionMove[];
};

export function postMissedMove(
  body: { fromStaffId: string; toStaffId: string; dryRun: boolean },
  centroId?: string | null,
): Promise<MissedMoveResult> {
  return apiFetch<MissedMoveResult>(
    `/callcenter/missed-assignments/move`,
    { method: "POST", body: JSON.stringify(body) },
    centroId,
  );
}
