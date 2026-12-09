// The patient duplicate guard (cmr-be #857, docs/specs/patient-duplicate-guard-handoff-fe.md) and the family
// links it leads to. Every path is /api/v2 (verified live 9-dec-2026: duplicate-check, relation-types,
// :id/family); field names copied from the real responses.
import { apiFetch } from "./client";

export type DuplicateMatch = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  medicalRecordNumber: string | null;
  dateOfBirth: string | null;
  phoneLast4: string | null;
  rule: "refuse" | "same-person" | "needs-family-link" | "warn-phone" | "warn-name" | string;
  strength?: string | null;
};

export type DuplicateCheck = { matches: DuplicateMatch[]; total: number };

/** Reads ONE center (the tenant) and saves nothing. On an edit, `patientId` leaves the patient itself out. */
export function checkPatientDuplicates(payload: Record<string, unknown>, tenant?: string, patientId?: string): Promise<DuplicateCheck> {
  return apiFetch<DuplicateCheck>(
    `/patients/duplicate-check`,
    { method: "POST", body: JSON.stringify({ ...payload, ...(patientId ? { patientId } : {}) }) },
    tenant,
  );
}

export type RelationType = { id: string; slug: string; labelKey: string; inverseSlug: string; active: boolean; sortOrder?: number | null };

export function listRelationTypes(): Promise<RelationType[]> {
  return apiFetch<RelationType[]>(`/patients/relation-types`);
}
export function createRelationType(body: { slug: string; labelKey: string; inverseSlug: string; sortOrder?: number }): Promise<RelationType> {
  return apiFetch<RelationType>(`/patients/relation-types`, { method: "POST", body: JSON.stringify(body) });
}
/** Edits a relation, retiring it included (`active: false`); there is no hard delete. */
export function updateRelationType(id: string, body: Partial<{ labelKey: string; inverseSlug: string; active: boolean; sortOrder: number }>): Promise<RelationType> {
  return apiFetch<RelationType>(`/patients/relation-types/${id}`, { method: "PUT", body: JSON.stringify(body) });
}

/** A family link said from this patient's side; `other` is null when the relative is in a center the caller cannot read. */
export type FamilyLink = {
  id: string;
  relationLabelKey: string;
  other: { id: string; firstName: string | null; lastName: string | null; medicalRecordNumber: string | null } | null;
  otherCenter: boolean;
};

export function listFamily(patientId: string, tenant?: string): Promise<FamilyLink[]> {
  return apiFetch<FamilyLink[]>(`/patients/${patientId}/family`, {}, tenant);
}
/** `relationTypeId` is the relation of THIS patient to the other. */
export function addFamilyLink(patientId: string, body: { relatedPatientId: string; relationTypeId: string }, tenant?: string): Promise<unknown> {
  return apiFetch(`/patients/${patientId}/family`, { method: "POST", body: JSON.stringify(body) }, tenant);
}
export function removeFamilyLink(patientId: string, linkId: string, tenant?: string): Promise<void> {
  return apiFetch<void>(`/patients/${patientId}/family/${linkId}`, { method: "DELETE" }, tenant);
}
