import { apiFetch } from "./client";

// Desk lists (cmr-be #804, handoff .personal/handoff-listas-del-dia-farmacia.md): patients waiting
// on some desk-side task ("En lista para farmacia" is the first, seeded one). Data-driven on
// purpose — the catalog can grow without a FE code change, so nothing here hardcodes "pharmacy".

export interface DeskListPatientEntry {
  patientId: string;
  addedAt: string;
  addedBy: string | null;
  centerId: string;
  /** cmr-be #805: present today (consult or therapy), vs. a pharmacy-only booking with no board row. */
  inClinic: boolean;
  source: "booking" | "manual";
  bookingId: string | null;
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

// --- Surfaces (cmr-be #822, handoff .personal/handoff-visor-farmacia-en-facturacion.md): a desk list
// can be shown elsewhere than patient-desk — e.g. "billing" — per center. Only lists a center turned ON
// for that surface come back; empty = show nothing there.

/** Permission: desk_lists.read or frontdesk.read. Same shape as `today`, already in attention order
 *  (in-clinic first, then arrival) — never re-sort. */
export function getDeskListsViewer(surface: string, centerId: string): Promise<DeskListToday[]> {
  return apiFetch<DeskListToday[]>(`/desk-lists/viewer/${surface}?centerIds=${centerId}`, {}, centerId);
}

/** Permission: desk_lists.manage. Turns a list on/off for a surface (e.g. "billing") at ONE center. */
export function updateDeskListSurface(slug: string, surface: string, on: boolean, centerId: string): Promise<void> {
  return apiFetch<void>(`/desk-lists/${slug}/surfaces/${surface}?centerIds=${centerId}`, { method: "PUT", body: JSON.stringify({ on }) }, centerId);
}

export interface DeskListSurfaceState {
  clinicId: string;
  slug: string;
  labelKey: string;
  icon: string;
  color: string;
  surface: string;
  on: boolean;
}

/** Permission: desk_lists.manage (cmr-be #823). Every active list's CURRENT on/off state for a surface
 *  at ONE center — mirrors getBookableDeskLists, for the Configuración switch to read before it writes. */
export function getDeskListsSurfaces(surface: string, centerId: string): Promise<DeskListSurfaceState[]> {
  return apiFetch<DeskListSurfaceState[]>(`/desk-lists/surfaces/${surface}?centerIds=${centerId}`, {}, centerId);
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

// --- Booking (cmr-be #805, handoff .personal/handoff-citas-de-farmacia.md): a desk list can be
// "citable" — a separate appointment kind for patients who only come to buy, never mixed with
// médicos/servicios stats. Data-driven: whichever lists GET /desk-lists/bookable returns for the
// center is what the «Citar» menu offers — "farmacia" is never hardcoded here.

export interface DeskListBookableItem {
  id: string;
  slug: string;
  labelKey: string;
  bookingLabelKey: string;
  icon: string;
  color: string;
  centerId: string;
}

/** Permission: desk_lists.book. Empty for a center with nothing bookable (e.g. Bayamón today). */
export function getBookableDeskLists(centerId: string): Promise<DeskListBookableItem[]> {
  return apiFetch<DeskListBookableItem[]>(`/desk-lists/bookable?centerIds=${centerId}`, {}, centerId);
}

export interface DeskListBooking {
  id: string;
  day: string;
  time: string | null;
  status: "booked" | "cancelled";
  notes: string | null;
  /** Null on some cancelled bookings (verified live, 02-dic-2026) — never assume it's there. */
  patient: { id: string; medicalRecordNumber: string | null; name: string } | null;
}

export interface DeskListBookingPayload {
  patientId: string;
  /** YYYY-MM-DD; today if omitted. */
  day?: string;
  /** HH:MM; sorts only, never required. */
  time?: string;
  notes?: string;
}

/** Permission: desk_lists.book. 400 errors carry a labelKey: deskLists.pastDay, .notBookable,
 * .alreadyBooked (one pharmacy booking per patient per day). */
export function bookDeskList(slug: string, payload: DeskListBookingPayload, centerId: string): Promise<DeskListBooking> {
  return apiFetch<DeskListBooking>(`/desk-lists/${slug}/bookings?centerIds=${centerId}`, { method: "POST", body: JSON.stringify(payload) }, centerId);
}

export interface DeskListBookingQuery {
  from?: string;
  to?: string;
  patientId?: string;
  status?: string;
}

/** Permission: desk_lists.book (write) / frontdesk.read (read). From today forward by default. */
export function listDeskListBookings(slug: string, query: DeskListBookingQuery, centerId: string): Promise<DeskListBooking[]> {
  const params = new URLSearchParams({ centerIds: centerId });
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.patientId) params.set("patientId", query.patientId);
  if (query.status) params.set("status", query.status);
  return apiFetch<DeskListBooking[]>(`/desk-lists/${slug}/bookings?${params.toString()}`, {}, centerId);
}

export interface DeskListBookingPatch {
  day?: string;
  time?: string;
  notes?: string;
}

/** Permission: desk_lists.book. 400 errors: deskLists.pastDay, .bookingNotFound. */
export function rescheduleDeskListBooking(id: string, patch: DeskListBookingPatch, centerId: string): Promise<DeskListBooking> {
  return apiFetch<DeskListBooking>(`/desk-lists/bookings/${id}?centerIds=${centerId}`, { method: "PATCH", body: JSON.stringify(patch) }, centerId);
}

/** Permission: desk_lists.book. 400 errors: deskLists.bookingCancelled, .pastDay. */
export function cancelDeskListBooking(id: string, reason: string | undefined, centerId: string): Promise<void> {
  return apiFetch<void>(`/desk-lists/bookings/${id}/cancel?centerIds=${centerId}`, { method: "POST", body: JSON.stringify({ reason }) }, centerId);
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
  /** Catalog-level: this list CAN be made bookable somewhere. Null = never offers "Citar …". */
  bookingLabelKey: string | null;
}

// Verified live (02-dic-2026): GET /desk-lists?all=true rejects a `centerIds` query param
// ("property centerIds should not exist") — the catalog is global, with no per-center `bookable`
// field of its own. Whether a list is bookable AT a given center is read from getBookableDeskLists.
export function getDeskListsCatalog(): Promise<DeskListCatalogItem[]> {
  return apiFetch<DeskListCatalogItem[]>("/desk-lists?all=true");
}

/** Permission: desk_lists.manage. Turns "Citar …" on/off for ONE center (the active one). */
export function updateDeskListBookable(slug: string, bookable: boolean, centerId: string): Promise<void> {
  return apiFetch<void>(`/desk-lists/${slug}/settings?centerIds=${centerId}`, { method: "PUT", body: JSON.stringify({ bookable }) }, centerId);
}

export interface DeskListCatalogPayload {
  slug: string;
  labelKey: string;
  icon: string;
  color: string;
  sortOrder: number;
  active: boolean;
  /** Optional: this list becomes a candidate for "Citable en este centro" (cmr-be #805). Blank/absent
   * = never offers "Citar …" anywhere, whatever a center's own `bookable` setting says. */
  bookingLabelKey?: string | null;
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
