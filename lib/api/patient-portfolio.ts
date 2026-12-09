import { apiFetch } from "./client";

// The patient's owner and its history (cmr-be #744, spec docs/specs/patient-portfolio-owner.md).
// Read with patients.read, changed with patients.portfolio.transfer, both in the patient's center.
// The 428 confirmation (`patients.portfolio.transfer`) is handled by apiFetch itself.

export type PortfolioReason =
  | "first_booking"
  | "manual"
  | "bulk_manual"
  | "owner_deactivated"
  | "merge"
  | "legacy_link"
  | "backfill";

export interface PortfolioHistoryRow {
  id: string;
  createdAt: string;
  reason: PortfolioReason | string;
  note: string | null;
  previousOwnerId: string | null;
  previousOwnerName: string | null;
  newOwnerId: string | null;
  newOwnerName: string | null;
  actorStaffId: string | null;
  actorName: string | null;
  sourceRef: string | null;
}

export interface PatientPortfolio {
  patientId: string;
  /** The current owner while active; null = nobody. */
  ownerId: string | null;
  ownerName: string | null;
  /** Newest first. */
  history: PortfolioHistoryRow[];
}

export function getPatientPortfolio(patientId: string, centerId?: string): Promise<PatientPortfolio> {
  return apiFetch<PatientPortfolio>(`/patients/${patientId}/portfolio`, {}, centerId);
}

/** Set, change or clear (ownerId null) the owner by hand, with a written note (≥ 10 characters). */
export function setPatientOwner(
  patientId: string,
  body: { ownerId: string | null; note: string },
  centerId?: string,
): Promise<PatientPortfolio> {
  return apiFetch<PatientPortfolio>(
    `/patients/${patientId}/portfolio`,
    { method: "PUT", body: JSON.stringify(body) },
    centerId,
  );
}
