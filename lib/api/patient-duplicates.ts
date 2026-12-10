import { apiFetch } from "./client"

// POST /patients/duplicate-check (cmr-be, docs/specs/patient-duplicate-guard.md). Types are hand-written:
// `npm run gen:api` could not run here (see the task report); they mirror the BE's GuardMatchView.

/**
 * Which rule a match triggered (strictest first; cmr-be duplicate-rules.ts). Every match blocks the save
 * (owner, 9-dec-2026 evening): same-person and same-name-and-birth-date are refused, needs-family-link
 * needs a family link, warn-phone a family link or a written reason.
 */
export type DuplicateRule =
  | "same-person"
  | "same-name-and-birth-date"
  | "needs-family-link"
  | "warn-phone"

// The guard searches every center (cmr-be#864). A match in a center the user cannot read (`patients.read`)
// is MASKED: firstName, lastName, medicalRecordNumber and dateOfBirth are null, and phoneLast4 is only
// sent when it is the phone the user typed.
export interface DuplicateMatch {
  id: string
  firstName: string | null
  lastName: string | null
  medicalRecordNumber: string | null
  dateOfBirth: string | null
  /** Only the last 4 digits of the phone that matched; the BE never sends a whole number. */
  phoneLast4: string | null
  rule: DuplicateRule
  strength: "exact" | "middle-or-extra" | "typo" | null
  /** Center the matched patient lives in. */
  centerId: string
  centerName: string | null
  /** True when that center is not the one being written. */
  otherCenter: boolean
}

/** The form fields being typed, with the patient body's v2 names. Blank = omitted. */
export interface DuplicateCheckInput {
  /** The patient being edited: the check then runs in its center. */
  patientId?: string
  firstName?: string
  lastName?: string
  dateOfBirth?: string
  sex?: string
  phone?: string
  whatsapp?: string
  homePhone?: string
  officePhone?: string
  /** Center to check in instead of the session one (exactly one readable center). */
  centerIds?: string[]
}

export interface DuplicateCheckResult {
  /** The first 10 matches, strictest first. */
  matches: DuplicateMatch[]
  /** How many there are in all. */
  total: number
}

// `tenant` undefined → active center; a string → force that center. Never throws on a match: the answer
// is the list (the 409 only comes from the save itself).
export function checkDuplicates(
  input: DuplicateCheckInput,
  tenant?: string | null
): Promise<DuplicateCheckResult> {
  return apiFetch<DuplicateCheckResult>(
    `/patients/duplicate-check`,
    { method: "POST", body: JSON.stringify(input) },
    tenant
  )
}

/**
 * A written reason why a patient was saved although another patient has the same phone (cmr-be
 * `patient_duplicate_reasons`). Hand-written like the rest of this file.
 */
export interface DuplicateReason {
  id: string
  rule: string
  reason: string
  /** True when the asked patient is the one that was saved with the reason. */
  savedPatient: boolean
  /** null = the other patient is in a center the caller cannot read (`otherCenter` is then true). */
  other: {
    id: string
    firstName: string | null
    lastName: string | null
    medicalRecordNumber: string | null
  } | null
  otherCenter: boolean
  createdByStaffId: string | null
  /** Full name of who wrote it; null for an API key. */
  createdByName: string | null
  createdAt: string
}

/** GET /patients/:id/duplicate-reasons: both sides, newest first. */
export function listDuplicateReasons(
  patientId: string,
  centerIds?: string[]
): Promise<DuplicateReason[]> {
  const qs = centerIds?.length
    ? `?${new URLSearchParams({ centerIds: centerIds.join(",") })}`
    : ""
  return apiFetch<DuplicateReason[]>(`/patients/${patientId}/duplicate-reasons${qs}`)
}
