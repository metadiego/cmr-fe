// A service applied through another (cmr-be #855, handoff servicio-que-incluye-otro: Nano AER
// includes Láser Intravenoso). The BE already skips the package/session-number for the included
// visit; this is ONLY the display rule for patient-desk's empty "Sesión" cell.

import { rowInGroups, SHOWED_UP, type StagedRow } from "../lifecycle/stage-groups.ts";

export interface IncludedVisitRow extends StagedRow {
  patientId: string;
  serviceId: string;
  date: string;
}

/**
 * The including service's row, same patient, same day, live or attended — if any — that makes
 * `session`'s own empty session number expected rather than a dash. `daySessions` must be the WHOLE
 * day's sessions across every service (usePatientDay's `sessionsById`), not just one table's rows.
 */
export function includingVisit<T extends IncludedVisitRow>(
  session: IncludedVisitRow | null | undefined,
  includingServiceId: string | null | undefined,
  daySessions: readonly T[],
): T | null {
  if (!session || !includingServiceId) return null;
  return (
    daySessions.find(
      (s) =>
        s.serviceId === includingServiceId &&
        s.patientId === session.patientId &&
        s.date === session.date &&
        rowInGroups("therapy", s, SHOWED_UP.therapy),
    ) ?? null
  );
}
