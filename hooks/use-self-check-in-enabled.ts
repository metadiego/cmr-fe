"use client";

import { getSelfCheckInSettings } from "@/lib/api/self-check-in";
import { useResource } from "@/hooks/use-resource";
import { selfCheckInVisible } from "@/lib/frontdesk/self-check-in-visible";

// Whether the active center has self check-in switched on, to HIDE the QR button, its badge and the
// "autoregistro" filter where it is off — not leave them visibly disabled. Reads the desk's own
// settings route (cmr-be #844, frontdesk.read), not the general config panel (settings.panel):
// reception lacks that permission, got a 403, and the old fail-OPEN hook kept showing the icon in
// Caguas with the switch off (owner, 05-dic-2026). Fails CLOSED now — see selfCheckInVisible.
export function useSelfCheckInEnabled(centerId: string | undefined): boolean {
  const res = useResource(
    () => (centerId ? getSelfCheckInSettings(centerId) : Promise.resolve([])),
    [centerId],
  );
  return selfCheckInVisible(res.state.kind, res.state.kind === "ok" ? res.state.data : undefined, centerId);
}
