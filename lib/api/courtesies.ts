import { apiFetch, oneCenterPath, tenantOf } from "./client";
import type { CenterChoice } from "@/lib/clinic-read-scope";

// Motivo de cortesía (cmr-be #868, handoff motivo-de-cortesia): why an invoice line was given away
// at 100% (courtesy, gift, exoneration…), so it can be measured instead of looking like a commercial
// discount. Catalog is GLOBAL (like forms of payment), not per-center. Response keys are English
// (campos.ts: clave→slug, nombre→name, activo→active, orden→sortOrder); the create/edit REQUEST
// bodies genuinely use the BE's Spanish DTO field names — verified directly against cmr-be
// src/modules/facturacion/courtesy/courtesy.dto.ts, not just the handoff's prose.
export type CourtesyReason = {
  id: string;
  slug: string;
  labelKey: string;
  name: string;
  active: boolean;
  sortOrder: number;
};

export type CreateCourtesyReasonPayload = {
  clave: string;
  nombre: string;
  labelKey?: string;
  activo?: boolean;
  orden?: number;
};
export type UpdateCourtesyReasonPayload = {
  nombre?: string;
  labelKey?: string;
  activo?: boolean;
  orden?: number;
};

// `invoice.read`; `all=true` also brings the inactive ones (config screen, to reactivate).
export function listCourtesyReasons(includeInactive = false, centroId?: string): Promise<CourtesyReason[]> {
  const qs = includeInactive ? "?all=true" : "";
  return apiFetch<CourtesyReason[]>(`/courtesies/reasons${qs}`, {}, centroId);
}

// `courtesy_reasons.config`.
export function createCourtesyReason(payload: CreateCourtesyReasonPayload, centroId?: string): Promise<CourtesyReason> {
  return apiFetch<CourtesyReason>(`/courtesies/reasons`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}
export function updateCourtesyReason(id: string, payload: UpdateCourtesyReasonPayload, centroId?: string): Promise<CourtesyReason> {
  return apiFetch<CourtesyReason>(`/courtesies/reasons/${id}`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}

// Sets the invoice's reason and/or note — any state but voided. `invoice.update`. The BE accepts an
// id or the reason's slug; the config/invoice screens always send the id. Either field omitted
// keeps what the invoice already had (cmr-be #870: SetCourtesyReasonDto, both truly optional).
export type SetCourtesyReasonPayload = { motivoCortesiaId?: string | null; nota?: string | null };
export function setInvoiceCourtesyReason(invoiceId: string, payload: SetCourtesyReasonPayload, centroId?: string): Promise<unknown> {
  return apiFetch(`/courtesies/invoices/${invoiceId}/reason`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}

// What was given away at 100% in the issued invoices of the range and centers (`statistics.read`).
export type CourtesyReportLine = {
  invoiceId: string;
  invoiceItemId: string;
  number: string | null;
  date: string | null;
  clinicId: string | null;
  patientId: string | null;
  patientName: string | null;
  productId: string | null;
  description: string | null;
  quantity: number;
  value: number;
  courtesyReasonId: string | null;
  reason: string | null;
  // cmr-be #870: a 100%/zeroed line with no reason still appears, unclassified — never dropped.
  classified: boolean;
  reasonLabelKey: string | null;
  note: string | null;
  createdBy: string | null;
  createdByName: string | null;
  issuedBy: string | null;
};
export type CourtesyReportGroup = { quantity: number; value: number };
export type CourtesyReport = {
  quantity: number;
  total: number;
  lines: CourtesyReportLine[];
  byReason: (CourtesyReportGroup & { courtesyReasonId: string | null; name: string | null })[];
  byProduct: (CourtesyReportGroup & { productId: string | null; description: string | null })[];
  byPerson: (CourtesyReportGroup & { staffId: string | null; name: string | null })[];
};

export async function getCourtesyReport(desde: string, hasta: string, choice?: CenterChoice): Promise<CourtesyReport> {
  const sp = new URLSearchParams({ desde, hasta });
  return apiFetch<CourtesyReport>(await oneCenterPath(`/courtesies/report?${sp.toString()}`, choice), {}, tenantOf(choice));
}
