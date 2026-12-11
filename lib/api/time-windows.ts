// Time windows of a resource (cmr-be #861, docs/specs/laser-time-window-rules-handoff.md): within a window
// a resource runs fewer stations, caps the areas a patient may start with, and holds stations for new
// patients. Breaking one warns (meta.advertencias), unless the center set that rule to block. Field names
// copied from the live /api/v2 response (Bayamón, 9-dec-2026). GET needs resources.read; POST/PUT/DELETE
// resources.config; DELETE deactivates.
import { apiFetch } from "./client";

export type TimeWindow = {
  id: string;
  clinicId: string;
  resourceId: string;
  name: string;
  /** ISO weekdays (1 = Monday … 7 = Sunday); null = every day. */
  weekdays: number[] | null;
  /** "HH:mm"; the end is excluded ("11:00–12:00" is the 11 o'clock hour). */
  startsAt: string;
  endsAt: string;
  /** Stations running in the window, new patients included; null = the resource's own. */
  capacity: number | null;
  /** Max areas for a patient who starts in the window; null = no max. */
  maxAreasPerPatient: number | null;
  /** Of those stations, how many only a new patient may take. */
  reservedForNewPatients: number;
  /** Bookings in the window that someone without resources.time_windows.book_beyond_cap (the call
   *  center) may make; null = no cap (cmr-be #874). */
  limitedBookerCap: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TimeWindowPayload = {
  resourceId: string;
  name: string;
  weekdays: number[] | null;
  startsAt: string;
  endsAt: string;
  capacity: number | null;
  maxAreasPerPatient: number | null;
  reservedForNewPatients: number;
  limitedBookerCap: number | null;
};

function asArray<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  const items = (res as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as T[]) : [];
}

/** Without `resourceId`, every window of the clinic (verified live). */
export async function listTimeWindows(resourceId: string | null, includeInactive: boolean, centroId?: string): Promise<TimeWindow[]> {
  const sp = new URLSearchParams({ includeInactive: String(includeInactive) });
  if (resourceId) sp.set("resourceId", resourceId);
  return asArray<TimeWindow>(await apiFetch(`/resources/time-windows?${sp.toString()}`, {}, centroId));
}

export function createTimeWindow(payload: TimeWindowPayload, centroId?: string): Promise<TimeWindow> {
  return apiFetch<TimeWindow>(`/resources/time-windows`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}

/** Only what is sent changes; `null` clears a limit. `active: true` brings a retired window back. */
export function updateTimeWindow(id: string, payload: Partial<TimeWindowPayload> & { active?: boolean }, centroId?: string): Promise<TimeWindow> {
  return apiFetch<TimeWindow>(`/resources/time-windows/${id}`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}

/** Retires the window (active:false); nothing is deleted. */
export function retireTimeWindow(id: string, centroId?: string): Promise<void> {
  return apiFetch<void>(`/resources/time-windows/${id}`, { method: "DELETE" }, centroId);
}
