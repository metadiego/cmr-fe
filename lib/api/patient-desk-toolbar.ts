import { apiFetch } from "./client";

// Per-center visibility of the patient-desk's optional toolbar/header elements (cmr-be #943,
// handoff-desk-toolbar-visibility.md). Reception reads it (`frontdesk.read`); the config screen
// writes it (`preferences.update`). Always answers with ALL registry items, in screen order — the
// FE never hardcodes the list for the settings screen, it paints from `items`.

export interface PatientDeskToolbarItem {
  key: string;
  labelKey: string;
  visible: boolean;
  /** Another switch owns this item (e.g. self check-in's own settings); never send it on PUT. */
  managedBy: string | null;
}

export interface PatientDeskToolbarRow {
  clinicId: string;
  items: PatientDeskToolbarItem[];
}

export interface SetPatientDeskToolbarResult {
  clinicId: string;
  changes: { key: string; previous: boolean; current: boolean }[];
}

export function getPatientDeskToolbar(centerId?: string): Promise<PatientDeskToolbarRow[]> {
  const qs = centerId ? `?centerIds=${encodeURIComponent(centerId)}` : "";
  return apiFetch<PatientDeskToolbarRow[]>(`/frontdesk/toolbar${qs}`, {}, centerId);
}

// Merges into the center's layer: never wipes items not sent. 400 (labelKey
// `patientDesk.toolbar.unknownItem` / `managedElsewhere` / `nothingToChange`) if a key is unknown,
// managed elsewhere, or the list is empty.
export function setPatientDeskToolbar(
  centerId: string,
  items: { key: string; visible: boolean }[],
): Promise<SetPatientDeskToolbarResult> {
  return apiFetch<SetPatientDeskToolbarResult>(
    `/frontdesk/toolbar?centerIds=${encodeURIComponent(centerId)}`,
    { method: "PUT", body: JSON.stringify({ items }) },
    centerId,
  );
}
