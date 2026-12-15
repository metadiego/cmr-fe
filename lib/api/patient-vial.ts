import { apiFetch } from "./client";

// "Abrir vial nuevo" (one vial per patient, cmr-be #903/904, docs/specs/one-vial-per-patient.md): the
// only explicit way a second vial is opened for a patient who already has theirs — finished, broken or
// expired. Confirmed first (428 ACTION_REQUIRES_CONFIRMATION, handled transparently by apiFetch).
// Hand-typed: the OpenAPI declares the request DTO (NewPatientVialDto) but not a response schema.
// v2's generic key translator (BE src/core/api-ingles) renames the body/response at the edge — verified
// against the BE's own synonym map (motivo→reason, almacenId→warehouseId, productoId→productId,
// pacienteId→patientId, vialAbiertoId→openVialId, numero→number) — EXCEPT `descartados`, which has no
// English entry yet and is served in production as-is (the translator is non-strict there: an unmapped
// key passes through unchanged rather than breaking the whole response).
export interface NewPatientVialPayload {
  productId: string;
  warehouseId: string;
  /** 3–500 chars: why a new vial (finished, broken, expired). Written on the stock movement. */
  reason: string;
  /** ISO 8601, optional: a vial really opened during a past visit. Default now; never in the future. */
  effectiveDate?: string;
}
export interface NewPatientVialResult {
  openVialId: string;
  number: number | null;
  /** The patient's previous vials of this product/warehouse, now discarded. Untranslated on v2 (see above). */
  descartados: string[];
  productId: string;
  warehouseId: string;
  patientId: string;
}

export function openNewPatientVial(
  patientId: string,
  payload: NewPatientVialPayload,
  centroId?: string,
): Promise<NewPatientVialResult> {
  return apiFetch<NewPatientVialResult>(
    `/inventory/open-vials/patient/${encodeURIComponent(patientId)}/new-vial`,
    { method: "POST", body: JSON.stringify(payload) },
    centroId,
  );
}
