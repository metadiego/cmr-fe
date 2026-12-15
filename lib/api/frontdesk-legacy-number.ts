import { apiFetch } from "./client";

// «Sesión n/m» typed by staff (format dialog or the session cell): the BE corrects the package the visit
// draws from, on any service (cmr-be #867, docs/specs/session-number-always-applies-handoff.md). Always
// 200 (400 only for a malformed body): `applied:false` + `reason` is a refusal, never an error.
// `dryRun:true` previews the same answer without writing, for the confirmation shown first.
export interface SessionNumberPackageState {
  total: number;
  delivered: number;
  refunded: number;
  transferred: number;
  remaining: number;
}

export interface SessionNumberResult {
  applied: boolean;
  dryRun?: boolean;
  wouldApply?: boolean;
  reason?: string | null;
  detail?: string | null;
  packageId?: string | null;
  from?: string | null;
  to?: string | null;
  before?: SessionNumberPackageState | null;
  after?: SessionNumberPackageState | null;
  created?: boolean;
  productName?: string | null;
  actor?: { staffId: string | null; name: string | null } | null;
  labelKey?: string | null;
  labelParams?: Record<string, string | number | null> | null;
}

export function setLegacySessionNumber(
  sessionId: string,
  payload: { number: number; total: number; reportId?: string; dryRun?: boolean },
  centroId?: string,
): Promise<SessionNumberResult> {
  return apiFetch<SessionNumberResult>(
    `/frontdesk/sessions/${sessionId}/legacy-number`,
    { method: "POST", body: JSON.stringify(payload) },
    centroId,
  );
}
