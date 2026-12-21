"use client";

import { getPatientDeskToolbar } from "@/lib/api/patient-desk-toolbar";
import { useResource } from "@/hooks/use-resource";
import { deskToolbarVisible } from "@/lib/frontdesk/desk-toolbar-visible";

// Which optional toolbar/header elements the active center shows on the patient desk (cmr-be #943).
// Fails OPEN (see deskToolbarVisible) — the opposite of useSelfCheckInEnabled, which keeps its own
// hook because that one fails CLOSED.
export function usePatientDeskToolbar(centerId: string | undefined) {
  const res = useResource(
    () => (centerId ? getPatientDeskToolbar(centerId) : Promise.resolve([])),
    [centerId],
  );
  function isVisible(key: string): boolean {
    return deskToolbarVisible(res.state.kind, res.state.kind === "ok" ? res.state.data : undefined, centerId, key);
  }
  return { isVisible };
}
