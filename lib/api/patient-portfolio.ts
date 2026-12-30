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

// An operator's (e.g. Marypili (IA)) own captures over a window (cmr-be #892 §3, handoff
// handoff-callcenter-marypili-y-capturas.md): the appointments she booked and the patients her first
// booking brought into a portfolio. `patients.read`, combined across centers unless `centerIds` narrows.
export interface AgentCaptureAppointment {
  id: string;
  patientId: string;
  patientName: string;
  /** Their number in the row's center (v2 sends the BE's `record` under this name). */
  medicalRecordNumber: string | null;
  centerId: string;
  date: string;
}

export interface AgentCapturedPatient {
  patientId: string;
  patientName: string;
  /** Their number in the row's center (v2 sends the BE's `record` under this name). */
  medicalRecordNumber: string | null;
  centerId: string | null;
  capturedAt: string;
  /** Created by this operator during that same call, not just a first booking for an existing record. */
  newPatient: boolean;
  /** The portfolio has moved on since (the capture itself stays historical either way). */
  reassigned: boolean;
  currentOwnerId: string | null;
  currentOwnerName: string | null;
}

export interface AgentCaptures {
  staffId: string;
  staffName: string;
  window: { from: string; to: string; zone: string; days: number; defaultedToToday: boolean; allHistory: boolean };
  totals: { appointments: number; capturedPatients: number; newPatients: number; reassigned: number };
  appointments: AgentCaptureAppointment[];
  capturedPatients: AgentCapturedPatient[];
}

export function getAgentCaptures(
  staffId: string,
  from?: string,
  to?: string,
  centerIds?: string[],
): Promise<AgentCaptures> {
  const sp = new URLSearchParams({ staffId });
  if (from) sp.set("from", from);
  if (to) sp.set("to", to);
  if (centerIds?.length) sp.set("centerIds", centerIds.join(","));
  return apiFetch<AgentCaptures>(`/patients/portfolio/captures?${sp.toString()}`, {}, null);
}
