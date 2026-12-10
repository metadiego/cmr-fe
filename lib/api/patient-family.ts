import type { components } from "./schema"
import { apiFetch } from "./client"

// Family links between patients and the relation catalog (cmr-be, docs/specs/patient-duplicate-guard.md).
// Request bodies are generated (`npm run gen:api`); FamilyLink and RelationType are hand-written because
// the BE does not describe its responses in OpenAPI (the schema says `Record<string, never>`).

export interface FamilyLink {
  id: string
  /** The relation said of the ASKED patient (the BE already picked the inverse label when needed). */
  relationLabelKey: string
  /** null = the other patient is in a center the caller cannot read (`otherCenter` is then true). */
  other: {
    id: string
    firstName: string | null
    lastName: string | null
    medicalRecordNumber: string | null
  } | null
  otherCenter: boolean
}

export interface RelationType {
  id: string
  slug: string
  labelKey: string
  inverseSlug: string
  active: boolean
  sortOrder: number
}

/** `relationTypeId` = the relation of THIS patient to the other one. */
export type AddFamilyLinkBody = components["schemas"]["AddPatientFamilyLinkDto"]
export type CreateRelationTypeBody = components["schemas"]["CreatePatientRelationTypeDto"]
export type UpdateRelationTypeBody = components["schemas"]["UpdatePatientRelationTypeDto"]

// `centerIds` narrows the centers read (house convention); omitted = every center the person can read.
export function listFamily(
  patientId: string,
  centerIds?: string[]
): Promise<FamilyLink[]> {
  const qs = centerIds?.length
    ? `?${new URLSearchParams({ centerIds: centerIds.join(",") })}`
    : ""
  return apiFetch<FamilyLink[]>(`/patients/${patientId}/family${qs}`)
}

export function addFamilyLink(
  patientId: string,
  body: AddFamilyLinkBody
): Promise<unknown> {
  return apiFetch<unknown>(`/patients/${patientId}/family`, {
    method: "POST",
    body: JSON.stringify(body),
  })
}

// No confirmation on the BE side: the link can be added again.
export function removeFamilyLink(
  patientId: string,
  linkId: string
): Promise<void> {
  return apiFetch<void>(`/patients/${patientId}/family/${linkId}`, {
    method: "DELETE",
  })
}

// Includes retired relations (`active: false`); pickers filter them, the config screen shows them.
export function listRelationTypes(): Promise<RelationType[]> {
  return apiFetch<RelationType[]>(`/patients/relation-types`)
}

export function createRelationType(
  body: CreateRelationTypeBody
): Promise<RelationType> {
  return apiFetch<RelationType>(`/patients/relation-types`, {
    method: "POST",
    body: JSON.stringify(body),
  })
}

// Retire with { active: false }: there is no hard delete.
export function updateRelationType(
  id: string,
  body: UpdateRelationTypeBody
): Promise<RelationType> {
  return apiFetch<RelationType>(`/patients/relation-types/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  })
}
