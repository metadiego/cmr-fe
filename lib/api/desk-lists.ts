import { apiFetch } from "./client";

// Desk lists (cmr-be #804, handoff .personal/handoff-listas-del-dia-farmacia.md): patients waiting
// on some desk-side task ("En lista para farmacia" is the first, seeded one). Data-driven on
// purpose — the catalog can grow without a FE code change, so nothing here hardcodes "pharmacy".

export interface DeskListPatientEntry {
  patientId: string;
  addedAt: string;
  addedBy: string | null;
  centerId: string;
  patient: { id: string; medicalRecordNumber: string | null; name: string };
}

export interface DeskListToday {
  id: string;
  slug: string;
  labelKey: string;
  /** A name from the icon registry (lib/desk-lists/registry.ts); unknown names fall back to a tag icon. */
  icon: string;
  /** A name from the color registry; unknown names fall back to a neutral tone. */
  color: string;
  count: number;
  /** In the order they were added — the top bar's filter must keep this order, never re-sort. */
  patients: DeskListPatientEntry[];
}

/** Permission: frontdesk.read. */
export function getDeskListsToday(centerId: string): Promise<DeskListToday[]> {
  return apiFetch<DeskListToday[]>(`/desk-lists/today?centerIds=${centerId}`, {}, centerId);
}

export interface DeskListMembership {
  slug: string;
  patientId: string;
  inList: boolean;
  addedAt: string | null;
  centerId: string;
}

/** Idempotent. Permission: desk_lists.write (403 without it). */
export function addToDeskList(slug: string, patientId: string, centerId: string): Promise<DeskListMembership> {
  return apiFetch<DeskListMembership>(`/desk-lists/${slug}/patients/${patientId}?centerIds=${centerId}`, { method: "PUT" }, centerId);
}

/** Idempotent. Permission: desk_lists.write (403 without it). */
export function removeFromDeskList(slug: string, patientId: string, centerId: string): Promise<DeskListMembership> {
  return apiFetch<DeskListMembership>(`/desk-lists/${slug}/patients/${patientId}?centerIds=${centerId}`, { method: "DELETE" }, centerId);
}

// --- Catalog (Configuración → "Listas del día"), permission desk_lists.manage ---

export interface DeskListCatalogItem {
  id: string;
  slug: string;
  labelKey: string;
  icon: string;
  color: string;
  sortOrder: number;
  active: boolean;
}

export function getDeskListsCatalog(): Promise<DeskListCatalogItem[]> {
  return apiFetch<DeskListCatalogItem[]>("/desk-lists?all=true");
}

export interface DeskListCatalogPayload {
  slug: string;
  labelKey: string;
  icon: string;
  color: string;
  sortOrder: number;
  active: boolean;
}

export function createDeskList(payload: DeskListCatalogPayload): Promise<DeskListCatalogItem> {
  return apiFetch<DeskListCatalogItem>("/desk-lists", { method: "POST", body: JSON.stringify(payload) });
}

export function updateDeskList(id: string, patch: Partial<DeskListCatalogPayload>): Promise<DeskListCatalogItem> {
  return apiFetch<DeskListCatalogItem>(`/desk-lists/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}

/** Deactivates only — the BE never hard-deletes a desk list (handoff: "solo la desactiva"). */
export function deleteDeskList(id: string): Promise<void> {
  return apiFetch<void>(`/desk-lists/${id}`, { method: "DELETE" });
}
