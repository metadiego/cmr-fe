import { apiFetch } from "./client";

// Fusionar dos fichas de la misma persona (BE PR #581, handoff .personal/handoff-fusionar-pacientes.md):
// todo el historial pasa a la ficha BUENA (`target`); la duplicada (`duplicate`) desaparece.
// `simulate` NO escribe nada — se llama primero siempre, para mostrar el plan antes de pedir el motivo.
// v2 sends the record as `medicalRecordNumber`.
export type PatientMergeRef = { id: string; name: string; medicalRecordNumber: string | null };
export type PatientMergeMove = { table: string; column: string; rows: number };
export type PatientMergeCollision = {
  table: string;
  index: string;
  policy: "drop-duplicate-row" | "retire-duplicate-appointment" | "abort";
  rows: number;
};
export type PatientMergeBlocking = { code: string; labelKey?: string; message?: string };
/** `null` on each side means nobody owns the portfolio there. */
export type PatientMergePortfolioRef = { id: string; name: string } | null;
export type PatientMergePortfolioOwner = {
  duplicate: PatientMergePortfolioRef;
  target: PatientMergePortfolioRef;
  /** Who ends up owning the portfolio once the merge runs. */
  result: PatientMergePortfolioRef;
};
export type PatientPastReports = {
  sharedDays: number;
  sharedMonths: string[];
  sharedYears: number[];
  firstDuplicate: string | null;
  firstTarget: string | null;
  changesNewVsFollowUp: boolean;
  changesPastPatientCounts: boolean;
};
export type PatientMergePlan = {
  duplicate: PatientMergeRef;
  target: PatientMergeRef;
  moves: PatientMergeMove[];
  collisions: PatientMergeCollision[];
  blocking: PatientMergeBlocking[];
  /** «Same person?» answers of the duplicate that move to the good record, and the ones it cannot take. */
  identityAnswers?: { moved: number; dropped: number };
  pastReports: PatientPastReports;
  /** cmr-be #883: who owns the portfolio before and after, in words on screen (never "sin dueño" guessed). */
  portfolioOwner?: PatientMergePortfolioOwner;
  merged?: boolean;
};

// Simple merge (cmr-be #883, handoff fusion-simple-de-pacientes): a subject record plus its best
// candidate duplicates (at most 10, best first), each with WHY it matched and which one should survive.
export type PatientMergeMatchReason = "similar-name" | "same-phone" | "same-birth-date";
export type PatientMergeSubject = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  medicalRecordNumber: string | null;
  dateOfBirth: string | null;
  phoneLast4: string | null;
  centerId: string | null;
  centerName: string | null;
  appointments: number;
  invoices: number;
  portfolioOwner: { id: string; name: string } | null;
};
export type PatientMergeCandidate = PatientMergeSubject & {
  reasons: PatientMergeMatchReason[];
  score: number;
  /** The id of the record that should survive the merge, per the BE's own heuristic. */
  suggestedKeep: string;
};
export type PatientPossibleDuplicates = {
  patient: PatientMergeSubject;
  candidates: PatientMergeCandidate[];
};

/** Auto-suggested possible duplicates of `patientId`, scoped to the clinic(s) the screen shows. */
export function getPossibleDuplicates(patientId: string, centerId?: string): Promise<PatientPossibleDuplicates> {
  const qs = centerId ? `?centerIds=${encodeURIComponent(centerId)}` : "";
  return apiFetch<PatientPossibleDuplicates>(`/patients/${patientId}/possible-duplicates${qs}`, {}, centerId);
}

// No escribe nada: el plan para mostrar ANTES de pedir el motivo.
export function simulatePatientMerge(duplicateId: string, targetId: string, centroId?: string): Promise<PatientMergePlan> {
  return apiFetch<PatientMergePlan>(`/patients/${duplicateId}/merge-into/${targetId}/simulate`, { method: "POST" }, centroId);
}
// Fusiona. Pide confirmación (`patient.merge`, la maneja apiFetch solo). `acceptPastReportImpact`
// solo si `pastReports.changesPastPatientCounts` — sin eso el BE responde 409
// PATIENT_MERGE_CHANGES_PAST_REPORTS. Permiso `pacientes.merge` en el centro de CADA ficha.
export function mergePatients(
  duplicateId: string,
  targetId: string,
  payload: { reason: string; acceptPastReportImpact?: boolean },
  centroId?: string,
): Promise<PatientMergePlan> {
  return apiFetch<PatientMergePlan>(`/patients/${duplicateId}/merge-into/${targetId}`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}
