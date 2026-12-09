import { apiFetch } from "./client"

// Legacy-imported packages: the per-center correction window (/configuration/legacy-packages) and the
// corrector, which lives on the patient RECORD since 2-dec-2026 (owner; cmr-be #807 adds
// `transferredSessions`; docs/specs/corregir-paquetes-del-legado-desde-la-ficha.md). It was taken off
// patient-desk on 28-nov because it got in the way of the day's work; the record is opened on purpose.
export type LegacyPackagesWindow = {
  centerId: string
  until: string | null
  open: boolean
  today: string
}

export function getLegacyPackagesWindow(centerId: string): Promise<LegacyPackagesWindow> {
  return apiFetch<LegacyPackagesWindow>(
    `/invoices/packages/legacy/window?centerId=${encodeURIComponent(centerId)}`,
    {},
    centerId,
  )
}

// `until: null` cierra la ventana de inmediato. Permiso frontdesk.legacy_packages.configure.
export function putLegacyPackagesWindow(centerId: string, until: string | null): Promise<LegacyPackagesWindow> {
  return apiFetch<LegacyPackagesWindow>(
    `/invoices/packages/legacy/window?centerId=${encodeURIComponent(centerId)}`,
    { method: "PUT", body: JSON.stringify({ until }) },
    centerId,
  )
}

// `correctable`: the package has something the BE lets be corrected. A capability, never a sign that
// something is wrong. Field names copied from the real v2 response (prod, 2-dec-2026).
export type LegacyPackage = {
  id: string
  clinicId: string
  productId: string
  productName: string
  sku: string | null
  totalSessions: number
  deliveredSessions: number
  refundedSessions: number
  transferredSessions: number
  remaining: number
  status: string
  legacyReference: string | null
  correctable: boolean
}

export function getLegacyPackages(patientId: string, centerId?: string): Promise<LegacyPackage[]> {
  return apiFetch<LegacyPackage[]>(`/invoices/packages/legacy?patientId=${encodeURIComponent(patientId)}`, {}, centerId)
}

export type CorrectLegacyPackagePayload = {
  totalSessions?: number
  deliveredSessions?: number
  transferredSessions?: number
  motivo: string
}

// PATCH /invoices/packages/legacy/:id: total, delivered and/or transferred in one call. Errors by labelKey
// (legacyPackages.correctionClosed/notLegacy/nothingPending/outOfRange/reasonRequired/transferredBelowLedger).
export function correctLegacyPackage(
  id: string,
  payload: CorrectLegacyPackagePayload,
  centerId?: string,
): Promise<LegacyPackage> {
  return apiFetch<LegacyPackage>(
    `/invoices/packages/legacy/${id}`,
    { method: "PATCH", body: JSON.stringify(payload) },
    centerId,
  )
}
